import 'package:flutter_test/flutter_test.dart';
import 'package:campus_pool/utils/repeat_pairing_preference.dart';

class _Candidate {
  const _Candidate(this.id, this.group, this.recentlyPaired);

  final String id;
  final String group;
  final bool recentlyPaired;
}

void main() {
  test('prioritizes new pairs only within comparable groups', () {
    const candidates = [
      _Candidate('repeat-a', 'a', true),
      _Candidate('other-group', 'b', false),
      _Candidate('new-a', 'a', false),
      _Candidate('repeat-b', 'c', true),
      _Candidate('new-b', 'c', false),
    ];

    final prioritized = prioritizeNewPairsWithinGroups(
      items: candidates,
      wasRecentlyPaired: (candidate) => candidate.recentlyPaired,
      groupKeyFor: (candidate) => candidate.group,
    );

    expect(prioritized.map((candidate) => candidate.id).toList(), [
      'new-a',
      'other-group',
      'repeat-a',
      'new-b',
      'repeat-b',
    ]);
    expect(prioritized.length, candidates.length);
  });
}
