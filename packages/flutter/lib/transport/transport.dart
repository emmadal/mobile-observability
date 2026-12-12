import 'dart:convert' as convert;
import 'dart:io' as io;

import 'package:mobile_observability/protocol/constants.dart';
import 'package:mobile_observability/protocol/schema.dart';
import 'package:mobile_observability/transport/backoff.dart';
import 'package:mobile_observability/transport/queue.dart';

export '../core/ids.dart' show traceId, traceparent;

/// How an HTTP response reaches the transport: status and headers only.
class HttpResponse {
  const HttpResponse({required this.status, required this.retryAfter});

  final int status;

  /// Value of the `Retry-After` header, when present.
  final String? retryAfter;
}

/// Posts one gzip-compressed envelope.
typedef HttpPost = Future<HttpResponse> Function(
  String url,
  Map<String, String> headers,
  List<int> body,
);

/// Response headers of [Transport.defaultPost], flattened.
class PostResult {
  const PostResult(this.status, this.retryAfter);
  final int status;
  final String? retryAfter;
}

/// Posts one gzip-compressed envelope with dart:io's HttpClient.
Future<HttpResponse> defaultPost(
  String url,
  Map<String, String> headers,
  List<int> body,
) async {
  final client = io.HttpClient();
  try {
    final request = await client.postUrl(Uri.parse(url));
    headers.forEach((name, value) {
      request.headers.add(name, value);
    });
    request.add(body);
    final response = await request.close();
    final status = response.statusCode;
    final retryAfter = response.headers.value(io.HttpHeaders.retryAfterHeader);
    await response.drain<void>();
    return HttpResponse(status: status, retryAfter: retryAfter);
  } finally {
    client.close(force: true);
  }
}

class TransportOptions {
  const TransportOptions({
    required this.endpoint,
    required this.apiKey,
    required this.sdkName,
    required this.sdkVersion,
    required this.queue,
    this.post = defaultPost,
    this.now,
    this.batchSize,
  });

  final String endpoint;
  final String apiKey;
  final String sdkName;
  final String sdkVersion;
  final PersistentQueue queue;
  final HttpPost post;
  final int Function()? now;

  /// Max items per envelope.
  final int? batchSize;
}

enum FlushResult { sent, empty, backoff, retry, dropped, busy }

final _maxEnvelopeJsonBytes = (Limits.maxEnvelopeBytes * 0.9).floor();
const _nonRetryable = {400, 401, 403, 404, 413, 422};

/// Sends queued items as gzip envelopes. 2xx removes the batch, 4xx (except
/// 408/429) drops it as poison, anything else backs off and retries (AC-9).
class Transport {
  Transport(this.options)
      : _now = options.now ?? defaultNow,
        _batchSize =
            (options.batchSize ?? 100) < Limits.maxItemsPerEnvelope ? (options.batchSize ?? 100) : Limits.maxItemsPerEnvelope;

  final TransportOptions options;
  final int Function() _now;
  final int _batchSize;
  int _attempt = 0;
  int _nextAttemptAt = 0;
  bool _inFlight = false;

  static int defaultNow() => DateTime.now().millisecondsSinceEpoch;

  String get envelopeUrl =>
      '${options.endpoint.replaceAll(RegExp(r'/+$'), '')}${IngestPaths.envelope}';

  /// Sends batches until the queue is empty or a send fails.
  Future<FlushResult> flush() async {
    if (_inFlight) return FlushResult.busy;
    _inFlight = true;
    try {
      var result = FlushResult.empty;
      for (;;) {
        final step = await _sendOne();
        if (step == FlushResult.empty) return result;
        result = step;
        if (step != FlushResult.sent && step != FlushResult.dropped) return step;
      }
    } finally {
      _inFlight = false;
    }
  }

  Future<FlushResult> _sendOne() async {
    final queue = options.queue;
    if (queue.length == 0) return FlushResult.empty;
    if (_now() < _nextAttemptAt) return FlushResult.backoff;
    final batch = queue.nextBatch(_batchSize, _maxEnvelopeJsonBytes);
    if (batch == null) return FlushResult.empty;

    final encoded = convert.jsonEncode(_envelopeFor(batch).toJson());
    final body = io.GZipCodec(level: 6).encode(convert.utf8.encode(encoded));

    HttpResponse response;
    try {
      response = await options.post(
        envelopeUrl,
        {
          'content-type': 'application/json',
          'content-encoding': 'gzip',
          Headers.apiKey: options.apiKey,
          Headers.framework: sdkFramework,
        },
        body,
      );
    } on Exception {
      _scheduleRetry(null);
      return FlushResult.retry;
    }

    if (response.status >= 200 && response.status < 300) {
      _attempt = 0;
      _nextAttemptAt = 0;
      queue.remove(batch);
      return FlushResult.sent;
    }
    if (_nonRetryable.contains(response.status)) {
      queue.remove(batch);
      return FlushResult.dropped;
    }
    _scheduleRetry(parseRetryAfter(response.retryAfter, _now()));
    return FlushResult.retry;
  }

  void _scheduleRetry(int? retryAfterMs) {
    final delay = retryAfterMs ?? backoffDelay(_attempt);
    _attempt += 1;
    _nextAttemptAt = _now() + delay;
  }

  Envelope _envelopeFor(Batch batch) => Envelope(
        sentAt: _now(),
        sdkName: options.sdkName,
        sdkVersion: options.sdkVersion,
        context: EnvelopeContext(
          installationId: batch.context.installationId,
          app: batch.context.app,
          device: batch.context.device,
          user: batch.context.user,
        ),
        items: batch.items,
      );
}
