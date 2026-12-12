import 'dart:async' show Timer, unawaited;
import 'dart:convert' as convert;

import 'package:mobile_observability/protocol/schema.dart';

/// Envelope-level context. Items recorded under different contexts are sent
/// in separate envelopes.
export '../protocol/schema.dart' show EnvelopeContext;

/// One queued entry with its serialized size.
class QueueEntry {
  const QueueEntry({required this.contextKey, required this.item, required this.size});

  final String contextKey;
  final Item item;
  final int size;
}

/// Shape persisted to disk.
class PersistedQueue {
  const PersistedQueue({required this.version, required this.contexts, required this.entries});

  final int version;
  final Map<String, EnvelopeContext> contexts;
  final List<QueueEntry> entries;
}

/// Key-value persistence the queue saves its JSON snapshot to.
abstract class QueueStorage {
  String? get(String key);
  Future<void> set(String key, String? value);
}

class QueueLimits {
  const QueueLimits({required this.maxItems, required this.maxBytes});

  final int maxItems;
  final int maxBytes;
}

const defaultQueueLimits = QueueLimits(maxItems: 1000, maxBytes: 5 * 1024 * 1024);

/// A batch of items that share one context, ready for one envelope.
class Batch {
  const Batch({
    required this.context,
    required this.items,
    required this.entryCount,
    required this.contextKey,
  });

  final EnvelopeContext context;
  final List<Item> items;

  /// Number of leading queue entries of this context included in the batch.
  final int entryCount;
  final String contextKey;
}

const _storageKey = 'queue.v1';

String contextKeyOf(EnvelopeContext context) => convert.jsonEncode(<Object?>[
      context.installationId,
      context.app.toJson(),
      context.device.toJson(),
      context.user?.toJson(),
    ]);

/// Disk-backed FIFO of items waiting for upload (AC-9). Oldest items are
/// dropped first when over the cap; items leave the queue only after a 2xx.
class PersistentQueue {
  PersistentQueue(this._storage, {QueueLimits queueLimits = defaultQueueLimits})
      : _limits = queueLimits {
    _restore();
  }

  final QueueStorage _storage;
  final QueueLimits _limits;
  final Map<String, EnvelopeContext> _contexts = {};
  final List<QueueEntry> _entries = [];
  int _bytes = 0;
  Timer? _persistTimer;
  int droppedCount = 0;

  int get length => _entries.length;

  int get sizeInBytes => _bytes;

  void enqueue(EnvelopeContext context, Item item, {bool persistNow = false}) {
    final contextKey = contextKeyOf(context);
    _contexts[contextKey] = context;
    final size = convert.jsonEncode(item.toJson()).length;
    _entries.add(QueueEntry(contextKey: contextKey, item: item, size: size));
    _bytes += size;
    _enforceLimits();
    if (persistNow) {
      _persist();
    } else {
      _schedulePersist();
    }
  }

  /// The oldest items that share one context, bounded by count and bytes.
  Batch? nextBatch(int maxItems, int maxBytes) {
    if (_entries.isEmpty) return null;
    final first = _entries.first;
    final context = _contexts[first.contextKey];
    if (context == null) return null;
    final items = <Item>[];
    var bytes = 0;
    for (final entry in _entries) {
      if (entry.contextKey != first.contextKey) break;
      if (items.length >= maxItems) break;
      if (items.isNotEmpty && bytes + entry.size > maxBytes) break;
      items.add(entry.item);
      bytes += entry.size;
    }
    return Batch(
      context: context,
      items: items,
      entryCount: items.length,
      contextKey: first.contextKey,
    );
  }

  /// Removes a batch previously returned by `nextBatch`.
  void remove(Batch batch) {
    _entries.removeRange(0, batch.entryCount);
    _pruneContexts();
    _persist();
  }

  void clear() {
    _entries.clear();
    _contexts.clear();
    _bytes = 0;
    _persist();
  }

  Future<void> persist() async {
    final snapshot = PersistedQueue(version: 1, contexts: _contexts, entries: _entries);
    await _storage.set(
      _storageKey,
      _entries.isEmpty ? null : convert.jsonEncode(_snapshotToJson(snapshot)),
    );
  }

  void _persist() {
    // Fire-and-forget persistence; ordering is guaranteed by dart:io's
    // single-threaded event loop per zone.
    unawaited(persist());
  }

  void _schedulePersist() {
    if (_persistTimer != null) return;
    _persistTimer = Timer(const Duration(milliseconds: 250), () {
      _persistTimer = null;
      _persist();
    });
  }

  /// Cancels the debounced persist; tests and teardown use this so no timer
  /// outlives the queue.
  void dispose() {
    _persistTimer?.cancel();
    _persistTimer = null;
  }

  Map<String, Object?> _snapshotToJson(PersistedQueue snapshot) => {
        'version': snapshot.version,
        'contexts': {
          for (final entry in snapshot.contexts.entries) entry.key: entry.value.toJson(),
        },
        'entries': [
          for (final entry in snapshot.entries)
            {
              'contextKey': entry.contextKey,
              'item': entry.item.toJson(),
              'size': entry.size,
            },
        ],
      };

  void _enforceLimits() {
    while (_entries.length > _limits.maxItems ||
        (_bytes > _limits.maxBytes && _entries.length > 1)) {
      final dropped = _entries.removeAt(0);
      _bytes -= dropped.size;
      droppedCount += 1;
    }
    _pruneContexts();
  }

  void _pruneContexts() {
    final used = {for (final entry in _entries) entry.contextKey};
    _contexts.removeWhere((key, _) => !used.contains(key));
  }

  void _restore() {
    final raw = _storage.get(_storageKey);
    if (raw == null) return;
    try {
      final parsed = convert.jsonDecode(raw) as Map<String, Object?>;
      final version = parsed['version'];
      final rawEntries = parsed['entries'];
      if (version != 1 || rawEntries is! List) return;
      final contexts = <String, EnvelopeContext>{};
      final rawContexts = parsed['contexts'];
      if (rawContexts is Map) {
        for (final entry in rawContexts.entries) {
          if (entry.key is! String) continue;
          final context = _contextFromJson(entry.key as String, entry.value);
          if (context != null) contexts[entry.key as String] = context;
        }
      }
      _contexts
        ..clear()
        ..addAll(contexts);
      _entries.clear();
      for (final rawEntry in rawEntries) {
        if (rawEntry is! Map) continue;
        final contextKey = rawEntry['contextKey'];
        if (contextKey is! String || !_contexts.containsKey(contextKey)) continue;
        final item = _itemFromJson(rawEntry['item']);
        final size = rawEntry['size'];
        if (item == null || size is! int) continue;
        _entries.add(QueueEntry(contextKey: contextKey, item: item, size: size));
      }
      _bytes = _entries.fold(0, (total, entry) => total + entry.size);
      _enforceLimits();
    } on Exception {
      // Corrupt queue file: start empty rather than crash.
    }
  }
}

/// Deserializes one stored item back into a typed [Item].
Item? _itemFromJson(Object? json) {
  if (json is! Map) return null;
  final map = json as JsonMap;
  switch (json['type']) {
    case 'error':
      return _errorFromJson(map);
    case 'session':
      return _sessionFromJson(map);
    case 'metric':
      return _metricFromJson(map);
    case 'request':
      return _requestFromJson(map);
    case 'event':
      return _eventFromJson(map);
    default:
      return null;
  }
}

/// A map decoded by `dart:convert`, whose keys are always strings but whose
/// static type stays `Map<Object?, Object?>`.
typedef JsonMap = Map<Object?, Object?>;

String _str(JsonMap map, String key, [String fallback = '']) {
  final value = map[key];
  return value is String ? value : fallback;
}

int _intOf(JsonMap map, String key, [int fallback = 0]) {
  final value = map[key];
  return value is int ? value : (value is num ? value.toInt() : fallback);
}

double _doubleOf(JsonMap map, String key, [double fallback = 0]) {
  final value = map[key];
  return value is num ? value.toDouble() : fallback;
}

bool _boolOf(JsonMap map, String key, [bool fallback = false]) {
  final value = map[key];
  return value is bool ? value : fallback;
}

Map<String, Object?>? _mapOf(JsonMap map, String key) {
  final value = map[key];
  if (value is! Map) return null;
  return {
    for (final entry in value.entries)
      if (entry.key is String) entry.key as String: entry.value,
  };
}

Map<String, String>? _stringMapOf(JsonMap map, String key) {
  final value = map[key];
  if (value is! Map) return null;
  return {
    for (final entry in value.entries)
      if (entry.key is String && entry.value is String)
        entry.key as String: entry.value as String,
  };
}

List<Frame> _framesOf(JsonMap map) {
  final value = map['frames'];
  if (value is! List) return const [];
  return [
    for (final raw in value)
      if (raw is Map)
        Frame(
          function: raw['function'] is String ? raw['function'] as String : null,
          file: raw['file'] is String ? raw['file'] as String : null,
          line: raw['line'] is int ? raw['line'] as int : null,
          column: raw['column'] is int ? raw['column'] as int : null,
          inApp: raw['inApp'] is bool ? raw['inApp'] as bool : null,
          native: raw['native'] is bool ? raw['native'] as bool : null,
          module: raw['module'] is String ? raw['module'] as String : null,
          address: raw['address'] is String ? raw['address'] as String : null,
        ),
  ];
}

List<Breadcrumb> _breadcrumbsOf(JsonMap map) {
  final value = map['breadcrumbs'];
  if (value is! List) return const [];
  return [
    for (final raw in value)
      if (raw is Map)
        Breadcrumb(
          timestamp: _intOf(raw, 'timestamp'),
          category: _str(raw, 'category'),
          message: _str(raw, 'message'),
          level: raw['level'] is String ? raw['level'] as String : null,
          data: _mapOf(raw, 'data'),
        ),
  ];
}

ErrorItem _errorFromJson(JsonMap json) {
  final exception = _mapOf(json, 'exception');
  return ErrorItem(
    eventId: _str(json, 'eventId'),
    timestamp: _intOf(json, 'timestamp'),
    sessionId: json['sessionId'] is String ? json['sessionId'] as String : null,
    origin: _str(json, 'origin', 'js'),
    kind: _str(json, 'kind', 'exception'),
    fatal: _boolOf(json, 'fatal'),
    handled: _boolOf(json, 'handled'),
    exceptionType: exception == null ? '' : _str(exception, 'type'),
    exceptionMessage: exception == null ? '' : _str(exception, 'message'),
    frames: exception == null ? const [] : _framesOf(exception),
    rawStack: json['rawStack'] is String ? json['rawStack'] as String : null,
    breadcrumbs: _breadcrumbsOf(json),
    routeName: json['routeName'] is String ? json['routeName'] as String : null,
    tags: _stringMapOf(json, 'tags'),
  );
}

SessionItem _sessionFromJson(JsonMap json) => SessionItem(
      sessionId: _str(json, 'sessionId'),
      startedAt: _intOf(json, 'startedAt'),
      endedAt: json['endedAt'] is int ? json['endedAt'] as int : null,
      status: _str(json, 'status', 'ok'),
      errorCount: _intOf(json, 'errorCount'),
      init: _boolOf(json, 'init'),
    );

MetricItem _metricFromJson(JsonMap json) => MetricItem(
      eventId: _str(json, 'eventId'),
      timestamp: _intOf(json, 'timestamp'),
      sessionId: json['sessionId'] is String ? json['sessionId'] as String : null,
      name: _str(json, 'name'),
      valueMs: _doubleOf(json, 'valueMs'),
      routeName: json['routeName'] is String ? json['routeName'] as String : null,
      params: _mapOf(json, 'params'),
    );

RequestItem _requestFromJson(JsonMap json) => RequestItem(
      eventId: _str(json, 'eventId'),
      timestamp: _intOf(json, 'timestamp'),
      sessionId: json['sessionId'] is String ? json['sessionId'] as String : null,
      method: _str(json, 'method'),
      host: _str(json, 'host'),
      path: _str(json, 'path'),
      statusCode: _intOf(json, 'statusCode'),
      durationMs: _intOf(json, 'durationMs'),
      bytesReceived: json['bytesReceived'] is int ? json['bytesReceived'] as int : null,
      bytesSent: json['bytesSent'] is int ? json['bytesSent'] as int : null,
      timeToFirstByteMs:
          json['timeToFirstByteMs'] is int ? json['timeToFirstByteMs'] as int : null,
      traceId: json['traceId'] is String ? json['traceId'] as String : null,
      error: json['error'] is String ? json['error'] as String : null,
      errorMessage: json['errorMessage'] is String ? json['errorMessage'] as String : null,
      url: json['url'] is String ? json['url'] as String : null,
      contentType: json['contentType'] is String ? json['contentType'] as String : null,
      responseBody: json['responseBody'] is String ? json['responseBody'] as String : null,
      routeName: json['routeName'] is String ? json['routeName'] as String : null,
      networkType: json['networkType'] is String ? json['networkType'] as String : null,
    );

EventItem _eventFromJson(JsonMap json) => EventItem(
      eventId: _str(json, 'eventId'),
      timestamp: _intOf(json, 'timestamp'),
      sessionId: json['sessionId'] is String ? json['sessionId'] as String : null,
      name: _str(json, 'name'),
      severity: _str(json, 'severity', 'info'),
      body: json['body'] is String ? json['body'] as String : null,
      displayName: json['displayName'] is String ? json['displayName'] as String : null,
      attributes: _mapOf(json, 'attributes'),
    );

EnvelopeContext? _contextFromJson(String key, Object? json) {
  if (json is! Map) return null;
  final map = json as JsonMap;
  final app = _mapOf(map, 'app');
  final device = _mapOf(map, 'device');
  final user = _mapOf(map, 'user');
  if (app == null || device == null) return null;
  return EnvelopeContext(
    installationId: _str(map, 'installationId'),
    app: AppContext(
      version: _str(app, 'version'),
      build: _str(app, 'build'),
      bundleId: app['bundleId'] is String ? app['bundleId'] as String : null,
      environment: _str(app, 'environment', 'production'),
    ),
    device: DeviceContext(
      platform: _str(device, 'platform'),
      osVersion: _str(device, 'osVersion'),
      model: device['model'] is String ? device['model'] as String : null,
      manufacturer:
          device['manufacturer'] is String ? device['manufacturer'] as String : null,
      isEmulator: device['isEmulator'] is bool ? device['isEmulator'] as bool : null,
      locale: device['locale'] is String ? device['locale'] as String : null,
    ),
    user: user == null
        ? null
        : UserContext(
            id: _str(user, 'id'),
            phone: user['phone'] is String ? user['phone'] as String : null,
            segment: user['segment'] is String ? user['segment'] as String : null,
          ),
  );
}
