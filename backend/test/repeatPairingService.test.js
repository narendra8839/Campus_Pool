const test = require('node:test');
const assert = require('node:assert/strict');
const {
  bookingPairGroupKey,
  getRepeatPairCutoff,
  prioritizeNewPairsWithinGroups,
} = require('../src/services/repeatPairingService');

test('uses a 30-day repeat-pair lookback', () => {
  const now = new Date('2025-03-31T12:00:00.000Z');

  assert.equal(
    getRepeatPairCutoff(now).toISOString(),
    '2025-03-01T12:00:00.000Z',
  );
});

test('prefers new pairs only within comparable pending request groups', () => {
  const requests = [
    { id: 'repeat-a', passengerId: 'paired-a', rideId: 'ride-a', fareAmount: 100, seatsRequested: 1, status: 'PENDING' },
    { id: 'accepted-a', passengerId: 'paired-b', rideId: 'ride-a', fareAmount: 100, seatsRequested: 1, status: 'ACCEPTED' },
    { id: 'new-a', passengerId: 'new-a', rideId: 'ride-a', fareAmount: 105, seatsRequested: 1, status: 'PENDING' },
    { id: 'new-b', passengerId: 'new-b', rideId: 'ride-b', fareAmount: 100, seatsRequested: 1, status: 'PENDING' },
    { id: 'repeat-b', passengerId: 'paired-b', rideId: 'ride-b', fareAmount: 100, seatsRequested: 1, status: 'PENDING' },
  ];

  const prioritized = prioritizeNewPairsWithinGroups(
    requests,
    new Set(['paired-a', 'paired-b']),
    (booking) => booking.passengerId,
    bookingPairGroupKey,
    (booking) => booking.status === 'PENDING',
  );

  assert.deepEqual(
    prioritized.map(({ id }) => id),
    ['new-a', 'accepted-a', 'repeat-a', 'new-b', 'repeat-b'],
  );
  assert.equal(prioritized.length, requests.length);
});
