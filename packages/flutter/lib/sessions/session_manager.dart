import 'package:mobile_observability/core/ids.dart';

/// One lifecycle update of a session.
class SessionUpdate {
  const SessionUpdate({
    required this.sessionId,
    required this.startedAt,
    required this.status,
    required this.errorCount,
    required this.init,
    this.endedAt,
  });

  final String sessionId;
  final int startedAt;
  final int? endedAt;
  final String status;
  final int errorCount;
  final bool init;
}

class SessionManagerOptions {
  const SessionManagerOptions({required this.timeoutMs, required this.now, required this.onUpdate});

  final int timeoutMs;
  final int Function() now;
  final void Function(SessionUpdate update) onUpdate;
}

/// One session per foreground period: a new session starts on cold start and
/// when the app returns after at least `timeoutMs` in background (AC-8).
class SessionManager {
  SessionManager(this._options);

  final SessionManagerOptions _options;
  SessionUpdate? _current;
  int? _backgroundedAt;

  String? get sessionId => _current?.sessionId;

  String? get status => _current?.status;

  /// Snapshot to persist with a fatal crash (the process will not live to
  /// send it).
  SessionUpdate? snapshot() => _current == null
      ? null
      : SessionUpdate(
          sessionId: _current!.sessionId,
          startedAt: _current!.startedAt,
          status: _current!.status,
          errorCount: _current!.errorCount,
          init: _current!.init,
          endedAt: _current!.endedAt,
        );

  void start() {
    _current = SessionUpdate(
      sessionId: uuid(),
      startedAt: _options.now(),
      status: 'ok',
      errorCount: 0,
      init: true,
    );
    _emit();
  }

  void onBackground() {
    if (_current == null || _backgroundedAt != null) return;
    _backgroundedAt = _options.now();
    _emit();
  }

  void onForeground() {
    if (_backgroundedAt == null) return;
    final away = _options.now() - _backgroundedAt!;
    final endedAt = _backgroundedAt;
    _backgroundedAt = null;
    if (away >= _options.timeoutMs) {
      _end(endedAt!);
      start();
    }
  }

  void recordError({required bool fatal}) {
    if (_current == null) return;
    // Sessions are immutable snapshots; a new update replaces the old one.
    final updated = SessionUpdate(
      sessionId: _current!.sessionId,
      startedAt: _current!.startedAt,
      endedAt: _current!.endedAt,
      status: _nextStatus(fatal),
      errorCount: _current!.errorCount + 1,
      init: _current!.init,
    );
    _current = updated;
    if (fatal) _emit();
  }

  String _nextStatus(bool fatal) {
    if (fatal) return 'crashed';
    return _current!.status == 'ok' ? 'errored' : _current!.status;
  }

  /// Re-sends the current session unchanged, e.g. after sign-in, so the
  /// server links it to the user without waiting for the session to
  /// background.
  void touch() => _emit();

  void _end(int endedAt) {
    if (_current == null) return;
    _current = SessionUpdate(
      sessionId: _current!.sessionId,
      startedAt: _current!.startedAt,
      endedAt: endedAt,
      status: _current!.status,
      errorCount: _current!.errorCount,
      init: _current!.init,
    );
    _emit();
    _current = null;
  }

  void _emit() {
    if (_current == null) return;
    _options.onUpdate(_current!);
    // Subsequent updates are no longer the first one.
    _current = SessionUpdate(
      sessionId: _current!.sessionId,
      startedAt: _current!.startedAt,
      endedAt: _current!.endedAt,
      status: _current!.status,
      errorCount: _current!.errorCount,
      init: false,
    );
  }
}
