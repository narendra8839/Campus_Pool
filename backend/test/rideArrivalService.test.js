const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ARRIVAL_RADIUS_METERS,
  canRequestArrivalConfirmation,
  distanceMeters,
  isLiveLocationFresh,
  isValidCoordinatePair,
} = require('../src/services/rideArrivalService');

const now = new Date('2026-12-04T12:00:00.000Z');

function makeBooking(overrides = {}) {
  return {
    dropLat: 18.5204,
    dropLng: 73.8567,
    ...overrides,
  };
}

function makeLocation(overrides = {}) {
  return {
    latitude: 18.5204,
    longitude: 73.8567,
    capturedAt: now,
    ...overrides,
  };
}

test('accepts a recent driver location within the passenger drop-off radius', () => {
  assert.equal(
    canRequestArrivalConfirmation(makeBooking(), makeLocation(), now),
    true,
  );
});

test('rejects a driver location outside the passenger drop-off radius', () => {
  const longitudeOffset =
    (ARRIVAL_RADIUS_METERS * 1.5) /
    (111320 * Math.cos((18.5204 * Math.PI) / 180));
  assert.equal(
    canRequestArrivalConfirmation(
      makeBooking(),
      makeLocation({ longitude: 73.8567 + longitudeOffset }),
      now,
    ),
    false,
  );
});

test('rejects stale or future driver location samples', () => {
  assert.equal(
    canRequestArrivalConfirmation(
      makeBooking(),
      makeLocation({ capturedAt: new Date(now.getTime() - 121000) }),
      now,
    ),
    false,
  );
  assert.equal(
    canRequestArrivalConfirmation(
      makeBooking(),
      makeLocation({ capturedAt: new Date(now.getTime() + 31000) }),
      now,
    ),
    false,
  );
  assert.equal(
    isLiveLocationFresh(
      makeLocation({ capturedAt: new Date(now.getTime() - 121000) }),
      now,
    ),
    false,
  );
});

test('rejects missing destination coordinates and invalid location values', () => {
  assert.equal(
    canRequestArrivalConfirmation(
      makeBooking({ dropLat: 0, dropLng: 0 }),
      makeLocation(),
      now,
    ),
    false,
  );
  assert.equal(
    canRequestArrivalConfirmation(
      makeBooking(),
      makeLocation({ latitude: Number.NaN }),
      now,
    ),
    false,
  );
  assert.equal(isValidCoordinatePair(91, 73), false);
});

test('calculates the distance between two geographic coordinates', () => {
  assert.ok(
    Math.abs(
      distanceMeters(
        { latitude: 0, longitude: 0 },
        { latitude: 0, longitude: 1 },
      ) - 111195,
    ) < 10,
  );
});
