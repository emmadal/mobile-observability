import 'package:mobile_observability/errors/stack_parser.dart';

/// The result of normalising anything that was thrown.
class NormalizedError {
  const NormalizedError({
    required this.type,
    required this.message,
    required this.frames,
    this.stack,
  });

  final String type;
  final String message;
  final List<ParsedFrame> frames;
  final String? stack;
}

/// Turns anything that was thrown into a type, message and frames.
NormalizedError normalizeError(Object thrown) {
  if (thrown is Error) {
    return NormalizedError(
      type: thrown.runtimeType.toString(),
      message: _messageOf(thrown),
      frames: parseStack(thrown.stackTrace?.toString()),
      stack: thrown.stackTrace?.toString(),
    );
  }
  return NormalizedError(
    type: 'NonErrorThrown',
    message: _messageOf(thrown),
    frames: const [],
  );
}

/// The human-readable reason, without the type prefix that `toString()`
/// adds: a `StateError` prints "Bad state: boom", the dashboard wants "boom".
String _messageOf(Object thrown) {
  final text = thrown.toString();
  final typePrefix = '${thrown.runtimeType}: ';
  if (text.startsWith(typePrefix)) {
    return text.substring(typePrefix.length);
  }
  if (thrown is StateError) {
    return thrown.message;
  }
  if (thrown is UnsupportedError) {
    final message = thrown.message ?? '';
    return message.isEmpty ? text : message;
  }
  if (thrown is UnimplementedError) {
    final message = thrown.message ?? '';
    if (message.isEmpty) return text;
    return message;
  }
  return text;
}
