import 'dart:async';
// This file wraps dart:io HTTP plumbing and hands every IOSink to the app,
// which owns closing it; the linter cannot follow that transfer.
// ignore_for_file: close_sinks
import 'dart:convert' as convert;
import 'dart:io' as io;
import 'dart:typed_data';

import 'package:mobile_observability/core/ids.dart';
import 'package:mobile_observability/core/redact.dart';
import 'package:mobile_observability/protocol/constants.dart';

/// One completed HTTP request, shaped for the protocol.
class CompletedRequest {
  const CompletedRequest({
    required this.method,
    required this.host,
    required this.path,
    required this.statusCode,
    required this.startedAt,
    required this.durationMs,
    this.bytesReceived,
    this.bytesSent,
    this.timeToFirstByteMs,
    this.error,
    this.errorMessage,
    this.url,
    this.contentType,
    this.responseBody,
    this.traceId,
  });

  final String method;
  final String host;
  final String path;

  /// `0` when no response arrived.
  final int statusCode;
  final int startedAt;
  final int durationMs;
  final int? bytesReceived;
  final int? bytesSent;
  final int? timeToFirstByteMs;

  /// Failure kind when no response arrived: network error, timeout, aborted.
  final String? error;
  final String? errorMessage;

  /// Full URL as called, credential-like query values redacted (opt-in).
  final String? url;
  final String? contentType;

  /// Redacted start of the response body (opt-in: errors only, or every
  /// response).
  final String? responseBody;
  final String? traceId;
}

/// Summary of requests that finished in a window, for TTI params.
class RequestSummary {
  const RequestSummary({
    required this.count,
    required this.failed,
    required this.bytesReceived,
    required this.bytesSent,
    required this.totalDuration,
    this.slowest,
  });

  final int count;
  final int failed;
  final int bytesReceived;
  final int bytesSent;
  final int totalDuration;
  final SlowestRequest? slowest;
}

class SlowestRequest {
  const SlowestRequest({
    required this.duration,
    required this.host,
    required this.statusCode,
    this.timeToFirstByte,
    this.bytesReceived,
  });

  final int duration;
  final String host;
  final int statusCode;
  final int? timeToFirstByte;
  final int? bytesReceived;
}

/// Which responses keep their redacted body.
enum ResponseBodyCapture { off, errors, all }

class NetworkTrackerOptions {
  const NetworkTrackerOptions({
    required this.now,
    required this.shouldIgnore,
    required this.onRequest,
    this.responseBodies = ResponseBodyCapture.off,
    this.fullUrls = false,
  });

  final int Function() now;
  final bool Function(String url) shouldIgnore;
  final void Function(CompletedRequest request) onRequest;
  final ResponseBodyCapture responseBodies;
  final bool fullUrls;
}

const _ringSize = 200;
const _maxBodyReadBytes = 1024 * 1024;

/// Records the HTTP requests the app makes (AC-5).
///
/// dart:io cannot monkey-patch its global `HttpClient` the way the React
/// Native SDK patches XMLHttpRequest, so instrumentation is opt-in per
/// client: apps build requests through `ObserveHttpClient` (or a
/// `NetworkTracker.trackedClient()`), and packages like dio get an
/// interceptor that feeds [record] directly.
class NetworkTracker {
  NetworkTracker(this.options);

  final NetworkTrackerOptions options;
  final List<CompletedRequest> _recent = [];

  bool _installed = false;

  bool get isInstalled => _installed;

  /// Marks tracking as active; the client handed out by
  /// `trackedHttpClient()` from now on feeds this tracker.
  void install() {
    _installed = true;
  }

  void uninstall() {
    _installed = false;
  }

  /// A new dart:io HttpClient whose requests are recorded while they run.
  io.HttpClient trackedHttpClient() => _TrackedHttpClient(this);

  /// Whether a response with this status keeps its body under the configured
  /// mode.
  bool keepsBody(int statusCode) {
    switch (options.responseBodies) {
      case ResponseBodyCapture.all:
        return statusCode > 0;
      case ResponseBodyCapture.errors:
        return statusCode >= 400;
      case ResponseBodyCapture.off:
        return false;
    }
  }

  /// `{ url }` with the redacted full URL when full URLs are on, `null`
  /// otherwise.
  String? fullUrl(String url) => options.fullUrls ? redactUrl(url, Limits.maxUrlLength) : null;

  /// Summary of requests that finished in [from, to], for
  /// time-to-interactive params.
  RequestSummary? summarize(int from, int to) {
    final inWindow = _recent
        .where(
          (request) => request.startedAt >= from && request.startedAt + request.durationMs <= to,
        )
        .toList();
    if (inWindow.isEmpty) return null;
    final failed = inWindow.where((request) => isFailure(request.statusCode)).length;
    final completed = inWindow.where((request) => request.statusCode > 0).toList();
    CompletedRequest? slowest;
    for (final request in completed) {
      if (slowest == null || request.durationMs > slowest.durationMs) slowest = request;
    }
    return RequestSummary(
      count: inWindow.length,
      failed: failed,
      bytesReceived: _sum([for (final request in inWindow) request.bytesReceived ?? 0]),
      bytesSent: _sum([for (final request in inWindow) request.bytesSent ?? 0]),
      totalDuration: _sum([for (final request in inWindow) request.durationMs]),
      slowest: slowest == null
          ? null
          : SlowestRequest(
              duration: slowest.durationMs,
              host: slowest.host,
              statusCode: slowest.statusCode,
              timeToFirstByte: slowest.timeToFirstByteMs,
              bytesReceived: slowest.bytesReceived,
            ),
    );
  }

  void record(CompletedRequest request) {
    _recent.add(request);
    if (_recent.length > _ringSize) {
      _recent.removeRange(0, _recent.length - _ringSize);
    }
    options.onRequest(request);
  }
}

bool isFailure(int statusCode) => statusCode == 0 || statusCode >= 400;

int _sum(List<int> values) => values.fold(0, (total, value) => total + value);

/// Splits a URL into host and path without query or fragment, as the server
/// groups on them.
({String host, String path}) sanitizeUrl(String url) {
  final uri = _tryParse(url);
  if (uri == null || !uri.hasScheme || uri.host.isEmpty) {
    return (host: '', path: url.split('?')[0].split('#')[0]);
  }
  final path = uri.path.isEmpty ? '/' : uri.path;
  return (host: uri.host, path: path);
}

Uri? _tryParse(String url) {
  try {
    return Uri.parse(url);
  } on FormatException {
    return null;
  }
}

/// A dart:io HttpClient whose `open`/`openUrl` requests are recorded while
/// they run, with `traceparent` injected upstream.
class _TrackedHttpClient implements io.HttpClient {
  _TrackedHttpClient(this.tracker);

  final NetworkTracker tracker;
  final io.HttpClient _delegate = io.HttpClient();

  @override
  Future<io.HttpClientRequest> open(String method, String host, int port, String path) =>
      openUrl(method, Uri.parse(_uriOf(host, port, path)));

  @override
  Future<io.HttpClientRequest> openUrl(String method, Uri url) async {
    final href = url.toString();
    if (tracker.options.shouldIgnore(href)) {
      return _delegate.openUrl(method, url);
    }
    final id = traceId();
    final io.HttpClientRequest delegateRequest;
    try {
      delegateRequest = await _delegate.openUrl(method, url);
    } on Exception {
      tracker.record(_failed(method, href, id, 'network error'));
      rethrow;
    }
    try {
      delegateRequest.headers.set('traceparent', traceparent(id));
    } on Exception {
      // Headers frozen; the id still records locally.
    }
    return _TrackedHttpClientRequest(
      delegate: delegateRequest,
      tracker: tracker,
      method: method.toUpperCase(),
      url: href,
      startedAt: tracker.options.now(),
      traceId: id,
    );
  }

  CompletedRequest _failed(String method, String url, String id, String kind) {
    final sanitized = sanitizeUrl(url);
    return CompletedRequest(
      method: method.toUpperCase(),
      host: sanitized.host,
      path: sanitized.path,
      url: tracker.fullUrl(url),
      statusCode: 0,
      startedAt: tracker.options.now(),
      durationMs: 0,
      error: kind,
      traceId: id,
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => _delegate.noSuchMethod(invocation);

  @override
  void close({bool force = false}) => _delegate.close(force: force);

  static String _uriOf(String host, int port, String path) {
    final scheme = port == 443 ? 'https' : 'http';
    final portPart = port == 80 || port == 443 ? '' : ':$port';
    return '$scheme://$host$portPart$path';
  }
}

/// Streams the response to the app untouched while recording its completion.
class _TrackedHttpClientRequest implements io.HttpClientRequest {
  _TrackedHttpClientRequest({
    required this.delegate,
    required this.tracker,
    required this.method,
    required this.url,
    required this.startedAt,
    required this.traceId,
  });

  final io.HttpClientRequest delegate;
  final NetworkTracker tracker;
  @override
  final String method;
  final String url;
  final int startedAt;
  final String traceId;

  @override
  Future<io.HttpClientResponse> close() async {
    final io.HttpClientResponse response;
    try {
      response = await delegate.close();
    } on Exception {
      tracker.record(_failed('network error'));
      rethrow;
    }
    // Without body capture the request is complete the moment the headers
    // arrive: record it now, whatever the app does with the body (drain,
    // ignore it). `bytesReceived` uses Content-Length when the server sends
    // one, exactly like the React Native SDK's fetch tracking.
    if (!tracker.keepsBody(response.statusCode)) {
      _recordFromHeaders(response);
      return response;
    }
    return _TrackedHttpClientResponse(delegate: response, request: this);
  }

  void _recordFromHeaders(io.HttpClientResponse response) {
    final now = tracker.options.now();
    final sanitized = sanitizeUrl(url);
    final length = response.contentLength;
    tracker.record(
      CompletedRequest(
        method: method,
        host: sanitized.host,
        path: sanitized.path,
        url: tracker.fullUrl(url),
        statusCode: response.statusCode,
        startedAt: startedAt,
        durationMs: (now - startedAt).clamp(0, 1 << 40),
        bytesReceived: length >= 0 ? length : null,
        timeToFirstByteMs: (now - startedAt).clamp(0, 1 << 40),
        contentType: response.headers.value(io.HttpHeaders.contentTypeHeader),
        traceId: traceId,
      ),
    );
  }

  CompletedRequest _failed(String kind) {
    final sanitized = sanitizeUrl(url);
    return CompletedRequest(
      method: method,
      host: sanitized.host,
      path: sanitized.path,
      url: tracker.fullUrl(url),
      statusCode: 0,
      startedAt: startedAt,
      durationMs: _elapsed(),
      error: kind,
      traceId: traceId,
    );
  }

  int _elapsed() {
    final now = tracker.options.now();
    return (now - startedAt).clamp(0, 1 << 40);
  }

  @override
  Future<io.HttpClientResponse> get done => close();

  @override
  void add(List<int> chunk) => delegate.add(chunk);

  @override
  void write(Object? object) => delegate.write(object);

  @override
  Future<dynamic> addStream(Stream<List<int>> stream) => delegate.addStream(stream);
  @override
  void writeAll(Iterable<Object?> objects, [String separator = '']) =>
      delegate.writeAll(objects, separator);

  @override
  void writeln([Object? object = '']) => delegate.writeln(object);

  @override
  void writeCharCode(int charCode) => delegate.writeCharCode(charCode);

  @override
  void addError(Object error, [StackTrace? stackTrace]) => delegate.addError(error, stackTrace);

  @override
  Future<void> flush() => delegate.flush();

  @override
  void abort([Object? exception, StackTrace? stackTrace]) => delegate.abort(exception, stackTrace);

  @override
  dynamic noSuchMethod(Invocation invocation) => delegate.noSuchMethod(invocation);
}

class _TrackedHttpClientResponse extends Stream<List<int>> implements io.HttpClientResponse {
  _TrackedHttpClientResponse._(this.delegate, this.request) {
    // Backpressure: pausing the app's stream pauses the real response. The
    // closures defer reading `_subscription`, assigned below.
    _controller = StreamController<List<int>>(
      onPause: () => _subscription.pause(),
      onResume: () => _subscription.resume(),
      onCancel: () {
        // The app abandoned the body; keep draining it so the request is
        // still recorded, but stop feeding the canceled controller.
        _appCancelled = true;
        return Future<void>.value();
      },
    );
    // The SDK subscribes to the real response immediately and records the
    // request when it completes, however the app consumes the body (drain,
    // plain listen, or never reading it at all). The app reads the body
    // through [_controller], which replays and forwards the same chunks.
    _subscription = delegate.listen(
      (chunk) {
        _readBytes += chunk.length;
        if (_chunks.length <= _maxBodyReadBytes) _chunks.add(chunk);
        if (!_appCancelled) _controller.add(chunk);
      },
      onError: _controller.addError,
      onDone: () {
        _controller.close();
        _record();
      },
      // The controller propagates the app's backpressure itself.
      cancelOnError: false,
    );
  }

  factory _TrackedHttpClientResponse({
    required io.HttpClientResponse delegate,
    required _TrackedHttpClientRequest request,
  }) => _TrackedHttpClientResponse._(delegate, request);

  final io.HttpClientResponse delegate;
  final _TrackedHttpClientRequest request;
  final _chunks = BytesBuilder();
  late final StreamController<List<int>> _controller;
  // Lives as long as the response; it is never cancelled by us.
  // ignore: cancel_subscriptions
  late final StreamSubscription<List<int>> _subscription;
  int _readBytes = 0;
  bool _recorded = false;
  bool _appCancelled = false;

  NetworkTracker get _tracker => request.tracker;

  @override
  StreamSubscription<List<int>> listen(
    void Function(List<int> chunk)? onData, {
    Function? onError,
    void Function()? onDone,
    bool? cancelOnError,
  }) => _controller.stream.listen(
    onData,
    onError: onError,
    onDone: onDone,
    cancelOnError: cancelOnError ?? false,
  );

  void _record() {
    if (_recorded) return;
    _recorded = true;
    final now = _tracker.options.now();
    final sanitized = sanitizeUrl(request.url);
    final contentType = delegate.headers.value(io.HttpHeaders.contentTypeHeader);
    final status = delegate.statusCode;
    final bodyBytes = _chunks.takeBytes();
    final captured = _isReadableBody(contentType) && bodyBytes.isNotEmpty
        ? _redactedBody(bodyBytes)
        : null;
    _tracker.record(
      CompletedRequest(
        method: request.method,
        host: sanitized.host,
        path: sanitized.path,
        url: _tracker.fullUrl(request.url),
        statusCode: status,
        startedAt: request.startedAt,
        durationMs: (now - request.startedAt).clamp(0, 1 << 40),
        bytesReceived: _readBytes,
        timeToFirstByteMs: (now - request.startedAt).clamp(0, 1 << 40),
        contentType: contentType,
        responseBody: captured,
        traceId: request.traceId,
      ),
    );
  }

  /// Redacts and truncates a body; malformed UTF-8 never throws.
  String? _redactedBody(List<int> bytes) {
    try {
      final text = convert.utf8.decode(bytes, allowMalformed: true);
      return sanitizeResponseBody(text, Limits.maxResponseBodyLength);
    } on Exception {
      return null;
    }
  }

  @override
  io.HttpHeaders get headers => delegate.headers;

  @override
  int get statusCode => delegate.statusCode;

  @override
  String get reasonPhrase => delegate.reasonPhrase;

  @override
  bool get isRedirect => delegate.isRedirect;

  @override
  List<io.RedirectInfo> get redirects => delegate.redirects;

  @override
  Future<io.HttpClientResponse> redirect([String? method, Uri? url, bool? followLoops]) =>
      delegate.redirect(method, url, followLoops);

  @override
  bool get persistentConnection => delegate.persistentConnection;

  @override
  dynamic noSuchMethod(Invocation invocation) => delegate.noSuchMethod(invocation);
}

/// Text-like and not a never-ending event stream: worth reading.
bool _isReadableBody(String? contentType) {
  if (contentType == null || contentType.isEmpty) return true;
  return _textContentType.hasMatch(contentType) && !_streamContentType.hasMatch(contentType);
}

final _textContentType = RegExp(r'json|text|xml|html|x-www-form-urlencoded', caseSensitive: false);
final _streamContentType = RegExp(r'event-stream', caseSensitive: false);
