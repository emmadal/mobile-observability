import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/transport/backoff.dart';

void main() {
  test('backoffDelay is bounded to [1 s, 5 min]', () {
    for (var attempt = 0; attempt < 20; attempt += 1) {
      final delay = backoffDelay(attempt, random: () => 0.0);
      expect(delay, greaterThanOrEqualTo(minDelayMs));
      expect(delay, lessThanOrEqualTo(maxDelayMs));
    }
    for (var attempt = 0; attempt < 20; attempt += 1) {
      final delay = backoffDelay(attempt, random: () => 1.0);
      expect(delay, greaterThanOrEqualTo(minDelayMs));
      expect(delay, lessThanOrEqualTo(maxDelayMs));
    }
  });

  test('backoffDelay grows exponentially with attempt', () {
    // Full jitter: rand 1 -> the ceiling itself; attempt 0's ceiling is 1 s.
    expect(backoffDelay(0, random: () => 1.0), 1000);
    expect(backoffDelay(1, random: () => 1.0), 2000);
    expect(backoffDelay(2, random: () => 1.0), 4000);
    expect(backoffDelay(20, random: () => 1.0), maxDelayMs);
  });

  test('parseRetryAfter reads seconds and caps at 5 min', () {
    expect(parseRetryAfter('3', 0), 3000);
    expect(parseRetryAfter('100000', 0), maxDelayMs);
    expect(parseRetryAfter('0', 0), 0);
    expect(parseRetryAfter('-5', 0), 0);
    expect(parseRetryAfter(null, 0), isNull);
    expect(parseRetryAfter('not a date', 0), isNull);
  });

  test('parseRetryAfter reads HTTP dates', () {
    // Wed, 21 Oct 2015 07:28:00 GMT
    final epoch = DateTime.utc(2015, 10, 21, 7, 27, 30).millisecondsSinceEpoch;
    expect(
      parseRetryAfter('Wed, 21 Oct 2015 07:28:00 GMT', epoch),
      30000,
    );
  });
}
