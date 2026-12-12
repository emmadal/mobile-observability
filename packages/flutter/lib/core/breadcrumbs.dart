import 'package:mobile_observability/protocol/constants.dart';
import 'package:mobile_observability/protocol/schema.dart';

/// Fixed-size ring of the most recent breadcrumbs, attached to errors.
class BreadcrumbBuffer {
  BreadcrumbBuffer({this.capacity = Limits.maxBreadcrumbs});

  final int capacity;
  final List<Breadcrumb> _items = [];

  void add(Breadcrumb breadcrumb) {
    _items.add(breadcrumb);
    if (_items.length > capacity) {
      _items.removeRange(0, _items.length - capacity);
    }
  }

  List<Breadcrumb> snapshot([int? limit]) {
    final effective = limit ?? capacity;
    final start = _items.length - effective;
    if (start <= 0) return List.of(_items);
    return _items.sublist(start);
  }

  void clear() => _items.clear();
}
