const test = require('node:test');
const assert = require('node:assert/strict');
const { findActiveRide } = require('../src/services/rideOfferService');

function createTransaction(rides) {
  let query;
  return {
    get query() {
      return query;
    },
    ride: {
      async findFirst(args) {
        query = args;
        return (
          rides.find(
            (ride) =>
              ride.driverId === args.where.driverId &&
              args.where.status.in.includes(ride.status),
          ) ?? null
        );
      },
    },
  };
}

test('finds a scheduled ride regardless of how far away its departure is', async () => {
  const tx = createTransaction([
    {
      id: 'future-ride',
      driverId: 'driver-1',
      status: 'SCHEDULED',
      departureTime: new Date('2027-01-10T09:00:00Z'),
    },
  ]);

  const ride = await findActiveRide(tx, 'driver-1');

  assert.equal(ride.id, 'future-ride');
  assert.deepEqual(tx.query.where.status.in, ['SCHEDULED', 'ONGOING']);
  assert.equal('departureTime' in tx.query.where, false);
});

test('does not treat completed or cancelled rides as active', async () => {
  const tx = createTransaction([
    { id: 'completed-ride', driverId: 'driver-1', status: 'COMPLETED' },
    { id: 'cancelled-ride', driverId: 'driver-1', status: 'CANCELLED' },
  ]);

  assert.equal(await findActiveRide(tx, 'driver-1'), null);
});

test('does not block a driver because another driver has an active ride', async () => {
  const tx = createTransaction([
    { id: 'other-ride', driverId: 'driver-2', status: 'ONGOING' },
  ]);

  assert.equal(await findActiveRide(tx, 'driver-1'), null);
});
