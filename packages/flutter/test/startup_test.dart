import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/performance/startup.dart';

int now = 0;

class Harness {
  Harness({this.launch, this.timing, this.nowFn});

  Map<String, Object?>? launch;
  StartupTiming? timing;
  final int Function()? nowFn;
  final metrics = <StartupMetric>[];

  StartupCollector build() => StartupCollector(
        StartupCollectorOptions(
          now: nowFn ?? () => now,
          launchInfo: () => launch,
          startupTiming: () => timing,
          sdkLoadedAt: 1000,
          onMetric: metrics.add,
        ),
      );
}

void main() {
  setUp(() => now = 5000);

  test('emits ttr, cold launch and bundle load on the first render', () {
    final harness = Harness(
      launch: {'processStartTime': 1000, 'coldLaunchMs': 800, 'prewarmed': false},
      timing: const StartupTiming(bundleStart: 1100, bundleEnd: 1400),
    );
    final collector = harness.build();
    collector.onFirstRender();
    final names = [for (final metric in harness.metrics) metric.name];
    expect(names, containsAll(<String>[
      'app_startup.ttr',
      'app_startup.cold_launch_time',
      'app_startup.bundle_load_time',
    ]));
    final ttr = harness.metrics.firstWhere((metric) => metric.name == 'app_startup.ttr');
    expect(ttr.valueMs, 4000);
    final cold =
        harness.metrics.firstWhere((metric) => metric.name == 'app_startup.cold_launch_time');
    expect(cold.valueMs, 800);
    final bundle =
        harness.metrics.firstWhere((metric) => metric.name == 'app_startup.bundle_load_time');
    expect(bundle.valueMs, 300);
  });

  test('each metric is emitted at most once', () {
    final harness = Harness(
      launch: {'processStartTime': 1000, 'coldLaunchMs': 800, 'prewarmed': false},
    );
    final collector = harness.build();
    collector.onFirstRender();
    collector.onFirstRender();
    collector.recordColdLaunch();
    expect(
      [for (final metric in harness.metrics) metric.name]
          .where((name) => name == 'app_startup.ttr')
          .length,
      1,
    );
  });

  test('a prewarmed launch emits no launch-relative durations', () {
    final harness = Harness(
      launch: {'processStartTime': 1000, 'prewarmed': true},
    );
    final collector = harness.build();
    collector.onFirstRender();
    expect(
      [for (final metric in harness.metrics) metric.name],
      isNot(contains('app_startup.ttr')),
    );
    final interactive = collector.markInteractive({});
    expect(interactive, isFalse);
    expect(
      [for (final metric in harness.metrics) metric.name],
      isNot(contains('app_startup.tti')),
    );
  });

  test('markInteractive records the app-level tti once', () {
    final harness = Harness(
      launch: {'processStartTime': 1000, 'prewarmed': false},
    );
    final collector = harness.build();
    collector.onFirstRender();
    now = 6000;
    expect(collector.markInteractive({'screen': 'home'}), isTrue);
    expect(collector.markInteractive({}), isFalse);
    final tti = harness.metrics.firstWhere((metric) => metric.name == 'app_startup.tti');
    expect(tti.valueMs, 5000);
    expect(tti.params, {'screen': 'home'});
  });

  test('warm launch is forwarded as a metric', () {
    final harness = Harness(launch: {'processStartTime': 1000, 'prewarmed': false});
    final collector = harness.build();
    collector.onWarmLaunch(250);
    expect(harness.metrics.single.name, 'app_startup.warm_launch_time');
    expect(harness.metrics.single.valueMs, 250);
  });

  test('launchStart falls back to the SDK load time', () {
    final harness = Harness(launch: null, timing: null);
    final collector = harness.build();
    expect(collector.launchStart(), 1000);
  });

  test('negative and non-finite values are never emitted', () {
    final harness = Harness(launch: {'processStartTime': 9000, 'prewarmed': false});
    final collector = harness.build();
    collector.onFirstRender();
    collector.onWarmLaunch(-5);
    collector.onWarmLaunch(double.nan);
    expect(harness.metrics, isEmpty);
  });
}
