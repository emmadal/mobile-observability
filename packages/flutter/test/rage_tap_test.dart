import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/frustration/rage_tap.dart';

void main() {
  late List<RageTap> reports;
  RageTapDetector detector({int minTaps = 3, int windowMs = 1000}) {
    reports = [];
    return RageTapDetector(onRageTap: reports.add, minTaps: minTaps, windowMs: windowMs);
  }

  test('reports three quick taps on one spot once', () {
    final instance = detector();
    instance.tap(100, 200, 0);
    instance.tap(104, 198, 150);
    expect(reports, isEmpty);
    instance.tap(101, 203, 300);
    expect(reports, [const RageTap(taps: 3, x: 100, y: 200, durationMs: 300)]);
    instance.tap(102, 201, 450);
    instance.tap(99, 199, 600);
    expect(reports, hasLength(1));
  });

  test('ignores double taps, slow taps and taps spread across the screen', () {
    final instance = detector();
    instance.tap(10, 10, 0);
    instance.tap(10, 10, 120);
    instance.tap(10, 10, 2000);
    instance.tap(200, 10, 2100);
    instance.tap(10, 400, 2200);
    expect(reports, isEmpty);
  });

  test('reports a new burst after a pause', () {
    final instance = detector();
    for (final at in [0, 100, 200]) {
      instance.tap(50, 50, at);
    }
    for (final at in [2000, 2100, 2200]) {
      instance.tap(50, 50, at);
    }
    expect(reports, hasLength(2));
  });

  test('uses a sliding window, same rule as the React Native SDK', () {
    final instance = detector();
    instance.tap(0, 0, 0);
    instance.tap(0, 0, 900);
    instance.tap(0, 0, 1500);
    expect(reports, isEmpty);
    instance.tap(0, 0, 1700);
    expect(reports, [const RageTap(taps: 3, x: 0, y: 0, durationMs: 800)]);
  });

  test('honours a custom threshold and ignores invalid coordinates', () {
    final instance = detector(minTaps: 5);
    instance.tap(double.nan, 0, 0);
    for (final at in [0, 100, 200, 300]) {
      instance.tap(5, 5, at);
    }
    expect(reports, isEmpty);
    instance.tap(5, 5, 400);
    expect(reports.single.taps, 5);
  });
}
