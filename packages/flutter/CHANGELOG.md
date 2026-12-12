# Changelog

## 0.1.0

Initial release: the Flutter counterpart of `@mobile-observability/react-native`,
speaking the same ingest protocol.

- Crash reporting for uncaught Dart errors, framework errors, native crashes
  (signals + NSExceptions + MetricKit on iOS; JVM crashes + ANRs on Android)
  and persisted JS-fatals replayed on the next launch.
- Sessions per foreground period with errored/crashed statuses.
- Startup metrics: cold launch, warm launch, TTR, TTI.
- Screen metrics from a `NavigatorObserver`: cold/warm TTR and TTI.
- Network tracking through an instrumented `HttpClient`, with opt-in redacted
  response bodies and full URLs.
- Breadcrumbs with on-device redaction of credential-like keys.
- Persistent offline queue with gzip uploads, exponential backoff,
  `Retry-After` support and poison-batch dropping.
- Per-installation sampling with the same FNV-1a hash as the TypeScript SDK.
