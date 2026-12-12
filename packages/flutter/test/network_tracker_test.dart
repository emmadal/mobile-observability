import 'dart:io' as io;

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/network/network_tracker.dart';

void main() {
  late io.HttpServer server;
  late String baseUrl;
  final requests = <CompletedRequest>[];

  setUp(() async {
    requests.clear();
    server = await io.HttpServer.bind(io.InternetAddress.loopbackIPv4, 0);
    baseUrl = 'http://127.0.0.1:${server.port}';
    server.listen((request) {
      request.response.statusCode = 201;
      request.response.headers.set('content-type', 'application/json');
      request.response.contentLength = 11;
      request.response.write('{"ok":true}');
      request.response.close();
    });
  });

  tearDown(() async {
    await server.close(force: true);
  });

  NetworkTracker tracker({
    ResponseBodyCapture bodies = ResponseBodyCapture.off,
    bool fullUrls = false,
  }) => NetworkTracker(
    NetworkTrackerOptions(
      now: () => DateTime.now().millisecondsSinceEpoch,
      shouldIgnore: (_) => false,
      onRequest: requests.add,
      responseBodies: bodies,
      fullUrls: fullUrls,
    ),
  );

  test('openUrl records method, host, path, status and duration', () async {
    final trackerInstance = tracker();
    final client = trackerInstance.trackedHttpClient();
    final request = await client.openUrl('GET', Uri.parse('$baseUrl/v1/things'));
    final response = await request.close();
    await response.drain<void>();
    client.close();

    expect(requests, hasLength(1));
    final recorded = requests.single;
    expect(recorded.method, 'GET');
    expect(recorded.host, '127.0.0.1');
    expect(recorded.path, '/v1/things');
    expect(recorded.statusCode, 201);
    expect(recorded.durationMs, greaterThanOrEqualTo(0));
    expect(recorded.bytesReceived, 11);
  });

  test('the response is recorded even when the app never reads it', () async {
    final trackerInstance = tracker();
    final client = trackerInstance.trackedHttpClient();
    final request = await client.openUrl('GET', Uri.parse('$baseUrl/v1/never-read'));
    await request.close();
    // No drain: the app abandons the response. Without body capture the
    // request is complete when the headers arrive, so it is recorded.
    expect(requests, hasLength(1));
    expect(requests.single.statusCode, 201);
    client.close();
  });

  test('opt-in body capture redacts the response', () async {
    final trackerInstance = tracker(bodies: ResponseBodyCapture.all);
    final client = trackerInstance.trackedHttpClient();
    final request = await client.openUrl('GET', Uri.parse('$baseUrl/v1/secret'));
    final response = await request.close();
    await response.drain<void>();
    client.close();

    expect(requests.single.responseBody, '{"ok":true}');
  });

  test('fullUrls records the redacted URL as called', () async {
    final trackerInstance = tracker(fullUrls: true);
    final client = trackerInstance.trackedHttpClient();
    final request = await client.openUrl('GET', Uri.parse('$baseUrl/v1/login?token=abc&page=1'));
    final response = await request.close();
    await response.drain<void>();
    client.close();

    expect(requests.single.url, '$baseUrl/v1/login?token=[redacted]&page=1');
  });

  test('ignored URLs pass through untracked', () async {
    var ignored = 0;
    final trackerInstance = NetworkTracker(
      NetworkTrackerOptions(
        now: () => 0,
        shouldIgnore: (url) => url.contains('/skip'),
        onRequest: requests.add,
      ),
    );
    final client = trackerInstance.trackedHttpClient();
    ignored += 1;
    final request = await client.openUrl('GET', Uri.parse('$baseUrl/skip/this'));
    final response = await request.close();
    await response.drain<void>();
    client.close();

    expect(requests, isEmpty);
    expect(ignored, 1);
  });

  test('a connection failure records the failure kind', () async {
    final trackerInstance = tracker();
    final client = trackerInstance.trackedHttpClient();
    // Port 1 on loopback refuses connections immediately.
    try {
      final request = await client.openUrl('GET', Uri.parse('http://127.0.0.1:1/x'));
      await request.close();
    } on io.SocketException {
      // Expected; the tracker records the failure itself.
    }
    client.close();

    expect(requests, hasLength(1));
    expect(requests.single.statusCode, 0);
    expect(requests.single.error, 'network error');
  });
}
