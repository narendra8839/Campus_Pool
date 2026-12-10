const test = require('node:test');
const assert = require('node:assert/strict');
const {
  canTransitionRideStatus,
  hasDepartureTimeArrived,
} = require('../src/utils/rideLifecycle');

test('allows only scheduled-to-start/cancel and ongoing-to-complete transitions', () => {
  assert.equal(canTransitionRideStatus('SCHEDULED', 'ONGOING'), true);
  assert.equal(canTransitionRideStatus('SCHEDULED', 'CANCELLED'), true);
  assert.equal(canTransitionRideStatus('ONGOING', 'COMPLETED'), true);
  assert.equal(canTransitionRideStatus('SCHEDULED', 'COMPLETED'), false);
  assert.equal(canTransitionRideStatus('CANCELLED', 'SCHEDULED'), false);
  assert.equal(canTransitionRideStatus('COMPLETED', 'ONGOING'), false);
  assert.equal(canTransitionRideStatus('UNKNOWN', 'CANCELLED'), false);
});

test('allows ride start only at or after the scheduled departure time', () => {
  const departureTime = new Date('2026-12-10T09:00:00.000Z');

  assert.equal(
    hasDepartureTimeArrived(
      departureTime,
      new Date('2026-12-10T08:59:59.999Z'),
    ),
    false,
  );
  assert.equal(hasDepartureTimeArrived(departureTime, departureTime), true);
  assert.equal(
    hasDepartureTimeArrived(
      departureTime,
      new Date('2026-12-10T09:00:00.001Z'),
    ),
    true,
  );
  assert.equal(hasDepartureTimeArrived('invalid-date', departureTime), false);
});
