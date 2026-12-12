import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/sessions/session_manager.dart';

var updates = <SessionUpdate>[];
var now = 0;

SessionManager manager() {
  updates = [];
  now = 1000000;
  return SessionManager(
    SessionManagerOptions(
      timeoutMs: 30000,
      now: () => now,
      onUpdate: (update) => updates.add(update),
    ),
  );
}

void main() {
  test('start emits the first session with init: true', () {
    final sessions = manager();
    sessions.start();
    expect(sessions.sessionId, isNotNull);
    expect(updates, hasLength(1));
    expect(updates.single.init, isTrue);
    expect(updates.single.status, 'ok');
    expect(updates.single.errorCount, 0);
    expect(updates.single.startedAt, 1000000);
  });

  test('a short background does not end the session', () {
    final sessions = manager();
    sessions.start();
    final firstId = sessions.sessionId;
    updates.clear();
    now += 1000;
    sessions.onBackground();
    now += 10000;
    sessions.onForeground();
    expect(sessions.sessionId, firstId);
    expect(updates.every((update) => update.endedAt == null), isTrue);
  });

  test('a long background ends the session and starts a new one', () {
    final sessions = manager();
    sessions.start();
    final firstId = sessions.sessionId;
    updates.clear();
    now += 1000;
    sessions.onBackground();
    now += 31000;
    sessions.onForeground();
    expect(sessions.sessionId, isNot(firstId));
    // The old session is re-emitted with its endedAt, the new one with init.
    final ended = updates.firstWhere(
      (update) => update.sessionId == firstId && update.endedAt != null,
    );
    expect(ended.endedAt, 1001000);
    expect(updates.last.init, isTrue);
    expect(updates.last.status, 'ok');
  });

  test('recordError escalates the status without emitting for non-fatal', () {
    final sessions = manager();
    sessions.start();
    updates.clear();
    sessions.recordError(fatal: false);
    expect(sessions.status, 'errored');
    expect(sessions.snapshot()!.errorCount, 1);
    expect(updates, isEmpty);
    sessions.recordError(fatal: false);
    expect(sessions.status, 'errored');
    expect(sessions.snapshot()!.errorCount, 2);
  });

  test('a fatal error marks the session crashed and emits at once', () {
    final sessions = manager();
    sessions.start();
    updates.clear();
    sessions.recordError(fatal: true);
    expect(updates.single.status, 'crashed');
    expect(updates.single.errorCount, 1);
    final snapshot = sessions.snapshot()!;
    expect(snapshot.status, 'crashed');
  });

  test('touch re-emits the current session unchanged', () {
    final sessions = manager();
    sessions.start();
    updates.clear();
    sessions.touch();
    expect(updates.single.sessionId, sessions.sessionId);
    expect(updates.single.init, isFalse);
  });
}
