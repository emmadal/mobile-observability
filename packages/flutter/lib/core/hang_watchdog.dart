import 'dart:async';

const defaultHangThresholdMs = 2000;

class HangWatchdogOptions {
  const HangWatchdogOptions({
    required this.hangThresholdMs,
    required this.isForeground,
    required this.onHang,
  });

  final int hangThresholdMs;
  final bool Function() isForeground;
  final void Function(int durationMs) onHang;
}

/// Detects a blocked UI thread.
///
/// The React Native SDK probes the JS event loop with timers; Flutter runs
/// Dart on the UI thread itself, so the equivalent signal is a timer that
/// fires late: while the UI thread is blocked, its timer cannot run either,
/// and the gap observed once it wakes up is the hang duration. The probe
/// interval is half the threshold, so a hang of the threshold length is
/// reported once, not twice.
class HangWatchdog {
  HangWatchdog(this.options);

  final HangWatchdogOptions options;
  Timer? _timer;
  int _lastProbeAt = 0;

  void start() {
    if (_timer != null) return;
    _lastProbeAt = DateTime.now().millisecondsSinceEpoch;
    final interval = (options.hangThresholdMs / 2).clamp(500, 30000).toInt();
    _timer = Timer.periodic(Duration(milliseconds: interval), (_) => _probe());
  }

  void stop() {
    _timer?.cancel();
    _timer = null;
  }

  void _probe() {
    final now = DateTime.now().millisecondsSinceEpoch;
    final gap = now - _lastProbeAt;
    _lastProbeAt = now;
    if (gap >= options.hangThresholdMs && options.isForeground()) {
      options.onHang(gap);
    }
  }
}
