import 'dart:io' as io;

import 'package:material_ui/material_ui.dart';
import 'package:mobile_observability/mobile_observability.dart';

/// Base URL of the dashboard that receives the envelopes. Run the platform
/// locally (`pnpm dev`) and point this at your machine's address, or at the
/// deployed dashboard.
const endpoint = String.fromEnvironment(
  'MOBS_ENDPOINT',
  defaultValue: 'http://127.0.0.1:3000',
);

/// Public ingest key of the project, passed with --dart-define.
const apiKey = String.fromEnvironment('MOBS_KEY', defaultValue: 'pk_test_example');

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

class ExampleApp extends StatelessWidget {
  const ExampleApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'mobile-observability example',
      navigatorObservers: [Observe.navigatorObserver],
      routes: {
        '/second': (context) => const SecondScreen(),
      },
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
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('mobile-observability example')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('Endpoint: $endpoint', style: Theme.of(context).textTheme.bodySmall),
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
            label: 'Tracked HTTP request',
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
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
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
