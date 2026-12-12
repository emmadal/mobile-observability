import 'dart:math' as math;

const minDelayMs = 1000;
const maxDelayMs = 5 * 60 * 1000;

final _random = math.Random();

/// Exponential backoff with full jitter, bounded to [1 s, 5 min] (AC-9).
int backoffDelay(int attempt, {double Function()? random}) {
  final rand = random ?? _random.nextDouble;
  final exponent = attempt < 0 ? 0 : attempt;
  final ceiling = minDelayMs * _pow2(exponent);
  final bounded = ceiling > maxDelayMs ? maxDelayMs : ceiling;
  final jitter = bounded * (0.5 + rand() * 0.5);
  final delay = jitter.round();
  return delay < minDelayMs ? minDelayMs : (delay > maxDelayMs ? maxDelayMs : delay);
}

/// `2^exponent` without a dependency; caps at 1<<62.
int _pow2(int exponent) => 1 << (exponent > 61 ? 61 : exponent);

/// Parses `Retry-After` (seconds or HTTP date) into a delay in ms, capped at
/// 5 min. Returns null when the header is absent or unparsable.
int? parseRetryAfter(String? value, int now) {
  if (value == null || value.isEmpty) return null;
  final seconds = num.tryParse(value.trim());
  if (seconds != null) {
    return _cap(seconds * 1000);
  }
  final date = _tryParseHttpDate(value.trim());
  if (date == null) return null;
  return _cap(date.millisecondsSinceEpoch - now);
}

int _cap(num delayMs) {
  if (delayMs <= 0) return 0;
  return delayMs > maxDelayMs ? maxDelayMs : delayMs.toInt();
}

final _monthNames = <String, int>{
  'jan': 1,
  'feb': 2,
  'mar': 3,
  'apr': 4,
  'may': 5,
  'jun': 6,
  'jul': 7,
  'aug': 8,
  'sep': 9,
  'oct': 10,
  'nov': 11,
  'dec': 12,
};

/// Parses the IMF-fixdate / RFC 850 / asctime forms of `Retry-After`.
DateTime? _tryParseHttpDate(String value) {
  final match = _httpDatePattern.firstMatch(value);
  if (match == null) return null;
  final day = int.tryParse(match.group(1)!);
  final month = _monthNames[match.group(2)!.toLowerCase()];
  final year = int.tryParse(match.group(3)!);
  final hour = int.tryParse(match.group(4)!);
  final minute = int.tryParse(match.group(5)!);
  final second = int.tryParse(match.group(6)!);
  if (day == null || month == null || year == null) return null;
  if (hour == null || minute == null || second == null) return null;
  final fullYear = year < 100 ? 2000 + year : year;
  try {
    return DateTime.utc(fullYear, month, day, hour, minute, second);
  } on Exception {
    return null;
  }
}

/// Matches the day/month/year and time of the three HTTP date formats.
final _httpDatePattern = RegExp(
  r'\b(\d{1,2})[- ]([A-Za-z]{3})[- ](\d{2,4})\s+(\d{2}):(\d{2}):(\d{2})',
);
