import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/core/ids.dart';

void main() {
  test('uuid is a valid RFC 4122 v4 string', () {
    final value = uuid();
    expect(value.length, 36);
    expect(value[14], '4');
    expect('89ab'.contains(value[19]), isTrue);
    expect(
      RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
          .hasMatch(value),
      isTrue,
    );
  });

  test('two uuids never collide', () {
    final values = {for (var index = 0; index < 1000; index += 1) uuid()};
    expect(values.length, 1000);
  });

  test('traceId is 32 hex characters', () {
    final id = traceId();
    expect(id.length, 32);
    expect(RegExp(r'^[0-9a-f]{32}$').hasMatch(id), isTrue);
  });

  test('traceparent has the W3C shape', () {
    final id = traceId();
    final header = traceparent(id);
    expect(
      RegExp(r'^00-[0-9a-f]{32}-[0-9a-f]{16}-01$').hasMatch(header),
      isTrue,
    );
    expect(header.contains(id), isTrue);
  });

  test('hashToUnitInterval is deterministic and bounded', () {
    final first = hashToUnitInterval('install-1');
    expect(first, hashToUnitInterval('install-1'));
    expect(first, isNonNegative);
    expect(first, lessThan(1));
    expect(hashToUnitInterval('install-1'), isNot(hashToUnitInterval('install-2')));
    // Same arithmetic as the TypeScript SDK for ASCII ids.
    expect(hashToUnitInterval('a'), closeTo(0.8908105595037341, 1e-12));
    expect(hashToUnitInterval('install-1'), closeTo(0.40061042876914144, 1e-12));
  });

  test('isSampledIn keeps everything at rate 1 and nothing at 0', () {
    expect(isSampledIn('anything', 1), isTrue);
    expect(isSampledIn('anything', 0), isFalse);
    // Deterministic per installation.
    expect(isSampledIn('install-1', 0.5), isSampledIn('install-1', 0.5));
  });
}
