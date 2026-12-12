import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_observability/core/singleton_interface.dart';
import 'package:mobile_observability/mobile_observability.dart';
import 'package:mobile_observability_example/main.dart' as example;

void main() {
  testWidgets('the example configures the SDK and renders the actions',
      (tester) async {
    // example.main() configures and sets up the SDK before the first frame.
    example.main();
    await tester.pumpWidget(const example.ExampleApp());
    await tester.pumpAndSettle();

    expect(find.text('Report a handled error'), findsOneWidget);
    expect(find.text('Log an event'), findsOneWidget);
    expect(find.text('Native crash (SIGSEGV)'), findsOneWidget);

    // The configured client dispatches even without the native plugin.
    expect(Observe.getSessionId(), isNotNull);

    // Stop the client so its periodic timers do not outlive the test.
    addTearDown(getClient().close);
  });
}
