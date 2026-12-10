const ACTIVE_RIDE_STATUSES = ['SCHEDULED', 'ONGOING'];

function findActiveRide(tx, driverId) {
  return tx.ride.findFirst({
    where: {
      driverId,
      status: { in: ACTIVE_RIDE_STATUSES },
    },
    select: { id: true, status: true },
  });
}

module.exports = { findActiveRide };
