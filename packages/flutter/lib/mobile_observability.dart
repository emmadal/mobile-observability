import 'dart:async';
import 'dart:io' show HttpClient;
import 'dart:ui' show ErrorCallback, PlatformDispatcher;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart' show GestureBinding, PointerDownEvent, PointerEvent;
import 'package:flutter/widgets.dart';

import 'package:mobile_observability/core/client.dart';
import 'package:mobile_observability/core/singleton_interface.dart';
import 'package:mobile_observability/network/network_tracker.dart' show CompletedRequest;
import 'package:mobile_observability/performance/navigation.dart';
import 'package:mobile_observability/transport/transport.dart' show FlushResult;

export 'core/client.dart'
    show CaptureContext, LogEventOptions, MarkInteractiveOptions, ObserveConfig, ObserveUser;
export 'core/ids.dart' show traceId, traceparent;
export 'core/redact.dart' show redactUrl;
export 'network/network_tracker.dart' show CompletedRequest, sanitizeUrl;
export 'protocol/constants.dart' show Limits;
export 'performance/navigation.dart' show NavigationTracker;
export 'transport/transport.dart' show FlushResult;

/// Imperative API, mirroring `Observe` from the React Native SDK.
abstract final class Observe {
  /// Configure before the first frame renders, e.g. at the top of `main()`.
  static void configure(ObserveConfig config) {
    // configure() creates the MethodChannel bridge, which registers a call
    // handler; that requires an initialized binding, and calling configure
    // before runApp is the documented pattern, so guarantee it here.
    WidgetsFlutterBinding.ensureInitialized();
    debugPrintShim = debugPrint;
    getClient().configure(config);
  }

  /// Installs global error handlers, lifecycle observation and the first
  /// frame hooks. Call once after `configure`, still inside `main()`.
  static void setup() => _binding.ensureSetUp();

  /// Records a user-defined event (lowercase, dot-separated name).
  static void logEvent(String name, {LogEventOptions? options}) =>
      getClient().logEvent(name, options: options);

  /// Reports a handled error. Returns the event id.
  static String? reportError(Object error, {CaptureContext? context}) =>
      getClient().captureError(error, context: context);

  /// Alias of [reportError].
  static String? captureException(Object error, {CaptureContext? context}) =>
      getClient().captureError(error, context: context);

  /// Global time to interactive, for code outside screens.
  static void markInteractive({MarkInteractiveOptions? options}) =>
      getClient().markInteractive(options: options);

  /// Sends everything queued now; the result says whether it was sent,
  /// backed off, dropped or nothing was queued.
  static Future<FlushResult> dispatchEvents() => getClient().flush();

  /// Identifies the signed-in user on the current session and everything
  /// after it; null clears it (sign-out). `phone` and `segment` are optional.
  static void setUser(ObserveUser? user) => getClient().setUser(user);

  /// Current session id, if the SDK is dispatching.
  static String? getSessionId() => getClient().sessionId;

  /// A breadcrumb the app adds itself: a user action, a state change...
  static void addBreadcrumb({
    required String category,
    required String message,
    String? level,
    Map<String, Object?>? data,
  }) =>
      getClient().addBreadcrumb(category: category, message: message, level: level, data: data);

  /// A dart:io `HttpClient` whose requests are recorded and shown on the
  /// dashboard.
  static HttpClient httpClient() => getClient().httpClient();

  /// Records one HTTP request observed outside the SDK's own client —
  /// typically from a dio or `package:http` interceptor.
  static void recordRequest(CompletedRequest request) =>
      getClient().recordRequest(request);

  /// The base URL of this app's own ingest endpoint, so interceptors can
  /// skip requests the SDK makes itself.
  static String? get ingestEndpoint => getClient().ingestEndpoint;

  /// The NavigatorObserver to put in `MaterialApp.navigatorObservers` for
  /// per-screen metrics.
  static NavigatorObserver get navigatorObserver => _binding.navigatorObserver;

  static ObservabilityClient get _client => getClient();

  static _ObserveBinding? _bindingInstance;

  static _ObserveBinding get _binding => _bindingInstance ??= _ObserveBinding(_client);
}

/// Helpers for verifying the integration. Never call these in production
/// code paths.
abstract final class ObserveTesting {
  /// Crashes the app natively (SIGSEGV or an uncaught NSException / JVM
  /// exception).
  static void triggerNativeCrash({bool asException = false}) =>
      getClient().bridge.triggerTestCrash(asException: asException);
}

/// The glue between Flutter's engine callbacks and the client.
class _ObserveBinding with WidgetsBindingObserver {
  _ObserveBinding(this._client);

  final ObservabilityClient _client;
  bool _setUp = false;
  NavigationTracker? _navigation;
  FlutterExceptionHandler? _previousFlutterError;
  ErrorCallback? _previousPlatformError;

  void ensureSetUp() {
    if (_setUp) return;
    _setUp = true;
    WidgetsFlutterBinding.ensureInitialized();
    WidgetsBinding.instance.addObserver(this);
    // Observes every pointer without entering the gesture arena, so it
    // never changes how the app handles touches.
    GestureBinding.instance.pointerRouter.addGlobalRoute(_onPointer);

    // The first frame this binding observes is TTR.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _client.onFirstFrame();
      unawaited(_client.refreshNativeState());
      unawaited(_client.flush());
    });

    if (_client.isDispatching) {
      _installErrorHandlers();
    }
  }

  void _installErrorHandlers() {
    _previousFlutterError = FlutterError.onError;
    FlutterError.onError = (details) {
      final exception = details.exception;
      _client.onGlobalError(exception, isFatal: false, kind: 'exception');
      _previousFlutterError?.call(details);
    };
    _previousPlatformError = PlatformDispatcher.instance.onError;
    PlatformDispatcher.instance.onError = (error, stack) {
      _client.onGlobalError(error, isFatal: true, kind: 'exception');
      final previous = _previousPlatformError;
      if (previous != null) return previous(error, stack);
      return true;
    };
  }

  void _onPointer(PointerEvent event) {
    if (event is PointerDownEvent) _client.onTouch(event.position.dx, event.position.dy);
  }

  NavigatorObserver get navigatorObserver {
    _navigation ??= _client.attachNavigation();
    return _navigation!;
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    switch (state) {
      case AppLifecycleState.resumed:
        _client.onAppStateChange(AppStateStatus.resumed);
      case AppLifecycleState.inactive:
        _client.onAppStateChange(AppStateStatus.inactive);
      case AppLifecycleState.paused:
        _client.onAppStateChange(AppStateStatus.paused);
      case AppLifecycleState.detached:
        _client.onAppStateChange(AppStateStatus.detached);
      case AppLifecycleState.hidden:
        _client.onAppStateChange(AppStateStatus.hidden);
    }
  }
}
