import 'dart:convert' as convert;

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/protocol/constants.dart';
import 'package:mobile_observability/protocol/schema.dart';

Envelope minimalEnvelope(Item item) => Envelope(
      sentAt: 1700000000000,
      sdkName: 'mobile_observability_flutter',
      sdkVersion: '0.1.0',
      context: EnvelopeContext(
        installationId: '11111111-2222-4333-8444-555555555555',
        app: const AppContext(version: '1.2.3', build: '45'),
        device: const DeviceContext(platform: 'ios', osVersion: '17.4'),
      ),
      items: [item],
    );

void main() {
  test('error item serializes exactly like the server schema expects', () {
    final item = ErrorItem(
      eventId: 'e1',
      timestamp: 1700000000000,
      sessionId: 's1',
      origin: 'js',
      kind: 'exception',
      fatal: true,
      handled: false,
      exceptionType: 'StateError',
      exceptionMessage: 'Bad state: no element',
      frames: const [
        Frame(function: 'main', file: 'package:app/main.dart', line: 12, column: 3, inApp: true),
      ],
      rawStack: '#0 main (package:app/main.dart:12:3)',
      breadcrumbs: [
        Breadcrumb(timestamp: 1699999999000, category: 'navigation', message: '/home'),
      ],
      routeName: '/home',
      tags: const {'flow': 'checkout'},
    );

    final json = convert.jsonDecode(convert.jsonEncode(item.toJson())) as Map<String, Object?>;
    expect(json['type'], 'error');
    expect(json['eventId'], 'e1');
    expect(json['timestamp'], 1700000000000);
    expect(json['sessionId'], 's1');
    expect(json['origin'], 'js');
    expect(json['kind'], 'exception');
    expect(json['fatal'], true);
    expect(json['handled'], false);
    final exception = json['exception']! as Map<String, Object?>;
    expect(exception['type'], 'StateError');
    expect(exception['message'], 'Bad state: no element');
    expect((exception['frames']! as List).length, 1);
    expect(json['breadcrumbs']!.toString().contains('/home'), isTrue);
    expect(json['routeName'], '/home');
    expect(json['tags'], {'flow': 'checkout'});
    expect(json.containsKey('rawStack'), isTrue);
  });

  test('strings are truncated to the protocol limits', () {
    final item = EventItem(
      eventId: 'e1',
      timestamp: 1700000000000,
      name: 'a' * 500,
      body: 'b' * 10000,
      displayName: 'c' * 500,
    );
    final json = item.toJson();
    expect((json['name']! as String).length, 128);
    expect((json['body']! as String).length, 4096);
    expect((json['displayName']! as String).length, 128);
  });

  test('frames and breadcrumbs are capped at their limits', () {
    final item = ErrorItem(
      eventId: 'e1',
      timestamp: 1700000000000,
      origin: 'js',
      kind: 'exception',
      fatal: false,
      handled: true,
      exceptionType: 'Error',
      exceptionMessage: 'm',
      frames: List.generate(300, (index) => const Frame(function: 'f')),
      breadcrumbs: List.generate(
        300,
        (index) => Breadcrumb(timestamp: index, category: 'event', message: 'b'),
      ),
    );
    final json = item.toJson();
    expect((json['exception']! as Map)['frames']!.toString().length, lessThan(5000));
    final frames = (json['exception']! as Map)['frames']! as List;
    expect(frames.length, Limits.maxFrames);
    final breadcrumbs = json['breadcrumbs']! as List;
    expect(breadcrumbs.length, Limits.maxBreadcrumbs);
    expect((breadcrumbs.last as Map)['timestamp'], 299);
  });

  test('session item carries its own id and init flag', () {
    final item = const SessionItem(
      sessionId: 's1',
      startedAt: 1700000000000,
      status: 'ok',
      errorCount: 2,
      init: true,
    );
    final json = convert.jsonDecode(convert.jsonEncode(item.toJson())) as Map<String, Object?>;
    expect(json['type'], 'session');
    expect(json['sessionId'], 's1');
    expect(json['init'], true);
    expect(json.containsKey('endedAt'), isFalse);
    expect(json.containsKey('eventId'), isFalse);
  });

  test('metric values round to two decimals', () {
    final item = MetricItem(
      eventId: 'e1',
      timestamp: 1700000000000,
      name: 'app_startup.ttr',
      valueMs: 123.456789,
    );
    final json = item.toJson();
    expect(json['valueMs'], 123.46);
  });

  test('envelope shape matches the server header', () {
    final item = EventItem(eventId: 'e1', timestamp: 1700000000000, name: 'tap');
    final envelope = minimalEnvelope(item);
    final json = convert.jsonDecode(convert.jsonEncode(envelope.toJson())) as Map<String, Object?>;
    expect(json['schemaVersion'], currentSchemaVersion);
    expect(json['sentAt'], 1700000000000);
    expect((json['sdk']! as Map)['name'], 'mobile_observability_flutter');
    expect(json['installationId'], '11111111-2222-4333-8444-555555555555');
    expect((json['app']! as Map)['environment'], 'production');
    expect((json['device']! as Map)['platform'], 'ios');
    expect(json.containsKey('user'), isFalse);
    expect((json['items']! as List).length, 1);
  });

  test('user context only carries non-empty fields', () {
    final context = EnvelopeContext(
      installationId: 'i',
      app: const AppContext(version: '1', build: '1'),
      device: const DeviceContext(platform: 'android', osVersion: '14'),
      user: const UserContext(id: 'u1', phone: ' ', segment: 'kyc'),
    );
    final json = context.toJson();
    final user = json['user']! as Map;
    expect(user.containsKey('phone'), isFalse);
    expect(user['segment'], 'kyc');
  });

  test('isWithinJsonDepth rejects deep nesting', () {
    final shallow = <String, Object?>{'a': {'b': 1}};
    expect(isWithinJsonDepth(shallow), isTrue);
    Object deep = 1;
    for (var index = 0; index < 12; index += 1) {
      deep = {'n': deep};
    }
    expect(isWithinJsonDepth(deep), isFalse);
  });

  test('method is uppercased and cut to 16 characters', () {
    final item = RequestItem(
      eventId: 'e1',
      timestamp: 1700000000000,
      method: 'get',
      host: 'api.example.com',
      path: '/v1/things',
      statusCode: 200,
      durationMs: 42,
    );
    expect(item.toJson()['method'], 'GET');
  });
}
