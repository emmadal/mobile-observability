import 'dart:async';
import 'dart:convert' as convert;
import 'dart:io' as io;

import 'package:flutter/services.dart';

/// What the native layer reports about a launch.
class LaunchInfo {
  const LaunchInfo({
    required this.processStartTime,
    required this.prewarmed,
    this.coldLaunchMs,
  });

  final int processStartTime;
  final int? coldLaunchMs;

  /// iOS prewarm or Android background start: cold launch is not meaningful.
  final bool prewarmed;

  static LaunchInfo? fromMap(Object? map) {
    if (map is! Map) return null;
    final processStart = map['processStartTime'];
    if (processStart is! num) return null;
    final cold = map['coldLaunchMs'];
    return LaunchInfo(
      processStartTime: processStart.toInt(),
      coldLaunchMs: cold is num ? cold.toInt() : null,
      prewarmed: map['prewarmed'] == true,
    );
  }
}

/// What the native layer reports about the app and OS.
class NativeAppInfo {
  const NativeAppInfo({
    required this.platform,
    required this.version,
    required this.build,
    required this.osVersion,
    required this.isDebugBuild,
    this.bundleId,
    this.manufacturer,
    this.model,
    this.locale,
    this.isEmulator,
  });

  final String platform;
  final String version;
  final String build;
  final String? bundleId;
  final String osVersion;
  final String? manufacturer;
  final String? model;
  final String? locale;
  final bool? isEmulator;
  final bool isDebugBuild;

  static NativeAppInfo? fromMap(Object? map) {
    if (map is! Map) return null;
    final platform = map['platform'];
    final version = map['version'];
    final build = map['build'];
    final osVersion = map['osVersion'];
    if (platform is! String || version is! String || build is! String || osVersion is! String) {
      return null;
    }
    return NativeAppInfo(
      platform: platform,
      version: version,
      build: build,
      osVersion: osVersion,
      isDebugBuild: map['isDebugBuild'] == true,
      bundleId: map['bundleId'] is String ? map['bundleId'] as String : null,
      manufacturer: map['manufacturer'] is String ? map['manufacturer'] as String : null,
      model: map['model'] is String ? map['model'] as String : null,
      locale: map['locale'] is String ? map['locale'] as String : null,
      isEmulator: map['isEmulator'] is bool ? map['isEmulator'] as bool : null,
    );
  }
}

/// Battery, thermal, connection and data-saver state, sampled in the
/// foreground.
class DeviceStateSnapshot {
  const DeviceStateSnapshot({
    this.lowPowerMode,
    this.thermalState,
    this.batteryLevel,
    this.batteryCharging,
    this.networkConnected,
    this.networkType,
    this.networkExpensive,
    this.networkConstrained,
    this.dataSaverEnabled,
  });

  final bool? lowPowerMode;
  final String? thermalState;
  final int? batteryLevel;
  final bool? batteryCharging;
  final bool? networkConnected;
  final String? networkType;
  final bool? networkExpensive;
  final bool? networkConstrained;
  final bool? dataSaverEnabled;

  static DeviceStateSnapshot fromMap(Object? map) {
    if (map is! Map) return const DeviceStateSnapshot();
    T? read<T>(String key) => map[key] is T ? map[key] as T : null;
    return DeviceStateSnapshot(
      lowPowerMode: read<bool>('lowPowerMode'),
      thermalState: read<String>('thermalState'),
      batteryLevel: read<int>('batteryLevel'),
      batteryCharging: read<bool>('batteryCharging'),
      networkConnected: read<bool>('networkConnected'),
      networkType: read<String>('networkType'),
      networkExpensive: read<bool>('networkExpensive'),
      networkConstrained: read<bool>('networkConstrained'),
      dataSaverEnabled: read<bool>('dataSaverEnabled'),
    );
  }

  Map<String, Object?> toJson() => {
        if (lowPowerMode != null) 'lowPowerMode': lowPowerMode,
        if (thermalState != null) 'thermalState': thermalState,
        if (batteryLevel != null) 'batteryLevel': batteryLevel,
        if (batteryCharging != null) 'batteryCharging': batteryCharging,
        if (networkConnected != null) 'networkConnected': networkConnected,
        if (networkType != null) 'networkType': networkType,
        if (networkExpensive != null) 'networkExpensive': networkExpensive,
        if (networkConstrained != null) 'networkConstrained': networkConstrained,
        if (dataSaverEnabled != null) 'dataSaverEnabled': dataSaverEnabled,
      };
}

/// Slow and frozen frame counts, from the native frame tracker.
class FrameStats {
  const FrameStats({
    required this.slowFrames,
    required this.frozenFrames,
    required this.totalDelayMs,
  });

  final int slowFrames;
  final int frozenFrames;
  final double totalDelayMs;

  static FrameStats? fromMap(Object? map) {
    if (map is! Map) return null;
    final slow = map['slowFrames'];
    final frozen = map['frozenFrames'];
    final delay = map['totalDelayMs'];
    if (slow is! num || frozen is! num || delay is! num) return null;
    return FrameStats(
      slowFrames: slow.toInt(),
      frozenFrames: frozen.toInt(),
      totalDelayMs: delay.toDouble(),
    );
  }
}

/// One pending report of the previous process: `{ id, kind, ... , context }`
/// as raw JSON.
class PendingReport {
  const PendingReport({required this.id, required this.json});

  final String id;
  final String json;
}

/// Contract of the Swift/Kotlin native module. Everything is async because
/// Flutter's platform channels are.
abstract class NativeBridge {
  bool get isAvailable;

  /// Confirms the native module exists; a `MissingPluginException` here
  /// switches the bridge off for the whole run.
  Future<void> probe();

  Future<LaunchInfo?> getLaunchInfo();
  Future<NativeAppInfo?> getAppInfo();
  Future<String?> getInstallationId();
  Future<DeviceStateSnapshot> getDeviceState();
  Future<FrameStats?> getFrameStats();
  void stopFrameTracking();
  void setCrashContext(String json);
  void persistJsFatal(String json);
  Future<List<PendingReport>> getPendingReports();
  void deletePendingReports(List<String> ids);
  Future<String?> storageGet(String key);
  Future<void> storageSet(String key, String? value);
  void triggerTestCrash({required bool asException});
  void addWarmLaunchListener(void Function(double durationMs) listener);
}

/// Bridge for platforms without the plugin (tests, web, hot restart in an IDE
/// without a rebuilt host): every call is a no-op, `isAvailable` is false.
class NoopBridge implements NativeBridge {
  @override
  bool get isAvailable => false;

  @override
  @override
  Future<void> probe() async {}

  @override
  Future<LaunchInfo?> getLaunchInfo() async => null;
  @override
  Future<NativeAppInfo?> getAppInfo() async => null;
  @override
  Future<String?> getInstallationId() async => null;
  @override
  Future<DeviceStateSnapshot> getDeviceState() async => const DeviceStateSnapshot();
  @override
  Future<FrameStats?> getFrameStats() async => null;
  @override
  void stopFrameTracking() {}
  @override
  void setCrashContext(String json) {}
  @override
  void persistJsFatal(String json) {}
  @override
  Future<List<PendingReport>> getPendingReports() async => const [];
  @override
  void deletePendingReports(List<String> ids) {}
  @override
  Future<String?> storageGet(String key) async => null;
  @override
  Future<void> storageSet(String key, String? value) async {}

  @override
  void triggerTestCrash({required bool asException}) {}
  @override
  void addWarmLaunchListener(void Function(double durationMs) listener) {}
}

/// MethodChannel-backed bridge; `isAvailable` turns false when the plugin is
/// missing (`MissingPluginException`), and every failure is swallowed so a
/// broken native layer never crashes the app.
class MethodChannelBridge implements NativeBridge {
  MethodChannelBridge({this.channelName = 'mobile_observability'});

  final String channelName;

  /// `flutter test` sets FLUTTER_TEST and its binding never answers platform
  /// messages, so every invoke would hang until a timeout; treating the
  /// bridge as unavailable there keeps apps testable without mocks.
  static final bool _inFlutterTest =
      io.Platform.environment.containsKey('FLUTTER_TEST');

  MethodChannel? _channel;
  bool _available = !_inFlutterTest;
  final List<void Function(double durationMs)> _warmLaunchListeners = [];

  static const _eventWarmLaunch = 'onWarmLaunch';

  MethodChannel get _methodChannel {
    final existing = _channel;
    if (existing != null) return existing;
    final channel = MethodChannel(channelName);
    channel.setMethodCallHandler(_onMethodCall);
    _channel = channel;
    return channel;
  }

  Future<dynamic> _onMethodCall(MethodCall call) async {
    if (call.method == _eventWarmLaunch && call.arguments is num) {
      final durationMs = (call.arguments! as num).toDouble();
      for (final listener in List.of(_warmLaunchListeners)) {
        scheduleMicrotask(() => listener(durationMs));
      }
    }
    return null;
  }

  Future<T?> _invoke<T>(String method, [Map<String, Object?>? arguments]) async {
    if (!_available) return null;
    try {
      // A channel that never answers (a broken host, or a test binding that
      // queues platform messages) must not stall the SDK: 3 s at most, then
      // the bridge is treated as unavailable.
      return await _methodChannel
          .invokeMethod<T>(method, arguments)
          .timeout(const Duration(seconds: 3), onTimeout: () {
        _available = false;
        return null;
      });
    } on MissingPluginException {
      _available = false;
      return null;
    } on PlatformException {
      return null;
    } on TimeoutException {
      return null;
    }
  }

  @override
  bool get isAvailable => _available;

  /// Called once at start: confirms the native module exists.
  @override
  Future<void> probe() async {
    await _invoke<Object?>('getInstallationId');
  }

  @override
  Future<LaunchInfo?> getLaunchInfo() async =>
      LaunchInfo.fromMap(await _invoke<Object?>('getLaunchInfo'));

  @override
  Future<NativeAppInfo?> getAppInfo() async =>
      NativeAppInfo.fromMap(await _invoke<Object?>('getAppInfo'));

  @override
  Future<String?> getInstallationId() => _invoke<String>('getInstallationId');

  @override
  Future<DeviceStateSnapshot> getDeviceState() async =>
      DeviceStateSnapshot.fromMap(await _invoke<Object?>('getDeviceState'));

  @override
  Future<FrameStats?> getFrameStats() async =>
      FrameStats.fromMap(await _invoke<Object?>('getFrameStats'));

  @override
  void stopFrameTracking() {
    unawaited(_invoke<Object?>('stopFrameTracking'));
  }

  @override
  void setCrashContext(String json) {
    unawaited(_invoke<Object?>('setCrashContext', {'json': json}));
  }

  @override
  void persistJsFatal(String json) {
    unawaited(_invoke<Object?>('persistJsFatal', {'json': json}));
  }

  @override
  Future<List<PendingReport>> getPendingReports() async {
    final raw = await _invoke<List<Object?>>('getPendingReports');
    final reports = <PendingReport>[];
    if (raw != null) {
      for (final entry in raw) {
        if (entry is! Map) continue;
        final id = entry['id'];
        if (id is! String) continue;
        final plain = <String, Object?>{
          for (final item in entry.entries)
            if (item.key is String) item.key as String: item.value,
        };
        reports.add(PendingReport(id: id, json: convert.jsonEncode(plain)));
      }
    }
    return reports;
  }

  @override
  void deletePendingReports(List<String> ids) {
    unawaited(_invoke<Object?>('deletePendingReports', {'ids': ids}));
  }

  @override
  Future<String?> storageGet(String key) => _invoke<String>('storageGet', {'key': key});

  @override
  Future<void> storageSet(String key, String? value) async {
    await _invoke<Object?>('storageSet', {'key': key, 'value': value});
  }

  @override
  void triggerTestCrash({required bool asException}) {
    unawaited(
      _invoke<Object?>('triggerTestCrash', {'kind': asException ? 'exception' : 'signal'}),
    );
  }

  @override
  void addWarmLaunchListener(void Function(double durationMs) listener) {
    _warmLaunchListeners.add(listener);
  }
}
