# mobile_observability (Flutter)

Crash reporting, error grouping, startup/screen performance and network
monitoring for Flutter apps, powered by the
[mobile-observability](https://github.com/emmadal/mobile-observability)
platform. This is the Flutter counterpart of
[`@mobile-observability/react-native`](../react-native): both speak the same
ingest protocol, so one project dashboard shows sessions, issues and metrics
from iOS, Android and React Native apps alike.

## Features

- **Crash reporting** — uncaught Dart errors (`FlutterError.onError`,
  `PlatformDispatcher.onError`), unhandled async errors, and native crashes
  (fatal signals and uncaught exceptions on iOS via a signal handler and
  MetricKit; JVM crashes and ANRs on Android) reported on the next launch.
- **Sessions** — one session per foreground period, with `ok`, `errored` and
  `crashed` statuses, attached to every item.
- **Startup metrics** — cold launch, warm launch, time to first render (TTR)
  and time to interactive (TTI), measured from process start.
- **Screen metrics** — per-screen `navigation.cold_ttr`, `warm_ttr` and `tti`
  from a `NavigatorObserver`.
- **Network monitoring** — an instrumented `HttpClient` records method,
  status, duration and sizes; opt-in redacted response bodies and full URLs.
- **Breadcrumbs and redaction** — the trail before every error, with
  credential-like keys (`password`, `token`, `card`, `otp`, `pin`...) redacted
  on device, in attributes, bodies and URLs.
- **Offline queue** — items persist on disk and survive restarts; uploads are
  gzip-compressed with exponential backoff and poison-batch dropping.
  Connectivity transitions are recorded as `$net.offline` / `$net.online`
  events, which the dashboard turns into time offline per session.
- **Rage taps** — three or more taps within one second on one spot send a
  `$ui.rage_tap` event with the screen and the tap count, plus a breadcrumb.
  The SDK observes the global pointer route and never handles the touch.

## Getting started

```bash
flutter pub add mobile_observability
```

## Usage

Configure at the top of `main()`, then set up once:

```dart
import 'package:flutter/material.dart';
import 'package:mobile_observability/mobile_observability.dart';

void main() {
  Observe.configure(
    const ObserveConfig(
      apiKey: 'mobs_pk_fl_...', // Flutter key from Settings; React Native keys are rejected
      endpoint: 'https://observability.example.com',
      environment: 'production',
    ),
  );
  Observe.setup(); // error handlers, lifecycle, first-frame timing

  runApp(const MyApp());
}
```

Attach screen metrics by adding the observer to your navigator:

```dart
MaterialApp(
  navigatorObservers: [Observe.navigatorObserver],
  // ...
)
```

Identify users, log events, and mark a screen interactive:

```dart
Observe.setUser(const ObserveUser(id: account.id, segment: 'merchant'));
Observe.logEvent('checkout.completed', displayName: 'Checkout');
Observe.markInteractive(); // TTI for the app or the focused screen

try {
  await charge();
} catch (error) {
  Observe.reportError(error, const CaptureContext(tags: {'flow': 'checkout'}));
}
```

Sending your own HTTP requests through the tracked client records them:

```dart
final client = Observe.httpClient(); // a dart:io HttpClient that reports
final response = await client.postUrl(Uri.parse('https://api.example.com/v1/x'));
```

### Configuration

| Option                     | Default      | Description                                                                                 |
| -------------------------- | ------------ | ------------------------------------------------------------------------------------------- |
| `apiKey` / `endpoint`      | —            | Flutter ingest key (`mobs_pk_fl_…`) and dashboard base URL. A React Native key is rejected. |
| `sampleRate`               | `1`          | Fraction of installations that report.                                                      |
| `dispatchInDebug`          | `false`      | Debug builds do not dispatch unless true.                                                   |
| `environment`              | `production` | Free-form tag shown on the dashboard.                                                       |
| `sessionTimeoutMs`         | `30000`      | Background duration that starts a new session.                                              |
| `networkTrackingEnabled`   | `true`       | Record requests.                                                                            |
| `networkResponseBodies`    | `off`        | `'off'`, `'errors'` (status ≥ 400) or `'all'` — redacted on device.                         |
| `networkFullUrls`          | `false`      | Send the full URL (credentials redacted).                                                   |
| `ignoreUrls`               | `[]`         | Substring or `RegExp` list of URLs to skip.                                                 |
| `hangThresholdMs`          | `2000`       | Frozen-frame duration reported as a hang.                                                   |
| `rageTapTrackingEnabled`   | `true`       | Report 3+ taps within 1 s on one spot as a `$ui.rage_tap` event (never handles the touch).  |
| `resourceSampleIntervalMs` | `300000`     | Battery/thermal/frame health sampling; 0 disables.                                          |
| `beforeSend`               | —            | Mutate or drop (return null) an error before it is queued.                                  |
| `flushIntervalMs`          | `10000`      | How often queued items are uploaded.                                                        |

### Stack traces

Dart stack traces already carry their file and line, so Flutter needs no
source-map upload. If you build with `--obfuscate`, also pass
`--split-debug-info=<dir>` and keep that directory: the symbols are the only
way to turn obfuscated frames back into readable names.

## Platform notes

- **iOS 13+** — the plugin starts a signal handler, an NSException handler and
  a MetricKit subscriber at launch; pending reports are handed to Dart on the
  next launch and deleted only once the SDK has them on disk.
- **Android API 23+** — `ApplicationExitInfo` and an uncaught-exception
  handler capture native crashes and ANRs; storage uses a file-backed
  key/value store in the app's files directory.
- Other platforms (web, desktop): the Dart side still reports errors,
  sessions and requests, without native crash capture or launch timings.

## Development

```bash
flutter analyze
flutter test
```

An interactive harness lives in `example/`: buttons to report a handled
error, throw a fatal one, log events, mark interactive, make a tracked HTTP
request and trigger a native crash. Run it against a local dashboard with:

```bash
cd example
flutter run \
  --dart-define=MOBS_ENDPOINT=http://127.0.0.1:3000 \
  --dart-define=MOBS_KEY=mobs_pk_fl_...
```

The example also verifies the plugin natively: `flutter build apk --debug`
compiles the Kotlin side, and `flutter build ios --simulator --debug` the
Swift side (with Swift Package Manager; a podspec is kept for CocoaPods).

The protocol (`lib/protocol`), transport and collectors are plain Dart and
mirror the TypeScript packages file by file.
