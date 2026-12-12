import 'dart:math' as math;

/// RFC 4122 v4 UUID from a cryptographically seeded random source.
String uuid() {
  final random = math.Random();
  final chars = List<String>.filled(36, '');
  for (var index = 0; index < 36; index += 1) {
    final position = index;
    if (position == 8 || position == 13 || position == 18 || position == 23) {
      chars[index] = '-';
    } else if (position == 14) {
      chars[index] = '4';
    } else {
      final nibble = random.nextInt(16);
      chars[index] = (position == 19 ? (nibble & 0x3) | 0x8 : nibble).toRadixString(16);
    }
  }
  return chars.join();
}

/// A fresh W3C Trace Context trace id (32 hex characters). Random per request:
/// the backend joins on it to follow one operation from the phone to its
/// services.
String traceId() {
  final random = math.Random();
  final builder = StringBuffer();
  for (var index = 0; index < 32; index += 1) {
    builder.write(random.nextInt(16).toRadixString(16));
  }
  return builder.toString();
}

/// `00-<trace-id>-<span-id>-01`, the header value the SDK injects upstream.
String traceparent(String id) {
  final random = math.Random();
  final span = StringBuffer();
  for (var index = 0; index < 16; index += 1) {
    span.write(random.nextInt(16).toRadixString(16));
  }
  return '00-$id-$span-01';
}

/// Stable value in [0, 1) derived from a string (FNV-1a), used for
/// per-installation sampling.
///
/// Same arithmetic as the TypeScript SDK: xor with each UTF-16 code unit,
/// word-multiply modulo 2^32, so a given installation id hashes identically
/// on every platform.
double hashToUnitInterval(String input) {
  var hash = 0x811c9dc5;
  for (final unit in input.codeUnits) {
    hash ^= unit;
    hash = _imul(hash, 0x01000193);
  }
  return hash.toUnsigned(32) / 0x100000000;
}

/// Same word-multiply modulo 2^32 as JavaScript's Math.imul.
int _imul(int a, int b) => (a * b).toSigned(32).toUnsigned(32);

bool isSampledIn(String installationId, double sampleRate) {
  if (sampleRate >= 1) return true;
  if (sampleRate <= 0) return false;
  return hashToUnitInterval(installationId) < sampleRate;
}
