import 'dart:convert' as convert;

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/protocol/schema.dart';
import 'package:mobile_observability/transport/queue.dart';

class MemoryStorage implements QueueStorage {
  final Map<String, String?> values = {};

  @override
  String? get(String key) => values[key];

  @override
  Future<void> set(String key, String? value) async {
    values[key] = value;
  }
}

EventItem event(String id) => EventItem(eventId: id, timestamp: 1000, name: 'tap');

EnvelopeContext context(String installationId) => EnvelopeContext(
      installationId: installationId,
      app: const AppContext(version: '1', build: '1'),
      device: const DeviceContext(platform: 'ios', osVersion: '17'),
    );

void main() {
  test('enqueue keeps FIFO order and nextBatch returns the same context', () {
    final queue = PersistentQueue(MemoryStorage());
    final contextA = context('a');
    queue.enqueue(contextA, event('1'));
    queue.enqueue(contextA, event('2'));

    final batch = queue.nextBatch(100, 100000)!;
    expect(batch.items.map((item) => item.eventId), ['1', '2']);
    expect(batch.context.installationId, 'a');
    expect(batch.entryCount, 2);
  });

  test('batches never mix contexts', () {
    final queue = PersistentQueue(MemoryStorage());
    queue.enqueue(context('a'), event('1'));
    queue.enqueue(context('a'), event('2'));
    queue.enqueue(context('b'), event('3'));

    final batch = queue.nextBatch(100, 100000)!;
    expect(batch.items.map((item) => item.eventId), ['1', '2']);
    queue.remove(batch);
    final second = queue.nextBatch(100, 100000)!;
    expect(second.items.map((item) => item.eventId), ['3']);
  });

  test('nextBatch respects the count and byte caps', () {
    final queue = PersistentQueue(MemoryStorage());
    final contextA = context('a');
    for (var index = 0; index < 10; index += 1) {
      queue.enqueue(contextA, event('item-$index'));
    }
    final byCount = queue.nextBatch(3, 100000)!;
    expect(byCount.items.length, 3);

    // One item is ~100 bytes of JSON; a 150-byte cap keeps one item only.
    final byBytes = queue.nextBatch(100, 150)!;
    expect(byBytes.items.length, 1);
  });

  test('items leave the queue only after remove', () {
    final queue = PersistentQueue(MemoryStorage());
    queue.enqueue(context('a'), event('1'));
    expect(queue.length, 1);
    final batch = queue.nextBatch(10, 100000)!;
    queue.remove(batch);
    expect(queue.length, 0);
  });

  test('oldest items drop first over the cap, and drops are counted', () {
    final queue = PersistentQueue(
      MemoryStorage(),
      queueLimits: const QueueLimits(maxItems: 5, maxBytes: 1000000),
    );
    final contextA = context('a');
    for (var index = 0; index < 8; index += 1) {
      queue.enqueue(contextA, event('item-$index'));
    }
    expect(queue.length, 5);
    expect(queue.droppedCount, 3);
    expect(queue.nextBatch(10, 100000)!.items.first.eventId, 'item-3');
  });

  test('the queue persists and restores its entries', () {
    final storage = MemoryStorage();
    final queue = PersistentQueue(storage);
    queue.enqueue(context('a'), event('1'));
    queue.enqueue(context('a'), event('2'));
    // enqueue schedules a debounced persist; force one now.
    queue.persist();

    final restored = PersistentQueue(storage);
    expect(restored.length, 2);
    expect(restored.nextBatch(10, 100000)!.items.map((item) => item.eventId), ['1', '2']);
  });

  test('round-trips items through JSON without losing fields', () {
    final storage = MemoryStorage();
    final queue = PersistentQueue(storage);
    final error = ErrorItem(
      eventId: 'e1',
      timestamp: 1700000000000,
      sessionId: 's1',
      origin: 'js',
      kind: 'exception',
      fatal: false,
      handled: true,
      exceptionType: 'StateError',
      exceptionMessage: 'no element',
      frames: const [
        Frame(function: 'main', file: 'main.dart', line: 3, column: 1, inApp: true),
      ],
      breadcrumbs: [
        const Breadcrumb(timestamp: 1, category: 'navigation', message: '/home'),
      ],
      routeName: '/home',
      tags: const {'flow': 'checkout'},
    );
    queue.enqueue(context('a'), error);
    queue.persist();

    final restored = PersistentQueue(storage);
    final item = restored.nextBatch(10, 100000)!.items.first as ErrorItem;
    expect(item.eventId, 'e1');
    expect(item.exceptionType, 'StateError');
    expect(item.frames.single.function, 'main');
    expect(item.breadcrumbs.single.message, '/home');
    expect(item.tags!['flow'], 'checkout');
    // The restored item serializes to the same JSON.
    expect(convert.jsonEncode(item.toJson()), convert.jsonEncode(error.toJson()));
  });

  test('a corrupt queue file starts empty instead of crashing', () {
    final storage = MemoryStorage()..values['queue.v1'] = '{not json';
    final queue = PersistentQueue(storage);
    expect(queue.length, 0);
  });

  test('contextKeyOf separates contexts by user', () {
    final base = context('a');
    final withUser = EnvelopeContext(
      installationId: 'a',
      app: base.app,
      device: base.device,
      user: const UserContext(id: 'u1'),
    );
    expect(contextKeyOf(base), isNot(contextKeyOf(withUser)));
    expect(contextKeyOf(base), contextKeyOf(context('a')));
  });
}
