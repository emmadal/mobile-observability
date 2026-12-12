/// Startup timing information the host reports.
///
/// Flutter has no bundle evaluation phase like React Native, so
/// [bundleStart]/[bundleEnd] stay null; the native layer provides
/// [appStart] as a fallback for process start.
class StartupTiming {
  const StartupTiming({this.bundleStart, this.bundleEnd, this.appStart});

  final int? bundleStart;
  final int? bundleEnd;
  final int? appStart;
}

class StartupMetric {
  const StartupMetric({required this.name, required this.valueMs, this.params});

  final String name;
  final double valueMs;
  final Map<String, Object?>? params;
}

class StartupCollectorOptions {
  const StartupCollectorOptions({
    required this.now,
    required this.launchInfo,
    required this.startupTiming,
    required this.sdkLoadedAt,
    required this.onMetric,
  });

  final int Function() now;

  /// Returns processStartTime, coldLaunchMs and prewarmed, or null.
  final Map<String, Object?>? Function() launchInfo;
  final StartupTiming? Function() startupTiming;
  final int sdkLoadedAt;
  final void Function(StartupMetric metric) onMetric;
}

/// Emits the five startup metrics (AC-6), each at most once per process:
/// cold launch, bundle load and TTR at the first frame, TTI on the first
/// `markInteractive()`, and warm launch whenever the native layer reports one.
class StartupCollector {
  StartupCollector(this._options) : sdkLoadedAt = _options.sdkLoadedAt;

  final StartupCollectorOptions _options;
  final int sdkLoadedAt;
  bool _ttrRecorded = false;
  bool _ttiRecorded = false;
  bool _coldRecorded = false;
  bool _bundleRecorded = false;

  bool get isInteractiveRecorded => _ttiRecorded;

  /// `getLaunchInfo()` of the native bridge, re-decoded per call.
  Map<String, Object?>? get _launch => _options.launchInfo();

  static int? _nullableInt(Object? value) =>
      value is int ? value : (value is double ? value.toInt() : null);

  static bool _nullableBool(Object? value) => value == true;

  /// Start of the launch: OS process start, else the Flutter engine marker,
  /// else SDK load.
  int launchStart() {
    final processStart = _nullableInt(_launch?['processStartTime']);
    final appStart = _options.startupTiming()?.appStart;
    return processStart ?? appStart ?? sdkLoadedAt;
  }

  /// iOS prewarm / Android background start make launch-relative durations
  /// meaningless.
  bool get _launchIsMeasurable => !_nullableBool(_launch?['prewarmed']);

  /// Call on the first frame the widget tree paints.
  void onFirstRender() {
    if (_ttrRecorded) return;
    _ttrRecorded = true;
    final now = _options.now();
    if (_launchIsMeasurable) {
      _emit('app_startup.ttr', (now - launchStart()).toDouble());
    }
    recordColdLaunch();
    _recordBundleLoad();
  }

  /// Native first-frame time may land after the first render; call again
  /// later to catch it.
  void recordColdLaunch() {
    if (_coldRecorded) return;
    final launch = _launch;
    final coldLaunchMs = _nullableInt(launch?['coldLaunchMs']);
    if (launch == null || _nullableBool(launch['prewarmed']) || coldLaunchMs == null) return;
    _coldRecorded = true;
    _emit('app_startup.cold_launch_time', coldLaunchMs.toDouble());
  }

  void _recordBundleLoad() {
    if (_bundleRecorded) return;
    final timing = _options.startupTiming();
    final bundleStart = timing?.bundleStart;
    final bundleEnd = timing?.bundleEnd;
    if (bundleStart == null || bundleEnd == null) return;
    _bundleRecorded = true;
    _emit('app_startup.bundle_load_time', (bundleEnd - bundleStart).toDouble());
  }

  /// Returns true when this call recorded the app-level TTI.
  bool markInteractive(Map<String, Object?> params) {
    if (_ttiRecorded) return false;
    _ttiRecorded = true;
    if (!_launchIsMeasurable) return false;
    _emit('app_startup.tti', (_options.now() - launchStart()).toDouble(), params);
    return true;
  }

  void onWarmLaunch(double durationMs) {
    _emit('app_startup.warm_launch_time', durationMs);
  }

  void _emit(String name, double valueMs, [Map<String, Object?>? params]) {
    if (valueMs.isNaN || valueMs.isInfinite || valueMs < 0) return;
    _options.onMetric(StartupMetric(name: name, valueMs: valueMs, params: params));
  }
}
