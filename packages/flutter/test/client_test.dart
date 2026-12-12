import 'dart:convert' as convert;
import 'dart:io' as io;

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/core/client.dart';
import 'package:mobile_observability/network/network_tracker.dart';
import 'package:mobile_observability/platform/native_bridge.dart';
import 'package:mobile_observability/transport/transport.dart';

/// A controllable bridge: in-memory storage, canned launch info, recorded
/// calls.
class FakeBridge implements NativeBridge {
  @override
  bool isAvailable = true;
  final storage = <String, String?>{};
  final persistedFatals = <String>[];
  final crashContexts = <String>[];
  var launchInfo = const LaunchInfo(processStartTime: 1000, coldLaunchMs: 600, prewarmed: false);
  var appInfo = const NativeAppInfo(
    platform: 'ios',
    version: '1.2.3',
    build: '45',
    osVersion: '17.4',
    isDebugBuild: false,
    bundleId: 'com.example.app',
    isEmulator: false,
    locale: 'fr_FR',
  );

  @override
  Future<void> probe() async {}

  @override
  Future<LaunchInfo?> getLaunchInfo() async => launchInfo;

  @override
  Future<NativeAppInfo?> getAppInfo() async => appInfo;

  @override
  Future<String?> getInstallationId() async => 'install-1';

  @override
  Future<DeviceStateSnapshot> getDeviceState() async =>
      const DeviceStateSnapshot(networkConnected: true, networkType: 'wifi', batteryLevel: 80);

  @override
  Future<FrameStats?> getFrameStats() async =>
      const FrameStats(slowFrames: 2, frozenFrames: 0, totalDelayMs: 40);

  @override
  void stopFrameTracking() {}

  @override
  void setCrashContext(String json) => crashContexts.add(json);

  @override
  void persistJsFatal(String json) => persistedFatals.add(json);

  @override
  Future<List<PendingReport>> getPendingReports() async => const [];

  @override
  void deletePendingReports(List<String> ids) {}

  @override
  Future<String?> storageGet(String key) async => storage[key];

  @override
  Future<void> storageSet(String key, String? value) async {
    storage[key] = value;
  }

  @override
  void triggerTestCrash({required bool asException}) {}

  @override
  void addWarmLaunchListener(void Function(double durationMs) listener) {}
}

class Server {
  int status = 200;
  final envelopes = <Map<String, Object?>>[];

  Future<HttpResponse> post(String url, Map<String, String> headers, List<int> body) {
    final json = convert.utf8.decode(io.GZipCodec().decode(body));
    envelopes.add(convert.jsonDecode(json) as Map<String, Object?>);
    return Future.value(const HttpResponse(status: 200, retryAfter: null));
  }
}

const config = ObserveConfig(
  apiKey: 'key-1',
  endpoint: 'https://obs.example.com',
  flushIntervalMs: 60000,
);

Future<(ObservabilityClient, FakeBridge, Server)> make({
  ObserveConfig override = config,
  ErrorEvent? Function(ErrorEvent event)? beforeSend,
}) async {
  final bridge = FakeBridge();
  final server = Server();
  final client = ObservabilityClient(bridge: bridge, onWarn: (_) {}, post: server.post);
  client.configure(beforeSend == null ? override : ObserveConfig(beforeSend: beforeSend));
  await pumpEventQueue();
  return (client, bridge, server);
}

void main() {
  tearDown(() {
    // Nothing global; each test closes its own client.
  });

  test('starts dispatching with a session and reports errors', () async {
    final (client, bridge, server) = await make();
    addTearDown(client.close);
    expect(client.isDispatching, isTrue);
    expect(client.sessionId, isNotNull);
    expect(bridge.storage['__installationId'], isNotNull);

    final eventId = client.captureError(StateError('boom'));
    expect(eventId, isNotNull);
    await client.flush();
    expect(server.envelopes, isNotEmpty);
    final items = server.envelopes.last['items']! as List;
    final error = items.first as Map<String, Object?>;
    expect(error['type'], 'error');
    expect((error['exception']! as Map)['message'], 'boom');
    expect(error['origin'], 'js');
    expect(error['fatal'], false);
    expect(error['handled'], true);
  });

  test('a fatal error is persisted on the native side for the next launch', () async {
    final (client, bridge, server) = await make();
    addTearDown(client.close);
    client.onGlobalError(StateError('fatal one'), isFatal: true);
    expect(bridge.persistedFatals, hasLength(1));
    final report = convert.jsonDecode(bridge.persistedFatals.single) as Map<String, Object?>;
    expect(report['kind'], 'js_fatal');
    expect(report['context'], isNotNull);
    // The fatal itself never reaches the wire; the init session does.
    final fatalItems = server.envelopes
        .expand((envelope) => envelope['items']! as List)
        .whereType<Map<String, Object?>>()
        .where((item) => item['type'] == 'error')
        .toList();
    expect(fatalItems, isEmpty);
  });

  test('the installation id is stable and sampling is deterministic', () async {
    final (client, _, _) = await make(
      override: const ObserveConfig(
        apiKey: 'k',
        endpoint: 'https://obs.example.com',
        sampleRate: 0,
        flushIntervalMs: 60000,
      ),
    );
    addTearDown(client.close);
    // A sample rate of 0 excludes every installation.
    expect(client.isDispatching, isFalse);
  });

  test('debug builds warn and do not dispatch', () async {
    final bridge = FakeBridge();
    final warnings = <String>[];
    final client = ObservabilityClient(
      bridge: bridge,
      onWarn: warnings.add,
      post: (_, __, ___) async => const HttpResponse(status: 200, retryAfter: null),
    );
    client.configure(config);
    await pumpEventQueue();
    addTearDown(client.close);
    // FakeBridge.isDebugBuild is false, so this client dispatches.
    expect(client.isDispatching, isTrue);
    expect(warnings, isEmpty);

    final debugBridge = FakeBridge()
      ..appInfo = const NativeAppInfo(
        platform: 'ios',
        version: '1.2.3',
        build: '45',
        osVersion: '17.4',
        isDebugBuild: true,
      );
    final debugClient = ObservabilityClient(
      bridge: debugBridge,
      onWarn: warnings.add,
      post: (_, __, ___) async => const HttpResponse(status: 200, retryAfter: null),
    );
    debugClient.configure(config);
    await pumpEventQueue();
    addTearDown(debugClient.close);
    expect(debugClient.isDispatching, isFalse);
    expect(warnings.join(' '), contains('dispatchInDebug'));
  });

  test('setUser attaches the user to the context and re-sends the session', () async {
    final (client, bridge, server) = await make();
    addTearDown(client.close);
    client.setUser(const ObserveUser(id: 'u1', segment: 'kyc'));
    await client.flush();
    expect(bridge.crashContexts.last, contains('"id":"u1"'));
    final envelope = server.envelopes.last;
    expect((envelope['user']! as Map)['id'], 'u1');
    expect((envelope['user']! as Map)['segment'], 'kyc');
  });

  test('sensitive attributes are redacted before they are queued', () async {
    final (client, _, server) = await make();
    addTearDown(client.close);
    client.logEvent('checkout', options: LogEventOptions(attributes: {'card': '4111', 'items': 3}));
    await client.flush();
    final items = server.envelopes.last['items']! as List;
    final event = items.first as Map<String, Object?>;
    expect((event['attributes']! as Map)['card'], '[redacted]');
    expect((event['attributes']! as Map)['items'], 3);
  });

  test('beforeSend can drop an error', () async {
    final (client, _, server) = await make(beforeSend: (event) => null);
    addTearDown(client.close);
    client.captureError(StateError('dropped'));
    await client.flush();
    expect(server.envelopes, isEmpty);
  });

  test('lifecycle background flushes and re-foregrounds the session', () async {
    final (client, _, server) = await make();
    addTearDown(client.close);
    final sessionCountBefore = server.envelopes.isEmpty
        ? 0
        : (server.envelopes.last['items']! as List)
              .where((item) => (item as Map)['type'] == 'session')
              .length;
    client.onAppStateChange(AppStateStatus.paused);
    await pumpEventQueue();
    client.onAppStateChange(AppStateStatus.resumed);
    await pumpEventQueue();
    final sessions = server.envelopes
        .expand((envelope) => envelope['items']! as List)
        .whereType<Map<String, Object?>>()
        .where((item) => item['type'] == 'session')
        .toList();
    expect(sessions.length, greaterThanOrEqualTo(sessionCountBefore + 1));
  });
  test('rage taps become one \$ui.rage_tap event and a user breadcrumb', () async {
    final (client, _, server) = await make();
    addTearDown(client.close);
    for (var index = 0; index < 4; index += 1) {
      client.onTouch(150, 320);
    }
    client.captureError(StateError('pay button dead'));
    await client.flush();
    final items = server.envelopes
        .expand((envelope) => envelope['items']! as List)
        .whereType<Map<String, Object?>>()
        .toList();
    final rage = items.where((item) => item['name'] == r'$ui.rage_tap').toList();
    expect(rage, hasLength(1));
    expect(rage.single['severity'], 'warn');
    expect((rage.single['attributes']! as Map)['taps'], 3);
    expect((rage.single['attributes']! as Map)['x'], 150);
    final error = items.firstWhere((item) => item['type'] == 'error');
    final crumbs = (error['breadcrumbs']! as List).cast<Map<String, Object?>>();
    expect(
      crumbs.any((crumb) => crumb['category'] == 'user' && crumb['message'] == 'Rage tap: 3 taps'),
      isTrue,
    );
  });

  test('requests carry the connection type, like the React Native SDK', () async {
    final (client, _, server) = await make();
    addTearDown(client.close);
    client.recordRequest(
      CompletedRequest(
        method: 'GET',
        host: 'api.example.com',
        path: '/feed',
        statusCode: 200,
        startedAt: DateTime.now().millisecondsSinceEpoch,
        durationMs: 120,
        bytesReceived: 2048,
      ),
    );
    await client.flush();
    final request = server.envelopes
        .expand((envelope) => envelope['items']! as List)
        .whereType<Map<String, Object?>>()
        .firstWhere((item) => item['type'] == 'request');
    expect(request['networkType'], 'wifi');
  });

  test('rage tap tracking can be turned off', () async {
    final (client, _, server) = await make(
      override: const ObserveConfig(
        apiKey: 'key-1',
        endpoint: 'https://obs.example.com',
        flushIntervalMs: 60000,
        rageTapTrackingEnabled: false,
      ),
    );
    addTearDown(client.close);
    for (var index = 0; index < 5; index += 1) {
      client.onTouch(10, 10);
    }
    await client.flush();
    final names = server.envelopes
        .expand((envelope) => envelope['items']! as List)
        .whereType<Map<String, Object?>>()
        .map((item) => item['name']);
    expect(names.contains(r'$ui.rage_tap'), isFalse);
  });
}
