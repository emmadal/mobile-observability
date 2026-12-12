/// One stack frame of a Dart `StackTrace`, shaped for the protocol.
class ParsedFrame {
  const ParsedFrame({
    this.function,
    this.file,
    this.line,
    this.column,
    this.inApp = false,
  });

  final String? function;
  final String? file;
  final int? line;
  final int? column;
  final bool inApp;

  Map<String, Object?> toJson() => {
        if (function != null) 'function': function,
        if (file != null) 'file': file,
        if (line != null) 'line': line,
        if (column != null) 'column': column,
        'inApp': inApp,
      };
}

/// Frames of a Dart stack trace, oldest last.
///
/// Dart traces look like `#1      Handler (package:app/main.dart:12:3)` or
/// the zone-compact `(package:app/main.dart:12:3)`. Sources under `dart:` or
/// the Flutter framework are external; everything else is in-app.
List<ParsedFrame> parseStack(String? stack) {
  if (stack == null || stack.isEmpty) return const [];
  final frames = <ParsedFrame>[];
  final lines = stack.split('\n').where((line) => line.trim().isNotEmpty).take(100);
  for (final line in lines) {
    final frame = _parseLine(line.trim());
    if (frame != null) frames.add(frame);
  }
  return frames;
}

/// `#1      Handler (package:app/main.dart:12:3)` — the standard Dart format.
final _numberedFrame = RegExp(r'^#\d+\s+(.+?)\s+\((.+?):(\d+)(?::(\d+))?\)$');

/// `(package:app/main.dart:12:3)` — what zones append inside error messages.
final _locationFrame = RegExp(r'^\((.+?):(\d+)(?::(\d+))?\)$');

ParsedFrame? _parseLine(String line) {
  final numbered = _numberedFrame.firstMatch(line);
  if (numbered != null) {
    return _frame(
      numbered.group(1) ?? '<anonymous>',
      numbered.group(2) ?? '',
      numbered.group(3),
      numbered.group(4),
    );
  }
  final location = _locationFrame.firstMatch(line);
  if (location != null) {
    return _frame(
      '<anonymous>',
      location.group(1) ?? '',
      location.group(2),
      location.group(3),
    );
  }
  return null;
}

ParsedFrame _frame(String symbol, String location, String? line, String? column) {
  final isExternal =
      location.startsWith('dart:') ||
      location.startsWith('package:flutter/') ||
      location.startsWith('package:mobile_observability/');
  return ParsedFrame(
    function: symbol,
    file: location,
    line: int.tryParse(line ?? ''),
    column: int.tryParse(column ?? ''),
    inApp: !isExternal,
  );
}
