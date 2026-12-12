import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/core/redact.dart';

void main() {
  group('isSensitiveKey', () {
    test('flags credentials, payment data and personal identifiers', () {
      for (final key in [
        'password',
        'userPassword',
        'PASSWORD',
        'pwd',
        'secret',
        'clientSecret',
        'token',
        'accessToken',
        'api_key',
        'apiKey',
        'authorization',
        'Bearer',
        'creditCard',
        'card_number',
        'cvv',
        'cvc',
        'ssn',
        'otp',
        'oneTimeCode',
        'pin',
        'pinCode',
        'credentials',
        'one-time-code',
      ]) {
        expect(isSensitiveKey(key), isTrue, reason: key);
      }
    });

    test('does not flag ordinary keys', () {
      for (final key in ['name', 'email', 'userId', 'shipping', 'mapping', 'ticker']) {
        expect(isSensitiveKey(key), isFalse, reason: key);
      }
    });
  });

  test('redactSensitive replaces top-level values', () {
    final redacted = redactSensitive({
      'username': 'ada',
      'password': 'hunter2',
      'cardNumber': '4111111111111111',
    });
    expect(redacted['username'], 'ada');
    expect(redacted['password'], '[redacted]');
    expect(redacted['cardNumber'], '[redacted]');
  });

  test('redactDeep walks nested maps and lists', () {
    final redacted =
        redactDeep({
              'user': {
                'name': 'ada',
                'token': 'secret',
                'history': [
                  {'otp': '123456', 'page': 1},
                ],
              },
            })
            as Map<String, Object?>;
    final user = redacted['user']! as Map<String, Object?>;
    expect(user['name'], 'ada');
    expect(user['token'], '[redacted]');
    final history = user['history']! as List;
    expect((history.first as Map)['otp'], '[redacted]');
    expect((history.first as Map)['page'], 1);
  });

  group('sanitizeResponseBody', () {
    test('redacts JSON bodies at every level', () {
      final body = sanitizeResponseBody('{"user":{"name":"ada","token":"t"}}', 4096);
      expect(body, '{"user":{"name":"ada","token":"[redacted]"}}');
    });

    test('redacts form-encoded and query-like text', () {
      final body = sanitizeResponseBody('error=invalid&token=abc123', 4096);
      expect(body, contains('error=invalid'));
      expect(body, contains('token=[redacted]'));
      expect(body, isNot(contains('abc123')));
    });

    test('redacts XML elements', () {
      final body = sanitizeResponseBody('<response><password>secret</password></response>', 4096);
      expect(body, contains('<password>[redacted]</password>'));
      expect(body, isNot(contains('secret')));
    });

    test('redacts a whole container value of a sensitive key', () {
      final body = sanitizeResponseBody('{"card":{"number":"4111","exp":"2027"}}', 4096);
      expect(body, isNot(contains('4111')));
      expect(body, contains('"card":"[redacted]"'));
    });

    test('cuts to maxLength', () {
      final body = sanitizeResponseBody('{"a":"${'x' * 200}"}', 20);
      expect(body!.length, 20);
    });

    test('returns null for an empty body', () {
      expect(sanitizeResponseBody('   ', 4096), isNull);
    });
  });

  group('redactUrl', () {
    test('keeps the URL as called but drops user info, fragment and credentials', () {
      expect(
        redactUrl(
          'https://me:secret@api.example.com/kya/agents/231770000001'
          '?msisdn=231770000001&OTP=1234&access%5Ftoken=t&flag#frag',
          2048,
        ),
        'https://api.example.com/kya/agents/231770000001'
        '?msisdn=231770000001&OTP=[redacted]&access%5Ftoken=[redacted]&flag',
      );
    });

    test('drops user info and fragments', () {
      final url = redactUrl('https://user:pass@api.example.com/v1/things?x=1#frag', 2048);
      expect(url, 'https://api.example.com/v1/things?x=1');
    });

    test('redacts credential-like query values', () {
      final url = redactUrl('https://api.example.com/login?token=abc&next=/home', 2048);
      expect(url, 'https://api.example.com/login?token=[redacted]&next=/home');
    });

    test('redacts through the end of a pair after a semicolon', () {
      final url = redactUrl('https://api.example.com/x?pin=abc;def', 2048);
      expect(url, isNot(contains('abc')));
      expect(url, isNot(contains('def')));
    });

    test('cuts to maxLength', () {
      final url = redactUrl('https://api.example.com/${'p' * 5000}', 100);
      expect(url.length, 100);
    });
  });
}
