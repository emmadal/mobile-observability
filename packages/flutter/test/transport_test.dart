import 'dart:convert' as convert;
import 'dart:io' as io;

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/protocol/schema.dart';
import 'package:mobile_observability/transport/queue.dart';
import 'package:mobile_observability/transport/transport.dart';

class MemoryStorage implements QueueStorage {
  final Map<String, String?> values = {};

  @override
  String? get(String key) => values[key];

  @override
  Future<void> set(String key, String? value) async {
    values[key] = value;
  }
}

class FakeServer {
  int status = 200;
  String? retryAfter;
  final requests = <({String url, Map<String, String> headers, String json})>[];

  Future<HttpResponse> post(String url, Map<String, String> headers, List<int> body) {
    final decoded = convert.utf8.decode(io.GZipCodec().decode(body));
    requests.add((url: url, headers: headers, json: decoded));
    return Future.value(HttpResponse(status: status, retryAfter: retryAfter));
  }
}

EnvelopeContext context() => EnvelopeContext(
      installationId: 'install-1',
      app: const AppContext(version: '1.0.0', build: '7'),
      device: const DeviceContext(platform: 'android', osVersion: '14'),
    );

void main() {
  test('sends a gzip envelope with the API key header and clears the queue', () async {
    final queue = PersistentQueue(MemoryStorage());
    final server = FakeServer();
    final transport = Transport(
      TransportOptions(
        endpoint: 'https://obs.example.com',
        apiKey: 'key-1',
        sdkName: 'mobile_observability_flutter',
        sdkVersion: '0.1.0',
        queue: queue,
        post: server.post,
        now: () => 1700000000000,
      ),
    );
    queue.enqueue(context(), EventItem(eventId: 'e1', timestamp: 1700000000000, name: 'tap'));

    final result = await transport.flush();
    expect(result, FlushResult.sent);
    expect(queue.length, 0);

    final request = server.requests.single;
    expect(request.url, 'https://obs.example.com/api/v1/envelope');
    expect(request.headers['x-mobs-key'], 'key-1');
    expect(request.headers['x-mobs-framework'], 'flutter');
    expect(request.headers['content-encoding'], 'gzip');
    final envelope = convert.jsonDecode(request.json) as Map<String, Object?>;
    expect(envelope['schemaVersion'], 1);
    expect(envelope['installationId'], 'install-1');
    expect((envelope['items']! as List).length, 1);
  });

  test('a 4xx drops the batch as poison', () async {
    final queue = PersistentQueue(MemoryStorage());
    final server = FakeServer()..status = 422;
    final transport = Transport(
      TransportOptions(
        endpoint: 'https://obs.example.com',
        apiKey: 'k',
        sdkName: 's',
        sdkVersion: '0',
        queue: queue,
        post: server.post,
      ),
    );
    queue.enqueue(context(), EventItem(eventId: 'e1', timestamp: 1, name: 'tap'));
    final result = await transport.flush();
    expect(result, FlushResult.dropped);
    expect(queue.length, 0);
  });

  test('a 5xx keeps the batch and backs off', () async {
    final queue = PersistentQueue(MemoryStorage());
    final server = FakeServer()..status = 500;
    final transport = Transport(
      TransportOptions(
        endpoint: 'https://obs.example.com',
        apiKey: 'k',
        sdkName: 's',
        sdkVersion: '0',
        queue: queue,
        post: server.post,
        now: () => 1000,
      ),
    );
    queue.enqueue(context(), EventItem(eventId: 'e1', timestamp: 1, name: 'tap'));
    final result = await transport.flush();
    expect(result, FlushResult.retry);
    expect(queue.length, 1);
    // The next flush inside the backoff window does not hit the server.
    final second = await transport.flush();
    expect(second, FlushResult.backoff);
    expect(server.requests, hasLength(1));
  });

  test('Retry-After is honored', () async {
    final queue = PersistentQueue(MemoryStorage());
    final server = FakeServer()
      ..status = 429
      ..retryAfter = '30';
    final transport = Transport(
      TransportOptions(
        endpoint: 'https://obs.example.com',
        apiKey: 'k',
        sdkName: 's',
        sdkVersion: '0',
        queue: queue,
        post: server.post,
        now: () => 1000,
      ),
    );
    queue.enqueue(context(), EventItem(eventId: 'e1', timestamp: 1, name: 'tap'));
    await transport.flush();
    // 30 s of backoff means the next flush is a backoff, not a request.
    final second = await transport.flush();
    expect(second, FlushResult.backoff);
    expect(server.requests, hasLength(1));
  });

  test('batches are bounded by 100 items per envelope', () async {
    final queue = PersistentQueue(MemoryStorage());
    final server = FakeServer();
    final transport = Transport(
      TransportOptions(
        endpoint: 'https://obs.example.com',
        apiKey: 'k',
        sdkName: 's',
        sdkVersion: '0',
        queue: queue,
        post: server.post,
      ),
    );
    final contextA = context();
    for (var index = 0; index < 250; index += 1) {
      queue.enqueue(contextA, EventItem(eventId: 'e$index', timestamp: 1, name: 'tap'));
    }
    await transport.flush();
    expect(server.requests, hasLength(3));
    expect((convert.jsonDecode(server.requests[0].json) as Map)['items'], hasLength(100));
    expect(queue.length, 0);
  });

  test('concurrent flushes are ignored', () async {
    final queue = PersistentQueue(MemoryStorage());
    final transport = Transport(
      TransportOptions(
        endpoint: 'https://obs.example.com',
        apiKey: 'k',
        sdkName: 's',
        sdkVersion: '0',
        queue: queue,
        post: (url, headers, body) => Future.delayed(
          const Duration(milliseconds: 50),
          () => const HttpResponse(status: 200, retryAfter: null),
        ),
      ),
    );
    queue.enqueue(context(), EventItem(eventId: 'e1', timestamp: 1, name: 'tap'));
    final first = transport.flush();
    final second = await transport.flush();
    expect(second, FlushResult.busy);
    expect(await first, FlushResult.sent);
  });
}
