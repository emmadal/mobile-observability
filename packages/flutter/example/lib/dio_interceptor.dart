import 'package:dio/dio.dart';
import 'package:mobile_observability/mobile_observability.dart';

/// Feeds dio traffic into the SDK without touching the app's call sites: add
/// it to a Dio instance and every request lands on the dashboard with its
/// `traceparent` injected upstream.
///
/// dio cannot be a dependency of the SDK itself (it would force it on every
/// app), so this lives in the app — copy it, adjust the ignore list, done.
class ObserveDioInterceptor extends Interceptor {
  ObserveDioInterceptor({this.shouldIgnore, this.fullUrls = true});

  /// Extra URLs to skip (the SDK's own ingest endpoint is always skipped).
  final bool Function(String url)? shouldIgnore;
  final bool fullUrls;

  /// Requests in flight, keyed by the RequestOptions identity that dio keeps
  /// from `onRequest` to `onResponse`/`onError`.
  final Map<int, _Pending> _pending = {};

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    final url = options.uri.toString();
    if (_ignored(url)) {
      handler.next(options);
      return;
    }
    final id = traceId();
    options.headers['traceparent'] = traceparent(id);
    _pending[identityHashCode(options)] = _Pending(
      method: options.method.toUpperCase(),
      url: url,
      startedAt: DateTime.now().millisecondsSinceEpoch,
      traceId: id,
    );
    handler.next(options);
  }

  @override
  void onResponse(
    Response<dynamic> response,
    ResponseInterceptorHandler handler,
  ) {
    final pending = _pending.remove(identityHashCode(response.requestOptions));
    if (pending != null) {
      _record(pending, statusCode: response.statusCode ?? 0);
    }
    handler.next(response);
  }

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    final pending = _pending.remove(identityHashCode(err.requestOptions));
    if (pending != null) {
      final status = err.response?.statusCode ?? 0;
      _record(
        pending,
        statusCode: status,
        error: status == 0 ? _failureKind(err) : null,
        errorMessage: err.message,
      );
    }
    handler.next(err);
  }

  bool _ignored(String url) {
    final base = Observe.ingestEndpoint;
    if (base != null && url.startsWith(base)) return true;
    return shouldIgnore?.call(url) ?? false;
  }

  void _record(
    _Pending pending, {
    required int statusCode,
    String? error,
    String? errorMessage,
  }) {
    final now = DateTime.now().millisecondsSinceEpoch;
    final sanitized = sanitizeUrl(pending.url);
    Observe.recordRequest(
      CompletedRequest(
        method: pending.method,
        host: sanitized.host,
        path: sanitized.path,
        url: fullUrls ? redactUrl(pending.url, Limits.maxUrlLength) : null,
        statusCode: statusCode,
        startedAt: pending.startedAt,
        durationMs: (now - pending.startedAt).clamp(0, 1 << 40),
        timeToFirstByteMs: statusCode > 0
            ? (now - pending.startedAt).clamp(0, 1 << 40)
            : null,
        error: error,
        errorMessage: errorMessage,
        traceId: pending.traceId,
      ),
    );
  }

  static String _failureKind(DioException err) {
    switch (err.type) {
      case DioExceptionType.connectionTimeout ||
          DioExceptionType.receiveTimeout ||
          DioExceptionType.sendTimeout:
        return 'timeout';
      case DioExceptionType.cancel:
        return 'aborted';
      default:
        return 'network error';
    }
  }
}

class _Pending {
  const _Pending({
    required this.method,
    required this.url,
    required this.startedAt,
    required this.traceId,
  });

  final String method;
  final String url;
  final int startedAt;
  final String traceId;
}
