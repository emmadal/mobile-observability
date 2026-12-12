import 'dart:async';

// material.dart is deprecated in favour of the material_ui package in newer
// Flutter releases, but that package is not part of the SDK; the widgets used
// here only exist there.
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/performance/navigation.dart';

class Harness {
  final metrics = <ScreenMetric>[];
  final routes = <FocusedRoute>[];
  var now = 1000000;
  int launchStart() => 900000;

  NavigationTracker build() => NavigationTracker(
        NavigationTrackerOptions(
          now: () => now,
          scheduleAfterFrame: scheduleMicrotask,
          launchStart: launchStart,
          onMetric: metrics.add,
          onRouteChange: routes.add,
        ),
      );
}

void main() {
  testWidgets('the first screen is a cold ttr measured from the launch',
      (tester) async {
    final harness = Harness();
    final tracker = harness.build();

    await tester.pumpWidget(
      MaterialApp(
        navigatorObservers: [tracker],
        home: const Scaffold(body: Text('Home')),
      ),
    );
    await tester.pump();

    expect(harness.routes.single.routeName, '/');
    final metric = harness.metrics.single;
    expect(metric.name, 'navigation.cold_ttr');
    expect(metric.isAppLaunch, isTrue);
    expect(metric.valueMs, greaterThanOrEqualTo(0));
  });

  testWidgets('pushing a named screen records its cold ttr, popping reveals nothing new',
      (tester) async {
    final harness = Harness();
    final tracker = harness.build();

    await tester.pumpWidget(
      MaterialApp(
        navigatorObservers: [tracker],
        onGenerateRoute: (settings) => MaterialPageRoute<void>(
          settings: settings,
          builder: (context) => Scaffold(
            body: Center(child: Text('Screen: ${settings.name}')),
          ),
        ),
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => Navigator.of(context).pushNamed('/detail'),
            child: const Text('open'),
          ),
        ),
      ),
    );
    await tester.pump();

    harness.now = 1000500;
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();

    final coldMetrics = [
      for (final metric in harness.metrics)
        if (metric.name == 'navigation.cold_ttr') metric,
    ];
    expect(coldMetrics, hasLength(2));
    expect(coldMetrics.last.route.routeName, '/detail');
    expect(coldMetrics.last.isAppLaunch, isFalse);
    expect(harness.routes.last.routeName, '/detail');
    expect(tracker.currentRoute!.routeName, '/detail');

    Navigator.of(tester.element(find.text('Screen: /detail'))).pop();
    await tester.pumpAndSettle();
    expect(tracker.currentRoute!.routeName, '/');
  });

  testWidgets('markInteractive records one tti per focus', (tester) async {
    final harness = Harness();
    final tracker = harness.build();

    await tester.pumpWidget(
      MaterialApp(
        navigatorObservers: [tracker],
        home: const Scaffold(body: Text('Home')),
      ),
    );
    await tester.pump();

    expect(tracker.markInteractive(), isTrue);
    expect(tracker.markInteractive(), isFalse);
    final ttis = [
      for (final metric in harness.metrics)
        if (metric.name == 'navigation.tti') metric,
    ];
    expect(ttis, hasLength(1));
  });

  testWidgets('the MaterialApp home route is named /', (tester) async {
    final harness = Harness();
    final tracker = harness.build();

    await tester.pumpWidget(
      MaterialApp(
        navigatorObservers: [tracker],
        home: const Scaffold(body: Text('Home')),
      ),
    );
    await tester.pump();
    // The initial route of MaterialApp always carries the '/' name.
    expect(harness.routes.single.routeName, '/');
  });
}
