import 'dart:convert' as convert;

import 'package:mobile_observability/protocol/constants.dart';

/// Sensitive values never leave the device. Keys that look like credentials,
/// payment data or personal identifiers have their value replaced before the
/// item is queued (rule from the security checklist: passwords, OTPs, tokens,
/// card numbers and personal identifiers are never sent).
final _sensitiveKeyPattern = RegExp(
  r'pass(word)?|pwd|secret|token|otp|one[-_]?time|authorization|bearer|api[-_]?key|credential|card|cvv|cvc|ssn|social[-_]?security',
  caseSensitive: false,
);

const _redacted = '[redacted]';

/// Words of a camelCase, snake_case or kebab-case key, lowercased.
List<String> _keyWords(String key) => key
    .replaceAllMapped(
      RegExp(r'([a-z0-9])([A-Z])'),
      (match) => '${match.group(1)} ${match.group(2)}',
    )
    .toLowerCase()
    .split(RegExp(r'[^a-z0-9]+'));

bool isSensitiveKey(String key) {
  if (_sensitiveKeyPattern.hasMatch(key)) return true;
  // A PIN is a credential, but "pin" inside a word (shipping, mapping) is not.
  return _keyWords(key).any((word) => word == 'pin' || word == 'pincode');
}

/// Returns a copy where every sensitive top-level key is redacted.
Map<String, Object?> redactSensitive(Map<String, Object?> values) => {
      for (final entry in values.entries)
        entry.key: isSensitiveKey(entry.key) ? _redacted : entry.value,
    };

const _maxRedactDepth = 8;

/// Copy of a parsed JSON value with sensitive keys redacted at every level
/// (depth-capped).
Object? redactDeep(Object? value, [int depth = 0]) {
  if (value is! Map && value is! List) return value;
  if (depth >= _maxRedactDepth) return _redacted;
  if (value is List) {
    return [for (final entry in value) redactDeep(entry, depth + 1)];
  }
  return {
    for (final entry in (value as Map<Object?, Object?>).entries)
      if (entry.key is String)
        entry.key as String:
            isSensitiveKey(entry.key as String) ? _redacted : redactDeep(entry.value, depth + 1),
  };
}

/*
 * Key/value shapes found in bodies that are not parseable JSON (HTML error
 * pages, form-encoded or XML bodies, JSON too long or cut short). Every key
 * found is tested with isSensitiveKey, the same test the JSON path uses, so
 * both paths redact the same keys.
 */
/// `"key": value` (JSON-like text).
final _quotedPair = RegExp(
  r'("((?:[^"\\]|\\.){1,128})"\s*:\s*)("(?:[^"\\]|\\.)*"|"(?:[^"\\]|\\.)*$|[^,}\]\s]+)',
);

/// `key=value` (form-encoded or query-like text).
final _formPair = RegExp(r'(^|[?&;\s])([\w.\[\]-]{1,128})=([^&;\s]*)');

/// `<key>value</key>` (XML), or `<key>value` running to the end of the scanned
/// text.
final _xmlElement = RegExp(r'<([A-Za-z_][\w.-]{0,127})(\s[^>]*)?>([^<]*)(?:</\1>|$)');

/// `"key":` followed by an object or array value.
final _keyBeforeContainer = RegExp(r'"((?:[^"\\]|\\.){1,128})"\s*:\s*(?=[{\[])');

/// Index just past the object or array starting at `start`; the text's end
/// when it is cut.
int _endOfContainer(String text, int start) {
  var depth = 0;
  var inString = false;
  for (var index = start; index < text.length; index += 1) {
    final char = text[index];
    if (inString) {
      if (char == r'\') {
        index += 1;
      } else if (char == '"') {
        inString = false;
      }
    } else if (char == '"') {
      inString = true;
    } else if (char == '{' || char == '[') {
      depth += 1;
    } else if (char == '}' || char == ']') {
      depth -= 1;
      if (depth == 0) return index + 1;
    }
  }
  return text.length;
}

/// Replaces the whole object or array value of every sensitive key, so text
/// that cannot be parsed (a body too long, or cut short) loses the same values
/// as parsed JSON does: `"card": {"number": "4111..."}` keeps nothing.
String _redactContainers(String text) {
  final result = StringBuffer();
  var copied = 0;
  for (final match in _keyBeforeContainer.allMatches(text)) {
    final key = match.group(1);
    if (key == null || !isSensitiveKey(key)) continue;
    final valueStart = match.end;
    final valueEnd = _endOfContainer(text, valueStart);
    if (valueStart > copied) result.write(text.substring(copied, valueStart));
    result.write('"$_redacted"');
    copied = valueEnd;
  }
  if (copied < text.length) result.write(text.substring(copied));
  return result.toString();
}

String _redactText(String text) {
  var result = _redactContainers(text);
  result = result.replaceAllMapped(_quotedPair, (match) {
    final key = match.group(2);
    if (key != null && isSensitiveKey(key)) {
      return '${match.group(1)}"$_redacted"';
    }
    return match.group(0)!;
  });
  result = result.replaceAllMapped(_formPair, (match) {
    final key = match.group(2);
    if (key != null && isSensitiveKey(key)) {
      return '${match.group(1)}$key=$_redacted';
    }
    return match.group(0)!;
  });
  // A value cut by the scan limit has no closing quote or tag: the patterns
  // above then redact it through to the end of the scanned text.
  return result.replaceAllMapped(_xmlElement, (match) {
    final tag = match.group(1);
    if (tag != null && isSensitiveKey(tag)) {
      return '<$tag${match.group(2) ?? ''}>$_redacted</$tag>';
    }
    return match.group(0)!;
  });
}

/// Largest body parsed as JSON; longer bodies get the text-level redaction
/// only.
const _maxParsedBody = 64 * 1024;

/// Response body as sent to the server: JSON is re-serialized with sensitive
/// keys redacted at every level; other text has its JSON-like, form-encoded
/// and XML key/value pairs redacted with the same key test. The result is cut
/// to `maxLength`. Null for an empty body.
String? sanitizeResponseBody(String text, int maxLength) {
  // A body too long to parse is only ever scanned through a bounded window,
  // so a large success response costs no more than a small one.
  final parseable = text.length <= _maxParsedBody;
  final trimmed = (parseable ? text : text.substring(0, maxLength * 2 + 1024)).trim();
  if (trimmed.isEmpty) return null;
  if (parseable && (trimmed.startsWith('{') || trimmed.startsWith('['))) {
    try {
      final encoded = convert.jsonEncode(redactDeep(convert.jsonDecode(trimmed)));
      return truncated(encoded, maxLength);
    } on Exception {
      // Not JSON after all: fall through to the text redaction.
    }
  }
  // Only the kept prefix (with room for a value cut at the edge) is scanned.
  final kept =
      trimmed.length <= maxLength * 2 ? trimmed : trimmed.substring(0, maxLength * 2);
  return truncated(_redactText(kept), maxLength);
}

final _urlPrefix = RegExp(r'^([a-z][a-z0-9+.-]*://)([^/?#]*@)?', caseSensitive: false);

/// Full URL as sent to the server: user info and fragment dropped, and the
/// value of every query parameter whose key looks like a credential (`token`,
/// `pin`, `otp`, `password`...) redacted with the same key test as bodies.
/// The path is kept as called. Cut to `maxLength`.
String redactUrl(String url, int maxLength) {
  final withoutFragment = url.split('#')[0];
  // The prefix only captures user info that ends with `@`, so an authority
  // without user info is left alone.
  final withoutUser = withoutFragment.replaceFirstMapped(
    _urlPrefix,
    (match) => match.group(1) ?? '',
  );
  final queryStart = withoutUser.indexOf('?');
  if (queryStart == -1) return truncated(withoutUser, maxLength);
  // Pairs are split on `&` only, as servers read them. A `;` may still start
  // a key inside a pair: from the first sensitive key on, the rest of the pair
  // is redacted, so `token=abc;def` keeps neither `abc` nor `def`.
  final query = withoutUser
      .substring(queryStart + 1)
      .split('&')
      .map((pair) {
        final keys = RegExp(r'(^|;)([^=;]*)=').allMatches(pair);
        for (final match in keys) {
          final key = match.group(2) ?? '';
          if (isSensitiveKey(_decodeQueryKey(key))) {
            return '${pair.substring(0, match.end)}$_redacted';
          }
        }
        return pair;
      })
      .join('&');
  return truncated('${withoutUser.substring(0, queryStart)}?$query', maxLength);
}

String _decodeQueryKey(String key) {
  try {
    return Uri.decodeComponent(key.replaceAll('+', ' '));
  } on Exception {
    return key;
  }
}
