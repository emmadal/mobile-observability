import 'package:mobile_observability/protocol/constants.dart';

/// Serialisable form of one protocol item.
///
/// Every item serialises to JSON the server's Zod schema accepts: `eventId`
/// and `timestamp` are required, strings are truncated to the protocol limits
/// before they leave the device.
abstract class Item {
  const Item();

  /// Discriminator the server switches on: `error`, `session`, `metric`,
  /// `request` or `event`.
  String get type;

  String get eventId;
  int get timestamp;
  String? get sessionId;

  Map<String, Object?> toJson();
}

/// Common fields of every item but a session (sessions carry their own id).
abstract class TimestampedItem extends Item {
  const TimestampedItem({required this.eventId, required this.timestamp, this.sessionId});

  @override
  final String eventId;
  @override
  final int timestamp;
  @override
  final String? sessionId;
}

/// One stack frame of an exception.
class Frame {
  const Frame({
    this.function,
    this.file,
    this.line,
    this.column,
    this.inApp,
    this.native,
    this.module,
    this.address,
  });

  final String? function;
  final String? file;
  final int? line;
  final int? column;
  final bool? inApp;
  final bool? native;

  /// Binary image (iOS) or package (Android) for native frames.
  final String? module;
  final String? address;

  Map<String, Object?> toJson() => <String, Object?>{
        if (function != null) 'function': truncated(function!, 256),
        if (file != null) 'file': truncated(file!, 512),
        if (line != null) 'line': line,
        if (column != null) 'column': column,
        if (inApp != null) 'inApp': inApp,
        if (native != null) 'native': native,
        if (module != null) 'module': truncated(module!, 256),
        if (address != null) 'address': truncated(address!, 32),
      };
}

/// Context attached before an error: the trail the user followed.
class Breadcrumb {
  const Breadcrumb({
    required this.timestamp,
    required this.category,
    required this.message,
    this.level,
    this.data,
  });

  final int timestamp;
  final String category;
  final String message;
  final String? level;
  final Map<String, Object?>? data;

  Map<String, Object?> toJson() => <String, Object?>{
        'timestamp': timestamp,
        'category': category,
        'message': truncated(message, Limits.maxMessageLength),
        if (level != null) 'level': level,
        if (data != null) 'data': data,
      };
}

/// A captured error: fatal or handled, with its frames and breadcrumbs.
class ErrorItem extends TimestampedItem {
  const ErrorItem({
    required super.eventId,
    required super.timestamp,
    super.sessionId,
    required this.origin,
    required this.kind,
    required this.fatal,
    required this.handled,
    required this.exceptionType,
    required this.exceptionMessage,
    required this.frames,
    this.rawStack,
    this.breadcrumbs = const [],
    this.routeName,
    this.tags,
  });

  @override
  String get type => 'error';

  /// `js` for Dart errors, `native` for Swift/Kotlin crashes.
  final String origin;
  final String kind;
  final bool fatal;
  final bool handled;
  final String exceptionType;
  final String exceptionMessage;
  final List<Frame> frames;
  final String? rawStack;
  final List<Breadcrumb> breadcrumbs;
  final String? routeName;
  final Map<String, String>? tags;

  @override
  Map<String, Object?> toJson() => <String, Object?>{
        'type': type,
        'eventId': eventId,
        'timestamp': timestamp,
        if (sessionId != null) 'sessionId': sessionId,
        'origin': origin,
        'kind': kind,
        'fatal': fatal,
        'handled': handled,
        'exception': <String, Object?>{
          'type': truncated(exceptionType, 256),
          'message': truncated(exceptionMessage, Limits.maxMessageLength),
          'frames': [
            for (final frame in frames.take(Limits.maxFrames)) frame.toJson(),
          ],
        },
        if (rawStack != null) 'rawStack': truncated(rawStack!, Limits.maxRawStackLength),
        'breadcrumbs': [
          for (final breadcrumb in _lastBreadcrumbs(breadcrumbs, Limits.maxBreadcrumbs))
            breadcrumb.toJson(),
        ],
        if (routeName != null) 'routeName': truncated(routeName!, 256),
        if (tags != null)
          'tags': {
            for (final entry in tags!.entries)
              if (entry.value.isNotEmpty) entry.key: truncated(entry.value, 256),
          },
      };
}

/// The most recent `limit` breadcrumbs, like the server's `slice(-limit)`.
List<Breadcrumb> _lastBreadcrumbs(List<Breadcrumb> breadcrumbs, int limit) {
  if (breadcrumbs.length <= limit) return breadcrumbs;
  return breadcrumbs.sublist(breadcrumbs.length - limit);
}

/// A lifecycle record of one foreground period.
class SessionItem extends Item {
  const SessionItem({
    required this.sessionId,
    required this.startedAt,
    required this.status,
    required this.errorCount,
    required this.init,
    this.endedAt,
  });

  @override
  String get type => 'session';

  @override
  String get eventId => sessionId;

  @override
  int get timestamp => startedAt;

  @override
  final String sessionId;
  final int startedAt;
  final int? endedAt;
  final String status;
  final int errorCount;

  /// True for the first update of a session.
  final bool init;

  @override
  Map<String, Object?> toJson() => <String, Object?>{
        'type': type,
        'sessionId': sessionId,
        'startedAt': startedAt,
        if (endedAt != null) 'endedAt': endedAt,
        'status': status,
        'errorCount': errorCount,
        'init': init,
      };
}

/// A startup or navigation performance metric, in milliseconds.
class MetricItem extends TimestampedItem {
  const MetricItem({
    required super.eventId,
    required super.timestamp,
    super.sessionId,
    required this.name,
    required this.valueMs,
    this.routeName,
    this.params,
  });

  @override
  String get type => 'metric';

  final String name;
  final double valueMs;
  final String? routeName;
  final Map<String, Object?>? params;

  @override
  Map<String, Object?> toJson() => <String, Object?>{
        'type': type,
        'eventId': eventId,
        'timestamp': timestamp,
        if (sessionId != null) 'sessionId': sessionId,
        'name': name,
        'valueMs': _round(valueMs),
        if (routeName != null) 'routeName': truncated(routeName!, 256),
        if (params != null) 'params': params,
      };

  /// Two decimals at most, like `Math.round(value * 100) / 100`.
  static double _round(double value) => (value * 100).roundToDouble() / 100;
}

/// One completed HTTP request.
class RequestItem extends TimestampedItem {
  const RequestItem({
    required super.eventId,
    required super.timestamp,
    super.sessionId,
    required this.method,
    required this.host,
    required this.path,
    required this.statusCode,
    required this.durationMs,
    this.bytesReceived,
    this.bytesSent,
    this.timeToFirstByteMs,
    this.traceId,
    this.error,
    this.errorMessage,
    this.url,
    this.contentType,
    this.responseBody,
    this.routeName,
    this.networkType,
  });

  @override
  String get type => 'request';

  final String method;
  final String host;
  final String path;

  /// `0` when no response arrived.
  final int statusCode;
  final int durationMs;
  final int? bytesReceived;
  final int? bytesSent;
  final int? timeToFirstByteMs;
  final String? traceId;
  final String? error;
  final String? errorMessage;
  final String? url;
  final String? contentType;
  final String? responseBody;
  final String? routeName;
  final String? networkType;

  @override
  Map<String, Object?> toJson() => <String, Object?>{
        'type': type,
        'eventId': eventId,
        'timestamp': timestamp,
        if (sessionId != null) 'sessionId': sessionId,
        'method': _method,
        'host': truncated(host, 255),
        'path': truncated(path, 1024),
        'statusCode': statusCode,
        'durationMs': durationMs,
        if (bytesReceived != null) 'bytesReceived': bytesReceived,
        if (bytesSent != null) 'bytesSent': bytesSent,
        if (timeToFirstByteMs != null) 'timeToFirstByteMs': timeToFirstByteMs,
        if (traceId != null) 'traceId': traceId,
        if (error != null) 'error': truncated(error!, 256),
        if (errorMessage != null) 'errorMessage': truncated(errorMessage!, 512),
        if (url != null) 'url': truncated(url!, Limits.maxUrlLength),
        if (contentType != null) 'contentType': truncated(contentType!, 128),
        if (responseBody != null) 'responseBody': truncated(responseBody!, Limits.maxResponseBodyLength),
        if (routeName != null) 'routeName': truncated(routeName!, 256),
        if (networkType != null) 'networkType': truncated(networkType!, 16),
      };

  String get _method {
    final upper = method.toUpperCase();
    return upper.length <= 16 ? upper : upper.substring(0, 16);
  }
}

/// A user-defined or internal SDK event.
class EventItem extends TimestampedItem {
  const EventItem({
    required super.eventId,
    required super.timestamp,
    super.sessionId,
    required this.name,
    this.severity = 'info',
    this.body,
    this.displayName,
    this.attributes,
  });

  @override
  String get type => 'event';

  final String name;
  final String severity;
  final String? body;
  final String? displayName;
  final Map<String, Object?>? attributes;

  @override
  Map<String, Object?> toJson() => <String, Object?>{
        'type': type,
        'eventId': eventId,
        'timestamp': timestamp,
        if (sessionId != null) 'sessionId': sessionId,
        'name': truncated(name, 128),
        'severity': severity,
        if (body != null) 'body': truncated(body!, 4096),
        if (displayName != null) 'displayName': truncated(displayName!, 128),
        if (attributes != null) 'attributes': attributes,
      };
}

/// The app that reported: version, build number, environment.
class AppContext {
  const AppContext({
    required this.version,
    required this.build,
    this.bundleId,
    this.environment = 'production',
  });

  final String version;
  final String build;
  final String? bundleId;
  final String environment;

  Map<String, Object?> toJson() => <String, Object?>{
        'version': version,
        'build': build,
        if (bundleId != null) 'bundleId': bundleId,
        'environment': environment,
      };
}

/// The device that reported: platform, OS version, hardware and locale.
class DeviceContext {
  const DeviceContext({
    required this.platform,
    required this.osVersion,
    this.model,
    this.manufacturer,
    this.isEmulator,
    this.locale,
  });

  /// `ios` or `android`.
  final String platform;
  final String osVersion;
  final String? model;
  final String? manufacturer;
  final bool? isEmulator;
  final String? locale;

  Map<String, Object?> toJson() => <String, Object?>{
        'platform': platform,
        'osVersion': truncated(osVersion, 64),
        if (model != null) 'model': truncated(model!, 128),
        if (manufacturer != null) 'manufacturer': truncated(manufacturer!, 128),
        if (isEmulator != null) 'isEmulator': isEmulator,
        if (locale != null) 'locale': truncated(locale!, 32),
      };
}

/// The signed-in user, attached to sessions, errors, events and requests.
class UserContext {
  const UserContext({required this.id, this.phone, this.segment});

  /// The app's own stable user identifier.
  final String id;
  final String? phone;
  final String? segment;

  Map<String, Object?> toJson() {
    final trimmedId = id.trim();
    final trimmedPhone = phone?.trim() ?? '';
    final trimmedSegment = segment?.trim() ?? '';
    return <String, Object?>{
      'id': trimmedId,
      if (trimmedPhone.isNotEmpty) 'phone': truncated(trimmedPhone, 32),
      if (trimmedSegment.isNotEmpty) 'segment': truncated(trimmedSegment, 64),
    };
  }
}

/// Envelope-level context: app identity, device identity, user.
///
/// Items recorded under different contexts are sent in separate envelopes.
class EnvelopeContext {
  const EnvelopeContext({
    required this.installationId,
    required this.app,
    required this.device,
    this.user,
  });

  final String installationId;
  final AppContext app;
  final DeviceContext device;
  final UserContext? user;

  Map<String, Object?> toJson() => <String, Object?>{
        'installationId': installationId,
        'app': app.toJson(),
        'device': device.toJson(),
        if (user != null) 'user': user!.toJson(),
      };
}

/// The full envelope: one upload of items sharing one context.
class Envelope {
  const Envelope({
    required this.sentAt,
    required this.sdkName,
    required this.sdkVersion,
    required this.context,
    required this.items,
  });

  final int sentAt;
  final String sdkName;
  final String sdkVersion;
  final EnvelopeContext context;
  final List<Item> items;

  Map<String, Object?> toJson() => <String, Object?>{
        'schemaVersion': currentSchemaVersion,
        'sentAt': sentAt,
        'sdk': {'name': sdkName, 'version': sdkVersion},
        'installationId': context.installationId,
        'app': context.app.toJson(),
        'device': context.device.toJson(),
        if (context.user != null) 'user': context.user!.toJson(),
        'items': [for (final item in items) item.toJson()],
      };
}
