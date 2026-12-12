import 'dart:async';
import 'dart:convert' as convert;
import 'dart:io' as io;

import 'package:flutter/widgets.dart';
import 'package:mobile_observability/core/breadcrumbs.dart';
import 'package:mobile_observability/core/hang_watchdog.dart';
import 'package:mobile_observability/core/ids.dart';
import 'package:mobile_observability/core/redact.dart';
import 'package:mobile_observability/errors/normalize.dart';
import 'package:mobile_observability/frustration/rage_tap.dart';
import 'package:mobile_observability/network/network_tracker.dart';
import 'package:mobile_observability/performance/navigation.dart';
import 'package:mobile_observability/performance/startup.dart';
import 'package:mobile_observability/platform/native_bridge.dart';
import 'package:mobile_observability/protocol/constants.dart';
import 'package:mobile_observability/protocol/schema.dart';
import 'package:mobile_observability/sessions/session_manager.dart';
import 'package:mobile_observability/transport/queue.dart';
import 'package:mobile_observability/transport/transport.dart';

/// Public ingest configuration, mirroring the React Native SDK's
/// `ObserveConfig`.
class ObserveConfig {
  const ObserveConfig({
    this.apiKey,
    this.endpoint,
    this.sampleRate = 1,
    this.dispatchInDebug = false,
    this.environment,
    this.enabled = true,
    this.errorHandlingEnabled = true,
    this.hangTrackingEnabled = true,
    this.hangThresholdMs = defaultHangThresholdMs,
    this.resourceSampleIntervalMs = 300000,
    this.networkTrackingEnabled = true,
    this.networkErrorBodiesEnabled = false,
    this.networkResponseBodies,
    this.networkFullUrls = false,
    this.rageTapTrackingEnabled = true,
    this.ignoreUrls = const [],
    this.sessionTimeoutMs = 30000,
    this.beforeSend,
    this.flushIntervalMs = 10000,
  });

  /// Public ingest key of the project (Settings > Keys).
  final String? apiKey;

  /// Base URL of the dashboard, e.g. https://observability.example.com
  final String? endpoint;

  /// Fraction of installations that report (0..1), decided once per
  /// installation.
  final double sampleRate;

  /// Debug builds do not dispatch unless this is true.
  final bool dispatchInDebug;

  /// Free-form environment tag, defaults to `production`.
  final String? environment;

  /// Turns the SDK off entirely.
  final bool enabled;

  /// Capture uncaught Dart errors and unhandled async errors (default true).
  final bool errorHandlingEnabled;

  /// Report frozen frames over two seconds as hangs (default true).
  final bool hangTrackingEnabled;
  final int hangThresholdMs;

  /// Sample battery, thermal state and frame stats every N ms, 0 disables
  /// (default 300000).
  final int resourceSampleIntervalMs;

  /// Record HttpClient requests (default true).
  final bool networkTrackingEnabled;

  /// Legacy alias of `networkResponseBodies: 'errors'`.
  final bool networkErrorBodiesEnabled;

  /// Which responses keep the start of their body: `'off'`, `'errors'`
  /// (status >= 400) or `'all'`.
  final String? networkResponseBodies;

  /// Send the full URL of each request as called, credential-like query
  /// values redacted (default false).
  final bool networkFullUrls;

  /// Report rage taps: 3 or more taps within 1 s on one spot, the sign of a
  /// button that did not answer. Listens to the global pointer route and
  /// never changes how the app handles touches (default true).
  final bool rageTapTrackingEnabled;

  /// Request URLs to ignore: substring or RegExp.
  final List<Object> ignoreUrls;

  /// A new session starts after this long in background (default 30 s).
  final int sessionTimeoutMs;

  /// Mutate or drop (return null) an error before it is queued.
  final ErrorEvent? Function(ErrorEvent event)? beforeSend;

  /// Flush interval in ms (default 10 s).
  final int flushIntervalMs;

  ResponseBodyCapture get responseBodyMode {
    final mode = networkResponseBodies;
    if (mode == 'off' || mode == 'errors' || mode == 'all') {
      return ResponseBodyCapture.values.firstWhere((value) => value.name == mode);
    }
    return networkErrorBodiesEnabled ? ResponseBodyCapture.errors : ResponseBodyCapture.off;
  }
}

/// The signed-in user, attached to every session, error, event and request.
class ObserveUser {
  const ObserveUser({required this.id, this.phone, this.segment});

  /// The app's own stable identifier, e.g. an internal account id.
  final String id;

  /// Phone number (MSISDN), shown on the dashboard's sessions and users.
  /// Personal data: set it only when your privacy notice covers sending it.
  final String? phone;

  /// Group the user belongs to, e.g. a product line or role ("kyc",
  /// "merchant").
  final String? segment;
}

/// Options of `Observe.logEvent`.
class LogEventOptions {
  const LogEventOptions({this.attributes, this.body, this.severity, this.displayName});

  final Map<String, Object?>? attributes;
  final String? body;
  final String? severity;
  final String? displayName;
}

/// Options of `Observe.markInteractive`.
class MarkInteractiveOptions {
  const MarkInteractiveOptions({this.routeName, this.params});

  final String? routeName;
  final Map<String, Object?>? params;
}

/// Context of `Observe.reportError`.
class CaptureContext {
  const CaptureContext({this.tags, this.handled});

  final Map<String, String>? tags;
  final bool? handled;
}

/// An error event as queued by the SDK, passed to `beforeSend`.
typedef ErrorEvent = ErrorItem;

const sdkInfoName = 'mobile_observability_flutter';
const sdkInfoVersion = '0.2.0';

const _defaults = (
  sampleRate: 1.0,
  dispatchInDebug: false,
  enabled: true,
  errorHandlingEnabled: true,
  hangTrackingEnabled: true,
  hangThresholdMs: defaultHangThresholdMs,
  resourceSampleIntervalMs: 300000,
  networkTrackingEnabled: true,
  networkErrorBodiesEnabled: false,
  sessionTimeoutMs: 30000,
  flushIntervalMs: 10000,
  flushAtItems: 50,
  crashContextBreadcrumbs: 30,
);

/// App lifecycle state the client reacts to, mirroring Flutter's
/// AppLifecycleState.
enum AppStateStatus { resumed, inactive, paused, detached, hidden }

/// Orchestrates collection: owns the queue, transport, session, startup and
/// navigation collectors, and turns every signal into a protocol item.
class ObservabilityClient {
  ObservabilityClient({required this.bridge, required this.onWarn, this.post})
    : _sdkLoadedAt = DateTime.now().millisecondsSinceEpoch {
    _startup = StartupCollector(
      StartupCollectorOptions(
        now: _now,
        launchInfo: () {
          final info = _launchInfo;
          if (info == null) return null;
          return <String, Object?>{
            'processStartTime': info.processStartTime,
            'prewarmed': info.prewarmed,
            if (info.coldLaunchMs != null) 'coldLaunchMs': info.coldLaunchMs,
          };
        },
        startupTiming: () => null,
        sdkLoadedAt: _sdkLoadedAt,
        onMetric: (metric) => recordMetric(metric.name, metric.valueMs, params: metric.params),
      ),
    );
  }

  final NativeBridge bridge;

  /// Where warnings land (Flutter's debugPrint).
  final void Function(String message) onWarn;

  /// Overrides the HTTP layer; internal, for tests.
  final HttpPost? post;

  final List<ObserveConfig> _configs = [];
  ObserveConfig? _config;
  bool _started = false;
  bool _dispatching = false;
  EnvelopeContext? _context;
  PersistentQueue? _queue;
  Transport? _transport;
  SessionManager? _sessions;
  NetworkTracker? _network;
  NavigationTracker? _navigation;
  RageTapDetector? _rageTaps;
  AppStateStatus _appStateStatus = AppStateStatus.resumed;
  ObserveUser? _user;
  Timer? _flushTimer;
  Timer? _crashContextTimer;
  Timer? _resourceTimer;
  Timer? _coldLaunchTimer;
  LaunchInfo? _launchInfo;
  NativeAppInfo? _appInfo;
  bool _lastNetworkConnected = true;
  final List<void Function()> _cleanups = [];
  final BreadcrumbBuffer _breadcrumbs = BreadcrumbBuffer();
  late final StartupCollector _startup;
  final int _sdkLoadedAt;

  /// Epoch milliseconds, the protocol's clock.
  int _now() => DateTime.now().millisecondsSinceEpoch;

  void configure(ObserveConfig config) {
    _configs.add(config);
    if (_started) return;
    _started = true;
    unawaited(_start());
  }

  bool get isDispatching => _dispatching;

  String? get sessionId => _sessions?.sessionId;

  StartupCollector get startup => _startup;

  NavigationTracker? get navigation => _navigation;

  Future<void> _start() async {
    _startSignal = Completer<void>();
    try {
      await _startInner();
    } finally {
      _startSignal?.complete();
    }
  }

  Future<void> _startInner() async {
    // Merge every configure() call, however late they landed.
    var merged = const ObserveConfig();
    for (final config in _configs) {
      merged = _merge(merged, config);
    }
    final config = merged;
    _config = config;
    if (!config.enabled) return;

    await bridge.probe();
    _launchInfo = await bridge.getLaunchInfo();
    _appInfo = await bridge.getAppInfo();

    if (!bridge.isAvailable) {
      onWarn(
        '[mobile-observability] Native module not found (a debug run on an '
        'emulator without the plugin, or a platform channel miss). Dart '
        'errors, requests, screens and sessions are reported; native crashes '
        'and launch timings are not.',
      );
    }

    final context = await _buildContext(config.environment);
    _context = context;
    final isDebug = _appInfo?.isDebugBuild == true;
    if (isDebug && !config.dispatchInDebug) {
      onWarn(
        '[mobile-observability] Debug build: not dispatching. Set '
        'dispatchInDebug: true to test.',
      );
      return;
    }
    if (config.apiKey == null || config.apiKey!.isEmpty || config.endpoint == null) {
      onWarn(
        '[mobile-observability] Missing apiKey or endpoint: not dispatching. '
        'Pass them to Observe.configure.',
      );
      return;
    }
    if (!isSampledIn(context.installationId, config.sampleRate)) return;

    _dispatching = true;
    final queue = PersistentQueue(_QueueStorageAdapter(bridge));
    _queue = queue;
    _transport = Transport(
      TransportOptions(
        endpoint: config.endpoint!,
        apiKey: config.apiKey!,
        sdkName: sdkInfoName,
        sdkVersion: sdkInfoVersion,
        queue: queue,
        post: post ?? defaultPost,
      ),
    );

    await _sendPendingReports();
    final sessions = SessionManager(
      SessionManagerOptions(
        timeoutMs: config.sessionTimeoutMs,
        now: _now,
        onUpdate: _onSessionUpdate,
      ),
    );
    _sessions = sessions;
    sessions.start();
    // Requests carry the connection type (wifi, cellular...) like the React
    // Native SDK; the bridge is async, so keep a snapshot from the start.
    _deviceState = await bridge.getDeviceState();

    if (config.networkTrackingEnabled) {
      final tracker = NetworkTracker(
        NetworkTrackerOptions(
          now: _now,
          shouldIgnore: (url) => _shouldIgnoreUrl(url, config),
          onRequest: _onRequest,
          responseBodies: config.responseBodyMode,
          fullUrls: config.networkFullUrls,
        ),
      );
      _network = tracker;
      tracker.install();
    }

    if (config.hangTrackingEnabled) _installHangWatchdog(config.hangThresholdMs);
    if (config.rageTapTrackingEnabled) _rageTaps = RageTapDetector(onRageTap: _reportRageTap);
    if (config.resourceSampleIntervalMs > 0) {
      _installResourceSampler(config.resourceSampleIntervalMs);
    }

    bridge.addWarmLaunchListener((durationMs) => _startup.onWarmLaunch(durationMs));

    _flushTimer = Timer.periodic(
      Duration(milliseconds: config.flushIntervalMs),
      (_) => unawaited(flush()),
    );
    _syncCrashContext();
    unawaited(flush());
  }

  static ObserveConfig _merge(ObserveConfig base, ObserveConfig next) => ObserveConfig(
    apiKey: next.apiKey ?? base.apiKey,
    endpoint: next.endpoint ?? base.endpoint,
    sampleRate: next.sampleRate,
    dispatchInDebug: next.dispatchInDebug,
    environment: next.environment ?? base.environment,
    enabled: next.enabled && base.enabled,
    errorHandlingEnabled: next.errorHandlingEnabled,
    hangTrackingEnabled: next.hangTrackingEnabled,
    hangThresholdMs: next.hangThresholdMs,
    resourceSampleIntervalMs: next.resourceSampleIntervalMs,
    networkTrackingEnabled: next.networkTrackingEnabled,
    networkErrorBodiesEnabled: next.networkErrorBodiesEnabled,
    networkResponseBodies: next.networkResponseBodies ?? base.networkResponseBodies,
    networkFullUrls: next.networkFullUrls,
    rageTapTrackingEnabled: next.rageTapTrackingEnabled,
    ignoreUrls: next.ignoreUrls,
    sessionTimeoutMs: next.sessionTimeoutMs,
    beforeSend: next.beforeSend ?? base.beforeSend,
    flushIntervalMs: next.flushIntervalMs,
  );

  Future<EnvelopeContext> _buildContext(String? environment) async {
    final app = _appInfo;
    var installationId = await bridge.getInstallationId();
    installationId ??= await _storageGet('__installationId') ?? uuid();
    await _storageSet('__installationId', installationId);
    return EnvelopeContext(
      installationId: installationId,
      app: AppContext(
        version: app?.version ?? '0.0.0',
        build: app?.build ?? '0',
        bundleId: app?.bundleId,
        environment: environment ?? 'production',
      ),
      device: DeviceContext(
        platform: app?.platform ?? _platformName,
        osVersion: app?.osVersion ?? '',
        model: app?.model,
        manufacturer: app?.manufacturer,
        isEmulator: app?.isEmulator,
        locale: app?.locale,
      ),
      user: _user == null
          ? null
          : UserContext(id: _user!.id, phone: _user!.phone, segment: _user!.segment),
    );
  }

  String get _platformName => _appInfo?.platform ?? 'android';

  Future<String?> _storageGet(String key) => bridge.storageGet(key);

  Future<void> _storageSet(String key, String? value) => bridge.storageSet(key, value);

  bool _shouldIgnoreUrl(String url, ObserveConfig config) {
    final ingestBase = config.endpoint!.replaceAll(RegExp(r'/+$'), '');
    if (url.startsWith('$ingestBase${IngestPaths.envelope}')) return true;
    for (final pattern in config.ignoreUrls) {
      if (pattern is String && url.contains(pattern)) return true;
      if (pattern is RegExp && pattern.hasMatch(url)) return true;
    }
    return false;
  }

  // MARK: Errors

  /// Reports a handled or unhandled Dart error. Returns the event id.
  String? captureError(Object thrown, {CaptureContext? context}) {
    final item = _buildErrorItem(
      thrown,
      fatal: false,
      handled: context?.handled ?? true,
      kind: 'exception',
      tags: context?.tags,
    );
    if (item == null) return null;
    _sessions?.recordError(fatal: false);
    _enqueue(item);
    return item.eventId;
  }

  /// Global error handlers installed by the Flutter glue.
  void onGlobalError(Object thrown, {required bool isFatal, String kind = 'exception'}) {
    if (isFatal) {
      _onFatalError(thrown, kind);
    } else {
      captureError(thrown, context: const CaptureContext(handled: false));
    }
  }

  void _onFatalError(Object thrown, String kind) {
    final item = _buildErrorItem(thrown, fatal: true, handled: false, kind: kind);
    if (item == null || _context == null) return;
    _sessions?.recordError(fatal: true);
    if (bridge.isAvailable) {
      // The app is about to terminate: persist synchronously, send on next
      // launch.
      final report = <String, Object?>{
        'id': item.eventId,
        'kind': 'js_fatal',
        'item': item.toJson(),
        'context': _context!.toJson(),
      };
      bridge.persistJsFatal(convert.jsonEncode(report));
    } else {
      _enqueue(item, persistNow: true);
    }
  }

  ErrorItem? _buildErrorItem(
    Object thrown, {
    required bool fatal,
    required bool handled,
    required String kind,
    Map<String, String>? tags,
  }) {
    if (!_dispatching) return null;
    final normalized = normalizeError(thrown);
    final route = _navigation?.currentRoute;
    var event = ErrorItem(
      eventId: uuid(),
      timestamp: _now(),
      sessionId: _sessions?.sessionId,
      origin: 'js',
      kind: kind,
      fatal: fatal,
      handled: handled,
      exceptionType: normalized.type,
      exceptionMessage: normalized.message,
      frames: [
        for (final frame in normalized.frames)
          Frame(
            function: frame.function,
            file: frame.file,
            line: frame.line,
            column: frame.column,
            inApp: frame.inApp,
          ),
      ],
      rawStack: normalized.stack,
      breadcrumbs: [
        for (final breadcrumb in _breadcrumbs.snapshot())
          Breadcrumb(
            timestamp: breadcrumb.timestamp,
            category: breadcrumb.category,
            message: breadcrumb.message,
            level: breadcrumb.level,
            data: breadcrumb.data,
          ),
      ],
      routeName: route?.routeName,
      tags: tags,
    );
    final beforeSend = _config?.beforeSend;
    if (beforeSend != null) {
      try {
        final result = beforeSend(event);
        if (result == null) return null;
        event = result;
      } on Exception {
        // A broken beforeSend never loses the error.
      }
    }
    _addBreadcrumb(
      Breadcrumb(
        timestamp: _now(),
        category: 'error',
        level: 'error',
        message: '${normalized.type}: ${normalized.message}',
      ),
    );
    return event;
  }

  Future<void> _sendPendingReports() async {
    final queue = _queue;
    final context = _context;
    if (queue == null || context == null) return;
    final reports = await bridge.getPendingReports();
    if (reports.isEmpty) return;
    final handled = <String>[];
    for (final report in reports) {
      final converted = _convertPendingReport(report, context);
      if (converted != null) queue.enqueue(context, converted);
      handled.add(report.id);
    }
    // Delete from native storage only once the queue copy is on disk.
    await queue.persist();
    bridge.deletePendingReports(handled);
  }

  Item? _convertPendingReport(PendingReport report, EnvelopeContext context) {
    try {
      final decoded = convert.jsonDecode(report.json);
      if (decoded is! Map) return null;
      final kind = decoded['kind'];
      final timestamp = decoded['timestamp'] is int ? decoded['timestamp']! as int : _now();
      final contextJson = decoded['context'];
      final reportContext = contextJson is Map
          ? _contextFromReportJson(contextJson as Map<Object?, Object?>)
          : null;
      final envelopeContext = reportContext ?? context;
      final sessionId = decoded['sessionId'];
      final exceptionType = decoded['type'];
      final message = decoded['message'];
      final rawFrames = decoded['frames'];
      final frames = <Frame>[
        for (final raw in rawFrames is List ? rawFrames as List<Object?> : const <Object?>[])
          if (raw is Map)
            Frame(
              function: raw['function'] is String ? raw['function'] as String : null,
              file: raw['file'] is String ? raw['file'] as String : null,
              line: raw['line'] is int ? raw['line'] as int : null,
              column: raw['column'] is int ? raw['column'] as int : null,
              inApp: raw['inApp'] is bool ? raw['inApp'] as bool : null,
              native: raw['native'] is bool ? raw['native'] as bool : null,
              module: raw['module'] is String ? raw['module'] as String : null,
              address: raw['address'] is String ? raw['address'] as String : null,
            ),
      ];
      final origin = kind == 'js_fatal' ? 'js' : 'native';
      final errorKind = switch (kind) {
        'signal' => 'signal',
        'exception' => 'native_crash',
        'native_crash' => 'native_crash',
        'hang' => 'hang',
        'js_fatal' => 'exception',
        _ => 'native_crash',
      };
      // The stored context is the envelope this report belongs to; queue it
      // under exactly that context so it is attributed correctly.
      _overrideContextForNextEnvelope = envelopeContext;
      return ErrorItem(
        eventId: decoded['id'] is String ? decoded['id']! as String : uuid(),
        timestamp: timestamp,
        sessionId: sessionId is String ? sessionId : null,
        origin: origin,
        kind: errorKind,
        fatal: kind != 'hang',
        handled: false,
        exceptionType: exceptionType is String ? exceptionType : 'Unknown',
        exceptionMessage: message is String ? message : '',
        frames: frames,
        rawStack: decoded['rawStack'] is String ? decoded['rawStack']! as String : null,
      );
    } on Exception {
      return null;
    }
  }

  EnvelopeContext? _overrideContextForNextEnvelope;

  EnvelopeContext? _contextFromReportJson(Map<Object?, Object?> json) {
    final app = json['app'];
    final device = json['device'];
    final installationId = json['installationId'];
    if (app is! Map || device is! Map || installationId is! String) return null;
    final user = json['user'];
    return EnvelopeContext(
      installationId: installationId,
      app: AppContext(
        version: app['version'] is String ? app['version']! as String : '0.0.0',
        build: app['build'] is String ? app['build']! as String : '0',
        bundleId: app['bundleId'] is String ? app['bundleId'] as String : null,
        environment: app['environment'] is String ? app['environment']! as String : 'production',
      ),
      device: DeviceContext(
        platform: device['platform'] is String ? device['platform']! as String : 'android',
        osVersion: device['osVersion'] is String ? device['osVersion']! as String : '',
        model: device['model'] is String ? device['model'] as String : null,
        manufacturer: device['manufacturer'] is String ? device['manufacturer'] as String : null,
        isEmulator: device['isEmulator'] is bool ? device['isEmulator'] as bool : null,
        locale: device['locale'] is String ? device['locale'] as String : null,
      ),
      user: user is Map
          ? UserContext(
              id: user['id'] is String ? user['id']! as String : '',
              phone: user['phone'] is String ? user['phone'] as String : null,
              segment: user['segment'] is String ? user['segment'] as String : null,
            )
          : null,
    );
  }

  // MARK: Events, metrics, requests

  void logEvent(String name, {LogEventOptions? options}) {
    if (!_dispatching || name.isEmpty) return;
    final attributes = options?.attributes == null
        ? null
        : _jsonObject(redactSensitive(options!.attributes!));
    _enqueue(
      EventItem(
        eventId: uuid(),
        timestamp: _now(),
        sessionId: _sessions?.sessionId,
        name: name,
        severity: options?.severity ?? 'info',
        body: options?.body,
        displayName: options?.displayName,
        attributes: attributes,
      ),
    );
    if (!name.startsWith(internalEventPrefix)) {
      _addBreadcrumb(
        Breadcrumb(timestamp: _now(), category: 'event', message: options?.displayName ?? name),
      );
    }
  }

  void recordMetric(
    String name,
    double valueMs, {
    String? routeName,
    Map<String, Object?>? params,
  }) {
    if (!_dispatching) return;
    _enqueue(
      MetricItem(
        eventId: uuid(),
        timestamp: _now(),
        sessionId: _sessions?.sessionId,
        name: name,
        valueMs: valueMs,
        routeName: routeName,
        params: params,
      ),
    );
  }

  void _onRequest(CompletedRequest request) {
    final route = _navigation?.currentRoute;
    _enqueue(
      RequestItem(
        eventId: uuid(),
        timestamp: request.startedAt,
        sessionId: _sessions?.sessionId,
        method: request.method,
        host: request.host,
        path: request.path,
        statusCode: request.statusCode,
        durationMs: request.durationMs,
        bytesReceived: request.bytesReceived,
        bytesSent: request.bytesSent,
        timeToFirstByteMs: request.timeToFirstByteMs,
        traceId: request.traceId,
        error: request.error,
        errorMessage: request.errorMessage,
        url: request.url,
        contentType: request.contentType,
        responseBody: request.responseBody,
        routeName: route?.routeName,
        networkType: _deviceState.networkType,
      ),
    );
    _addBreadcrumb(
      Breadcrumb(
        timestamp: _now(),
        category: 'request',
        level: request.statusCode == 0 || request.statusCode >= 400 ? 'error' : 'info',
        message: '${request.method} ${request.host}${request.path} ${request.statusCode}',
        data: {'durationMs': request.durationMs},
      ),
    );
  }

  /// A dart:io `HttpClient` whose requests are recorded by the network
  /// tracker. Use it for the requests you want on the dashboard; an
  /// untracked `HttpClient()` keeps working, it is just not reported.
  io.HttpClient httpClient() {
    final tracker = _network;
    if (tracker == null) return io.HttpClient();
    return tracker.trackedHttpClient();
  }

  /// Records one HTTP request observed outside the SDK's own client —
  /// typically from a dio or `package:http` interceptor. See the example
  /// app's dio interceptor for the full pattern.
  void recordRequest(CompletedRequest request) => _network?.record(request);

  /// The base URL of this app's own ingest endpoint, so interceptors can skip
  /// requests the SDK makes itself.
  String? get ingestEndpoint => _config?.endpoint;

  // MARK: Navigation

  /// Installs the NavigatorObserver-based tracker. Call once.
  NavigationTracker attachNavigation() {
    _navigation ??= NavigationTracker(
      NavigationTrackerOptions(
        now: _now,
        scheduleAfterFrame: _scheduleAfterFrame,
        launchStart: () => _startup.launchStart(),
        onMetric: (metric) {
          final params = <String, Object?>{
            if (metric.route.params != null) 'routeParams': metric.route.params,
            if (metric.isAppLaunch != null) 'isAppLaunch': metric.isAppLaunch,
          };
          recordMetric(
            metric.name,
            metric.valueMs,
            routeName: metric.route.routeName,
            params: params,
          );
        },
        onRouteChange: (route) {
          _addBreadcrumb(
            Breadcrumb(timestamp: _now(), category: 'navigation', message: route.routeName),
          );
          _syncCrashContext(immediate: true);
        },
      ),
    );
    return _navigation!;
  }

  Completer<void>? _startSignal;

  void _scheduleAfterFrame(void Function() callback) {
    final signal = _startSignal;
    unawaited(() async {
      // The startup collector learns its process start from the native layer
      // asynchronously; measuring the first screen before that lands would
      // record a nonsensical duration, so wait for start() to finish.
      if (signal != null) await signal.future;
      // Then wait for a real frame: the duration must include the first
      // paint of the pushed screen, not just the synchronous push.
      await WidgetsBinding.instance.endOfFrame;
      callback();
    }());
  }

  // MARK: Time to interactive

  /// App-level TTI (first call only) and, inside a screen, that screen's TTI.
  void markInteractive({MarkInteractiveOptions? options}) {
    if (!_dispatching) return;
    final custom = options?.params == null ? null : _jsonObject(options!.params!);
    if (options?.routeName != null) {
      _navigation?.markInteractive(routeName: options!.routeName, params: custom);
    }
    if (_startup.isInteractiveRecorded) return;
    final params = <String, Object?>{...?_automaticInteractiveParams(), ...?custom};
    if (options?.routeName != null) params['routeName'] = options!.routeName;
    _startup.markInteractive(params);
    bridge.stopFrameTracking();
  }

  Map<String, Object?>? _automaticInteractiveParams() {
    final params = <String, Object?>{};
    final frames = _frameStats;
    if (frames != null) {
      params['frameRate.slowFrames'] = frames.slowFrames;
      params['frameRate.frozenFrames'] = frames.frozenFrames;
      params['frameRate.totalDelay'] = frames.totalDelayMs.round();
    }
    addDeviceParams(params, _deviceState);
    final launch = _launchInfo;
    final summary = _network?.summarize(
      launch?.coldLaunchMs != null && launch != null
          ? launch.processStartTime + launch.coldLaunchMs!
          : _startup.launchStart(),
      _now(),
    );
    if (summary != null) {
      params['network.requests.count'] = summary.count;
      params['network.requests.failed'] = summary.failed;
      params['network.requests.bytesReceived'] = summary.bytesReceived;
      params['network.requests.bytesSent'] = summary.bytesSent;
      params['network.requests.totalDuration'] = summary.totalDuration;
      final slowest = summary.slowest;
      if (slowest != null) {
        params['network.requests.slowest.duration'] = slowest.duration;
        params['network.requests.slowest.host'] = slowest.host;
        params['network.requests.slowest.statusCode'] = slowest.statusCode;
        if (slowest.timeToFirstByte != null) {
          params['network.requests.slowest.timeToFirstByte'] = slowest.timeToFirstByte;
        }
        if (slowest.bytesReceived != null) {
          params['network.requests.slowest.bytesReceived'] = slowest.bytesReceived;
        }
      }
    }
    return params;
  }

  FrameStats? _frameStats;
  DeviceStateSnapshot _deviceState = const DeviceStateSnapshot();

  Future<void> refreshNativeState() async {
    _deviceState = await bridge.getDeviceState();
    _frameStats = await bridge.getFrameStats();
  }

  // MARK: App state and lifecycle

  /// Called by the Flutter glue when the app lifecycle changes.
  void onAppStateChange(AppStateStatus state) {
    _appStateStatus = state;
    unawaited(_checkNetworkTransition());
    switch (state) {
      case AppStateStatus.paused || AppStateStatus.hidden || AppStateStatus.detached:
        logEvent(InternalEvents.background, options: const LogEventOptions(severity: 'debug'));
        _addBreadcrumb(Breadcrumb(timestamp: _now(), category: 'app_state', message: 'background'));
        _sessions?.onBackground();
        unawaited(flush());
      case AppStateStatus.resumed:
        _sessions?.onForeground();
        _addBreadcrumb(Breadcrumb(timestamp: _now(), category: 'app_state', message: 'foreground'));
        logEvent(InternalEvents.foreground, options: const LogEventOptions(severity: 'debug'));
      case AppStateStatus.inactive:
        break;
    }
  }

  // MARK: Frustration

  /// Called by the Flutter glue for every pointer down, from the global
  /// pointer route: it observes touches and never handles them. Coordinates
  /// are logical pixels.
  void onTouch(double x, double y) {
    if (!_dispatching || _appStateStatus != AppStateStatus.resumed) return;
    _rageTaps?.tap(x, y, _now());
  }

  /// One `$ui.rage_tap` event per burst, plus a breadcrumb for the next
  /// error.
  void _reportRageTap(RageTap tap) {
    final routeName = _navigation?.currentRoute?.routeName;
    logEvent(
      InternalEvents.rageTap,
      options: LogEventOptions(
        severity: 'warn',
        displayName: 'Rage tap',
        attributes: {
          'taps': tap.taps,
          'x': tap.x,
          'y': tap.y,
          'durationMs': tap.durationMs,
          if (routeName != null) 'routeName': routeName,
        },
      ),
    );
    _addBreadcrumb(
      Breadcrumb(
        timestamp: _now(),
        category: 'user',
        level: 'warning',
        message: 'Rage tap: ${tap.taps} taps${routeName != null ? ' on $routeName' : ''}',
        data: {'x': tap.x, 'y': tap.y},
      ),
    );
  }

  /// Called once the first frame has rendered (TTR).
  void onFirstFrame() {
    _startup.onFirstRender();
    _coldLaunchTimer?.cancel();
    _coldLaunchTimer = Timer(const Duration(seconds: 1), () {
      _coldLaunchTimer = null;
      _startup.recordColdLaunch();
    });
  }

  /// Connectivity transitions become internal `$net.offline` / `$net.online`
  /// events, so offline windows are visible on the Events page and can be
  /// correlated with failed requests.
  Future<void> _checkNetworkTransition() async {
    if (!bridge.isAvailable) return;
    final state = await bridge.getDeviceState();
    _deviceState = state;
    final connected = state.networkConnected;
    if (connected == null || connected == _lastNetworkConnected) return;
    _lastNetworkConnected = connected;
    logEvent(
      connected ? InternalEvents.online : InternalEvents.offline,
      options: const LogEventOptions(severity: 'debug'),
    );
  }

  void _installHangWatchdog(int thresholdMs) {
    final watchdog = HangWatchdog(
      HangWatchdogOptions(
        hangThresholdMs: thresholdMs,
        isForeground: () => _appStateStatus == AppStateStatus.resumed,
        onHang: _reportHang,
      ),
    );
    watchdog.start();
    _cleanups.add(watchdog.stop);
  }

  /// A blocked UI thread is a user-visible freeze: reported as a handled,
  /// non-fatal error of kind `hang` so it groups into its own issue.
  void _reportHang(int durationMs) {
    if (!_dispatching) return;
    final seconds = (durationMs / 1000).round().clamp(1, 1 << 20);
    final route = _navigation?.currentRoute;
    _enqueue(
      ErrorItem(
        eventId: uuid(),
        timestamp: _now(),
        sessionId: _sessions?.sessionId,
        origin: 'js',
        kind: 'hang',
        fatal: false,
        handled: true,
        exceptionType: 'AppHang',
        exceptionMessage: 'UI thread blocked for ~$seconds s',
        frames: const [],
        breadcrumbs: [
          for (final breadcrumb in _breadcrumbs.snapshot())
            Breadcrumb(
              timestamp: breadcrumb.timestamp,
              category: breadcrumb.category,
              message: breadcrumb.message,
              level: breadcrumb.level,
              data: breadcrumb.data,
            ),
        ],
        routeName: route?.routeName,
      ),
    );
    _addBreadcrumb(
      Breadcrumb(timestamp: _now(), category: 'app_state', message: 'hang ~$seconds s'),
    );
  }

  /// Samples native device state while the app is in the foreground: battery,
  /// thermal pressure, connection type and frame stats land as internal
  /// `$device.health` events.
  void _installResourceSampler(int intervalMs) {
    _resourceTimer = Timer.periodic(Duration(milliseconds: intervalMs), (_) {
      unawaited(_sampleResources());
    });
    _cleanups.add(() {
      _resourceTimer?.cancel();
      _resourceTimer = null;
    });
  }

  Future<void> _sampleResources() async {
    if (_appStateStatus != AppStateStatus.resumed) return;
    await refreshNativeState();
    final state = _deviceState;
    final frames = _frameStats;
    if (state == const DeviceStateSnapshot() && frames == null) return;
    logEvent(
      InternalEvents.deviceHealth,
      options: LogEventOptions(
        severity: 'debug',
        attributes: {
          ...state.toJson(),
          if (frames != null) ...{
            'frames.slow': frames.slowFrames,
            'frames.frozen': frames.frozenFrames,
            'frames.delayMs': frames.totalDelayMs.round(),
          },
          if (_queue != null) 'queue.items': _queue!.length,
        },
      ),
    );
  }

  // MARK: Session updates

  void _onSessionUpdate(SessionUpdate update) {
    _enqueue(
      SessionItem(
        sessionId: update.sessionId,
        startedAt: update.startedAt,
        endedAt: update.endedAt,
        status: update.status,
        errorCount: update.errorCount,
        init: update.init,
      ),
    );
    _syncCrashContext(immediate: true);
  }

  // MARK: User

  void setUser(ObserveUser? user) {
    final next = _normalizeUser(user);
    if (_sameUser(_user, next)) return;
    _user = next;
    final context = _context;
    if (context != null) {
      _context = EnvelopeContext(
        installationId: context.installationId,
        app: context.app,
        device: context.device,
        user: next == null
            ? null
            : UserContext(id: next.id, phone: next.phone, segment: next.segment),
      );
      _syncCrashContext(immediate: true);
    }
    // Sign-in usually happens after the session started: re-send the session
    // under the new context so it is linked to the user now, not when it
    // backgrounds.
    if (next != null) _sessions?.touch();
  }

  static ObserveUser? _normalizeUser(ObserveUser? user) {
    final id = user?.id.trim() ?? '';
    if (user == null || id.isEmpty) return null;
    final phone = user.phone?.trim() ?? '';
    final segment = user.segment?.trim() ?? '';
    return ObserveUser(
      id: id,
      phone: phone.isEmpty ? null : phone,
      segment: segment.isEmpty ? null : segment,
    );
  }

  static bool _sameUser(ObserveUser? a, ObserveUser? b) =>
      a?.id == b?.id && a?.phone == b?.phone && a?.segment == b?.segment;

  // MARK: Queue and dispatch

  void _enqueue(Item item, {bool persistNow = false}) {
    final queue = _queue;
    var context = _context;
    if (context == null) return;
    if (_overrideContextForNextEnvelope != null) {
      context = _overrideContextForNextEnvelope!;
      _overrideContextForNextEnvelope = null;
    }
    queue!.enqueue(context, item, persistNow: persistNow);
    if (queue.length >= _defaults.flushAtItems) unawaited(flush());
  }

  Future<FlushResult> flush() async {
    await _checkNetworkTransition();
    final transport = _transport;
    if (transport == null) return FlushResult.empty;
    return transport.flush();
  }

  void addBreadcrumb({
    required String category,
    required String message,
    String? level,
    Map<String, Object?>? data,
  }) {
    _addBreadcrumb(
      Breadcrumb(timestamp: _now(), category: category, message: message, level: level, data: data),
    );
  }

  void _addBreadcrumb(Breadcrumb breadcrumb) {
    _breadcrumbs.add(breadcrumb);
    _syncCrashContext();
  }

  /// Mirrors context into the native crash handler; debounced except for
  /// important changes.
  void _syncCrashContext({bool immediate = false}) {
    if (!_dispatching || _context == null) return;

    void write() {
      _crashContextTimer = null;
      final context = _context;
      if (context == null) return;
      final route = _navigation?.currentRoute;
      final crashContext = <String, Object?>{
        'breadcrumbs': [
          for (final breadcrumb in _breadcrumbs.snapshot(_defaults.crashContextBreadcrumbs))
            breadcrumb.toJson(),
        ],
        'envelope': context.toJson(),
        if (_sessions?.sessionId != null) 'sessionId': _sessions!.sessionId,
        if (route != null) 'routeName': route.routeName,
      };
      bridge.setCrashContext(convert.jsonEncode(crashContext));
    }

    if (immediate) {
      _crashContextTimer?.cancel();
      write();
    } else {
      _crashContextTimer ??= Timer(const Duration(milliseconds: 500), write);
    }
  }

  /// Test/teardown helper: removes handlers and timers.
  void close() {
    for (final cleanup in _cleanups.toList()) {
      cleanup();
    }
    _cleanups.clear();
    _network?.uninstall();
    _queue?.dispose();
    _flushTimer?.cancel();
    _flushTimer = null;
    _crashContextTimer?.cancel();
    _crashContextTimer = null;
    _resourceTimer?.cancel();
    _resourceTimer = null;
    _coldLaunchTimer?.cancel();
    _coldLaunchTimer = null;
  }
}

/// Bridges the async `NativeBridge` storage into the queue's storage
/// interface. Values are mirrored in memory so synchronous reads after writes
/// stay correct.
class _QueueStorageAdapter implements QueueStorage {
  _QueueStorageAdapter(this._bridge);

  final NativeBridge _bridge;
  final Map<String, String?> _memory = {};

  @override
  String? get(String key) => _memory[key];

  @override
  Future<void> set(String key, String? value) async {
    _memory[key] = value;
    await _bridge.storageSet(key, value);
  }
}

/// Coerces attribute maps into the JSON shape the protocol accepts: scalars,
/// lists and maps of scalars, one level of nesting.
Map<String, Object?> _jsonObject(Map<String, Object?> values) => {
  for (final entry in values.entries)
    entry.key: switch (entry.value) {
      null || bool _ || num _ || String _ => entry.value,
      List<Object?>() => [
        for (final item in entry.value! as List<Object?>)
          if (item is num || item is String || item is bool) item,
      ],
      Map<Object?, Object?>() => {
        for (final nested in (entry.value! as Map<Object?, Object?>).entries)
          if (nested.key is String &&
              (nested.value is num || nested.value is String || nested.value is bool))
            nested.key as String: nested.value,
      },
      _ => entry.value.toString(),
    },
};

/// Adds device-health params of an automatic TTI payload.
void addDeviceParams(Map<String, Object?> params, DeviceStateSnapshot state) {
  final mapping = <(Object?, String)>[
    (state.lowPowerMode, 'device.lowPowerMode'),
    (state.thermalState, 'device.thermalState'),
    (state.batteryLevel, 'device.batteryLevel'),
    (state.batteryCharging, 'device.batteryCharging'),
    (state.networkConnected, 'network.connected'),
    (state.networkType, 'network.type'),
    (state.networkExpensive, 'network.isExpensive'),
    (state.networkConstrained, 'network.isConstrained'),
    (state.dataSaverEnabled, 'network.dataSaverEnabled'),
  ];
  for (final (value, target) in mapping) {
    if (value != null) params[target] = value;
  }
}
