import 'package:mobile_observability/platform/native_bridge.dart';
import 'package:mobile_observability/core/client.dart';

ObservabilityClient? _client;

/// The process-wide client; created on first use with the MethodChannel
/// bridge and `debugPrint` warnings.
ObservabilityClient getClient() {
  final existing = _client;
  if (existing != null) return existing;
  final created = ObservabilityClient(
    bridge: MethodChannelBridge(),
    onWarn: _warn,
  );
  _client = created;
  return created;
}

/// Replaces the singleton; internal, for tests.
void setClientForTest(ObservabilityClient client) => _client = client;

void _warn(String message) => debugPrintShim(message);

/// Overridable in tests; wired to `debugPrint` by the public library.
void Function(String message) debugPrintShim = _defaultWarn;

void _defaultWarn(String message) {
  // ignore: avoid_print
  print(message);
}
