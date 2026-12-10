List<T> prioritizeNewPairsWithinGroups<T>({
  required List<T> items,
  required bool Function(T) wasRecentlyPaired,
  required String? Function(T) groupKeyFor,
}) {
  final positionsByGroup = <String, List<int>>{};
  for (var index = 0; index < items.length; index++) {
    final key = groupKeyFor(items[index]);
    if (key == null) continue;
    positionsByGroup.putIfAbsent(key, () => []).add(index);
  }

  final prioritized = List<T>.of(items);
  for (final positions in positionsByGroup.values) {
    final groupItems =
        positions.map((index) => (item: items[index], index: index)).toList()
          ..sort((a, b) {
            final aIsRecent = wasRecentlyPaired(a.item);
            final bIsRecent = wasRecentlyPaired(b.item);
            if (aIsRecent != bIsRecent) return aIsRecent ? 1 : -1;
            return a.index.compareTo(b.index);
          });

    for (var groupIndex = 0; groupIndex < positions.length; groupIndex++) {
      prioritized[positions[groupIndex]] = groupItems[groupIndex].item;
    }
  }

  return prioritized;
}
