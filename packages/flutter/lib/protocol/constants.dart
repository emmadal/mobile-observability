/// Envelope schema version written by this SDK release.
const int currentSchemaVersion = 1;

/// The server accepts the current schema version and the one before it (AC-16).
bool isSupportedSchemaVersion(Object? version) =>
    version is int && version >= 1 && version <= currentSchemaVersion;

/// Envelope and item size limits shared with the server and the other SDKs.
abstract final class Limits {
  static const maxEnvelopeBytes = 1000000;
  static const maxItemsPerEnvelope = 500;
  static const maxItemBytes = 64 * 1024;
  static const maxMessageLength = 1024;
  static const maxFrames = 100;
  static const maxBreadcrumbs = 100;
  static const maxRawStackLength = 32 * 1024;
  static const maxMetricValueMs = 60 * 60 * 1000;
  /// Response body kept per request (characters).
  static const maxResponseBodyLength = 4096;
  /// Full URL kept per request (characters).
  static const maxUrlLength = 2048;
}

/// Startup metric names the server understands (AC-6).
const startupMetrics = <String>[
  'app_startup.cold_launch_time',
  'app_startup.warm_launch_time',
  'app_startup.bundle_load_time',
  'app_startup.ttr',
  'app_startup.tti',
];

/// Navigation (per-screen) metric names the server understands.
const navigationMetrics = <String>[
  'navigation.cold_ttr',
  'navigation.warm_ttr',
  'navigation.tti',
];

/// Every metric name the server accepts.
const metricNames = <String>[...startupMetrics, ...navigationMetrics];

/// Error origins on the wire: interpreted code (`js` — Dart for Flutter, JS
/// for React Native) and native code (`native` — Swift or Kotlin).
///
/// The server schema only accepts `js` | `native`, so Dart errors are sent as
/// `js`, exactly like the React Native SDK's JS errors.
const errorOrigins = <String>['js', 'native'];

/// How the error was surfaced.
const errorKinds = <String>[
  'exception',
  'promise_rejection',
  'signal',
  'native_crash',
  'anr',
  'hang',
  'oom',
];

/// Lifecycle states of a session.
const sessionStatuses = <String>['ok', 'errored', 'crashed', 'abnormal'];

/// Severity ladder of events.
const severities = <String>['trace', 'debug', 'info', 'warn', 'error', 'fatal'];

/// Breadcrumb categories the server understands.
const breadcrumbCategories = <String>[
  'navigation',
  'request',
  'error',
  'app_state',
  'event',
  'console',
  'user',
];

/// Internal SDK events use this prefix and are hidden from the Events page.
const internalEventPrefix = r'$';

/// Internal events both SDKs send as `event` items, read by the dashboard
/// (journeys, connectivity, frustration). Names are part of the protocol.
abstract final class InternalEvents {
  /// Repeated taps on one spot: the user hammered something that did not
  /// answer.
  static const rageTap = r'$ui.rage_tap';
  static const offline = r'$net.offline';
  static const online = r'$net.online';
  static const background = r'$app.background';
  static const foreground = r'$app.foreground';
  static const deviceHealth = r'$device.health';
}

/// A rage tap: at least [minTaps] taps within [windowMs], each within
/// [radius] logical pixels of the first tap of the burst.
abstract final class RageTapRule {
  static const minTaps = 3;
  static const windowMs = 1000;
  static const radius = 32.0;
}

/// Paths of the ingest API, under the project endpoint.
abstract final class IngestPaths {
  static const envelope = '/api/v1/envelope';
  static const config = '/api/v1/config';
  static const sourcemaps = '/api/v1/sourcemaps';
}

/// SDK family sent with every ingest request. A project has one ingest key
/// per framework: the server rejects a key used by the other SDK.
const String sdkFramework = 'flutter';

/// HTTP headers of the ingest API.
abstract final class Headers {
  /// Public ingest key of the project.
  static const apiKey = 'x-mobs-key';

  /// SDK framework claiming the key.
  static const framework = 'x-mobs-framework';
}

/// Truncates a string to `max` characters, matching the server's schema.
String truncated(String value, int max) =>
    value.length <= max ? value : value.substring(0, max);

/// Free-form JSON values an envelope can hold.
sealed class JsonValue {
  const JsonValue();

  dynamic get value => switch (this) {
        JsonString(:final value) => value,
        JsonNumber(:final value) => value,
        JsonBoolean(:final value) => value,
        JsonNull() => null,
        JsonList(:final value) => [for (final item in value) item.value],
        JsonObject(:final value) => {
            for (final entry in value.entries) entry.key: entry.value.value,
          },
      };
}

class JsonString extends JsonValue {
  const JsonString(this.value);
  @override
  final String value;
}

class JsonNumber extends JsonValue {
  const JsonNumber(this.value);
  @override
  final num value;
}

class JsonBoolean extends JsonValue {
  const JsonBoolean(this.value);
  @override
  final bool value;
}

class JsonNull extends JsonValue {
  const JsonNull();
}

class JsonList extends JsonValue {
  const JsonList(this.value);
  @override
  final List<JsonValue> value;
}

class JsonObject extends JsonValue {
  const JsonObject(this.value);
  @override
  final Map<String, JsonValue> value;
}

/// Maximum nesting depth of a JSON-like value, as the server enforces.
const maxJsonDepth = 8;

/// True when a JSON-like value nests no deeper than `maxJsonDepth`.
bool isWithinJsonDepth(Object? value, [int maxDepth = maxJsonDepth]) {
  final stack = <(Object?, int)>[(value, 0)];
  while (stack.isNotEmpty) {
    final (node, depth) = stack.removeLast();
    if (node is! Map && node is! List) continue;
    if (depth >= maxDepth) return false;
    final children = node is Map ? node.values : node as List<Object?>;
    for (final child in children) {
      stack.add((child, depth + 1));
    }
  }
  return true;
}
