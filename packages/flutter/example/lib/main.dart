import 'dart:io' as io;

import 'package:dio/dio.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mobile_observability/mobile_observability.dart';

import 'dio_interceptor.dart';

/// Base URL of the dashboard that receives the envelopes. Run the platform
/// locally (`pnpm dev`) and point this at your machine's address, or at the
/// deployed dashboard.
const endpoint = String.fromEnvironment(
  'MOBS_ENDPOINT',
  defaultValue: 'http://127.0.0.1:3000',
);

/// Public ingest key of the project, passed with --dart-define.
const apiKey = String.fromEnvironment(
  'MOBS_KEY',
  defaultValue: 'pk_test_example',
);

/// When true, the app runs the whole scenario by itself a few seconds after
/// launch: handled error, event, TTI, tracked request, screen navigation,
/// then a flush. Used by the automated end-to-end check.
const autoFire = bool.fromEnvironment('MOBS_AUTOFIRE');

void main() {
  Observe.configure(
    ObserveConfig(
      apiKey: apiKey,
      endpoint: endpoint,
      environment: 'example',
      // The example dispatches even in debug so the buttons do something.
      dispatchInDebug: true,
      networkResponseBodies: 'errors',
      networkFullUrls: true,
    ),
  );
  Observe.setup();
  runApp(const ExampleApp());
}

/// dio with the SDK interceptor: every request dio makes is reported without
/// touching call sites. See dio_interceptor.dart for the pattern.
final dio = Dio(BaseOptions(connectTimeout: const Duration(seconds: 10)))
  ..interceptors.add(ObserveDioInterceptor());

class ExampleApp extends StatelessWidget {
  const ExampleApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'mobile-observability example',
      navigatorObservers: [Observe.navigatorObserver],
      routes: {'/second': (context) => const SecondScreen()},
      theme: ThemeData(colorSchemeSeed: Colors.indigo, useMaterial3: true),
      home: const ExampleHome(),
    );
  }
}

class ExampleHome extends StatefulWidget {
  const ExampleHome({super.key});

  @override
  State<ExampleHome> createState() => _ExampleHomeState();
}

class _ExampleHomeState extends State<ExampleHome> {
  @override
  void initState() {
    super.initState();
    Observe.setUser(const ObserveUser(id: 'example-user', segment: 'demo'));
    if (autoFire) _scheduleAutoFire();
  }

  /// Runs every demo action without touching the UI, so an automated run can
  /// verify the whole pipeline end to end.
  void _scheduleAutoFire() {
    Future<void>.delayed(const Duration(seconds: 3), () async {
      try {
        throw StateError('Auto-fired handled error');
      } catch (error) {
        Observe.reportError(
          error,
          context: const CaptureContext(tags: {'flow': 'autofire'}),
        );
      }
      Observe.logEvent(
        'autofire.ran',
        options: LogEventOptions(
          severity: 'info',
          attributes: {'step': 'event', 'apiKey': apiKey},
        ),
      );
      Observe.markInteractive();
      final client = Observe.httpClient();
      try {
        final request = await client.openUrl(
          'GET',
          Uri.parse('$endpoint/login'),
        );
        await request.close();
      } on Exception {
        // The request itself is still recorded with its failure kind.
      }
      if (!mounted) return;
      Navigator.of(context).pushNamed('/second');
      await Future<void>.delayed(const Duration(seconds: 2));
      if (!mounted) return;
      Navigator.of(context).pop();
      await Future<void>.delayed(const Duration(seconds: 1));
      final result = await Observe.dispatchEvents();
      debugPrint(
        '[autofire] scenario done: session=${Observe.getSessionId()} '
        'flush=$result',
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('mobile-observability example')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'Endpoint: $endpoint',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          if (autoFire)
            Text(
              'AUTO-FIRE: the scenario runs by itself',
              style: Theme.of(context).textTheme.bodySmall
                  ?.copyWith(color: Colors.orange),
            ),
          const SizedBox(height: 8),
          _Row(
            label: 'Report a handled error',
            onPressed: () {
              try {
                throw StateError('Something went wrong on purpose');
              } catch (error) {
                final eventId = Observe.reportError(
                  error,
                  context: const CaptureContext(tags: {'flow': 'example'}),
                );
                _snack(context, 'Reported $eventId');
              }
            },
          ),
          _Row(
            label: 'Throw an uncaught error (fatal)',
            onPressed: () {
              // Caught by PlatformDispatcher.onError; persisted natively and
              // replayed on the next launch.
              throw StateError('Fatal example error');
            },
          ),
          _Row(
            label: 'Log an event',
            onPressed: () {
              Observe.logEvent(
                'example.tapped',
                options: LogEventOptions(
                  displayName: 'Example tapped',
                  severity: 'info',
                  attributes: {'source': 'button', 'apiKey': apiKey},
                ),
              );
              _snack(context, 'Event queued');
            },
          ),
          _Row(
            label: 'Mark interactive (TTI)',
            onPressed: () {
              Observe.markInteractive();
              _snack(context, 'TTI marked');
            },
          ),
          _Row(
            label: 'Tracked HTTP request (dart:io)',
            onPressed: () async {
              final client = Observe.httpClient();
              try {
                final request = await client.openUrl(
                  'GET',
                  Uri.parse('https://httpbin.org/status/200'),
                );
                final response = await request.close();
                if (!context.mounted) return;
                _snack(context, 'HTTP ${response.statusCode}');
              } on io.SocketException catch (error) {
                if (!context.mounted) return;
                _snack(context, 'Offline: ${error.message}');
              }
            },
          ),
          _Row(
            label: 'Tracked HTTP request (dio)',
            onPressed: () async {
              try {
                final response = await dio.get<void>(
                  'https://httpbin.org/status/201',
                );
                if (!context.mounted) return;
                _snack(context, 'dio HTTP ${response.statusCode}');
              } on DioException catch (error) {
                if (!context.mounted) return;
                _snack(context, 'dio failed: ${error.type.name}');
              }
            },
          ),
          _Row(
            label: 'Open a second screen',
            onPressed: () {
              Navigator.of(context).pushNamed('/second');
            },
          ),
          _Row(
            label: 'Native crash (SIGSEGV)',
            onPressed: () {
              ObserveTesting.triggerNativeCrash();
            },
          ),
        ],
      ),
    );
  }

  void _snack(BuildContext context, String message) {
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }
}

class SecondScreen extends StatelessWidget {
  const SecondScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Second screen')),
      body: Center(
        child: Text(
          'Session ${Observe.getSessionId() ?? '-'}',
          style: Theme.of(context).textTheme.titleMedium,
        ),
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.label, required this.onPressed});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: FilledButton.tonal(
        onPressed: onPressed,
        child: SizedBox(
          width: double.infinity,
          child: Text(label, textAlign: TextAlign.center),
        ),
      ),
    );
  }
}
