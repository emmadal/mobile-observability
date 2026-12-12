import 'package:flutter/widgets.dart';

/// The route currently on top, shaped for the protocol.
class FocusedRoute {
  const FocusedRoute({required this.key, required this.routeName, this.params});

  final String key;
  final String routeName;
  final Map<String, Object?>? params;
}

class ScreenMetric {
  const ScreenMetric({
    required this.name,
    required this.valueMs,
    required this.route,
    this.isAppLaunch,
  });

  final String name;
  final double valueMs;
  final FocusedRoute route;
  final bool? isAppLaunch;
}

class NavigationTrackerOptions {
  const NavigationTrackerOptions({
    required this.now,
    required this.scheduleAfterFrame,
    required this.launchStart,
    required this.onMetric,
    required this.onRouteChange,
  });

  final int Function() now;

  /// Runs `callback` on the frame after the current one, like the React
  /// Native tracker's `nextFrame`.
  final void Function(void Function() callback) scheduleAfterFrame;

  /// Epoch ms of process start; the first screen is measured from it.
  final int Function() launchStart;
  final void Function(ScreenMetric metric) onMetric;
  final void Function(FocusedRoute route) onRouteChange;
}

/// Turns `NavigatorObserver` events into per-screen metrics (AC-34): the
/// first push of a screen instance is `navigation.cold_ttr`, refocusing it is
/// `navigation.warm_ttr`, and `markInteractive` gives `navigation.tti`.
class NavigationTracker extends NavigatorObserver {
  NavigationTracker(this.options);

  final NavigationTrackerOptions options;

  FocusedRoute? _focused;
  final Set<String> _seenRouteKeys = {};
  final Map<String, int> _focusStartedAt = {};
  final Set<String> _interactiveRecorded = {};

  FocusedRoute? get currentRoute => _focused;

  void _onStateChange(Route<dynamic> route, {required bool isPush}) {
    final focused = _focusedRouteOf(route);
    if (focused == null) return;
    final isNewRoute = !_seenRouteKeys.contains(focused.key);
    final isAppLaunch = _focused == null;
    // The app-launch start (OS process start) is learned asynchronously by
    // the client, so it is resolved when the metric is emitted, not now.
    final startedAt = isAppLaunch ? _appLaunchSentinel : options.now();
    if (isNewRoute) _seenRouteKeys.add(focused.key);
    _focused = focused;
    _focusStartedAt[focused.key] = startedAt;
    options.onRouteChange(focused);

    options.scheduleAfterFrame(() {
      final start = startedAt == _appLaunchSentinel ? options.launchStart() : startedAt;
      final valueMs = (options.now() - start).clamp(0, 1 << 40).toDouble();
      options.onMetric(
        ScreenMetric(
          name: isNewRoute ? 'navigation.cold_ttr' : 'navigation.warm_ttr',
          valueMs: valueMs,
          route: focused,
          isAppLaunch: isNewRoute ? isAppLaunch : null,
        ),
      );
    });
  }

  /// Marker for a start that `launchStart()` resolves later.
  static const int _appLaunchSentinel = -1;

  FocusedRoute? _focusedRouteOf(Route<dynamic> route) {
    final name = route.settings.name;
    if (name == null || name.isEmpty) return null;
    final arguments = route.settings.arguments;
    return FocusedRoute(
      key: '$name@${identityHashCode(route)}',
      routeName: name,
      params: arguments is Map
          ? {
              for (final entry in arguments.entries)
                if (entry.key is String && _isJsonScalar(entry.value))
                  entry.key as String: entry.value,
            }
          : null,
    );
  }

  static bool _isJsonScalar(Object? value) =>
      value == null || value is String || value is num || value is bool;

  /// Records `navigation.tti` for the focused screen, once per focus.
  bool markInteractive({String? routeName, Map<String, Object?>? params}) {
    final route = _focused;
    if (route == null) return false;
    if (routeName != null && route.routeName != routeName) return false;
    var startedAt = _focusStartedAt[route.key];
    if (startedAt == null) return false;
    if (startedAt == _appLaunchSentinel) startedAt = options.launchStart();
    final recordKey = '${route.key}@$startedAt';
    if (!_interactiveRecorded.add(recordKey)) return false;
    final valueMs = (options.now() - startedAt).clamp(0, 1 << 40).toDouble();
    options.onMetric(ScreenMetric(name: 'navigation.tti', valueMs: valueMs, route: route));
    return true;
  }

  // NavigatorObserver

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) =>
      _onStateChange(route, isPush: true);

  @override
  void didReplace({Route<dynamic>? newRoute, Route<dynamic>? oldRoute}) {
    if (newRoute != null) _onStateChange(newRoute, isPush: false);
  }

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) {
    // The route below becomes the top again; refocusing it is a warm ttr.
    if (previousRoute != null) _onStateChange(previousRoute, isPush: false);
  }

  @override
  void didRemove(Route<dynamic> route, Route<dynamic>? previousRoute) {
    if (previousRoute != null) {
      _onStateChange(previousRoute, isPush: false);
      return;
    }
    // No route below: clean up the removed screen's bookkeeping.
    final name = route.settings.name;
    if (name == null) return;
    _focusStartedAt.removeWhere((key, _) => key.startsWith('$name@'));
    _interactiveRecorded.removeWhere((key) => key.startsWith('$name@'));
  }
}
