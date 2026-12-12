import 'dart:math' as math;

import 'package:mobile_observability/protocol/constants.dart';

/// A reported burst of taps on one spot.
class RageTap {
  const RageTap({required this.taps, required this.x, required this.y, required this.durationMs});

  /// Taps inside the window when the burst was reported.
  final int taps;

  /// Position of the first tap still in the window, in logical pixels.
  final int x;
  final int y;

  /// Time from that first tap to the one that triggered the report.
  final int durationMs;

  @override
  bool operator ==(Object other) =>
      other is RageTap &&
      other.taps == taps &&
      other.x == x &&
      other.y == y &&
      other.durationMs == durationMs;

  @override
  int get hashCode => Object.hash(taps, x, y, durationMs);

  @override
  String toString() => 'RageTap(taps: $taps, x: $x, y: $y, durationMs: $durationMs)';
}

class _Tap {
  const _Tap(this.x, this.y, this.at);

  final double x;
  final double y;
  final int at;
}

/// Detects rage taps: at least [minTaps] taps within [windowMs], each within
/// [radius] logical pixels of the burst's first tap. A burst is reported
/// once, when it crosses the threshold; later taps of the same burst are
/// absorbed until the user pauses longer than [windowMs] or taps elsewhere.
/// Same rule as the React Native SDK. Pure: time comes from the caller.
class RageTapDetector {
  RageTapDetector({
    required this.onRageTap,
    int minTaps = RageTapRule.minTaps,
    this.windowMs = RageTapRule.windowMs,
    this.radius = RageTapRule.radius,
  }) : minTaps = math.max(2, minTaps);

  final void Function(RageTap tap) onRageTap;
  final int minTaps;
  final int windowMs;
  final double radius;

  List<_Tap> _burst = [];
  bool _reported = false;

  void tap(double x, double y, int at) {
    if (!x.isFinite || !y.isFinite) return;
    final sameBurst =
        _burst.isNotEmpty &&
        at - _burst.last.at <= windowMs &&
        _distance(x, y, _burst.first) <= radius;
    if (!sameBurst) {
      _burst = [_Tap(x, y, at)];
      _reported = false;
      return;
    }
    _burst.add(_Tap(x, y, at));
    // Sliding window: a slow, steady tapper still triggers once taps bunch up.
    while (_burst.length > 1 && at - _burst.first.at > windowMs) {
      _burst.removeAt(0);
    }
    if (_reported || _burst.length < minTaps) return;
    _reported = true;
    final first = _burst.first;
    onRageTap(
      RageTap(
        taps: _burst.length,
        x: first.x.round(),
        y: first.y.round(),
        durationMs: at - first.at,
      ),
    );
  }

  void reset() {
    _burst = [];
    _reported = false;
  }

  static double _distance(double x, double y, _Tap tap) {
    final dx = x - tap.x;
    final dy = y - tap.y;
    return math.sqrt(dx * dx + dy * dy);
  }
}
