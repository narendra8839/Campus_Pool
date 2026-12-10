const RIDE_TRANSITIONS = {
  SCHEDULED: new Set(['ONGOING', 'CANCELLED']),
  ONGOING: new Set(['COMPLETED']),
  COMPLETED: new Set(),
  CANCELLED: new Set(),
};

function canTransitionRideStatus(currentStatus, nextStatus) {
  return RIDE_TRANSITIONS[currentStatus]?.has(nextStatus) ?? false;
}

function hasDepartureTimeArrived(departureTime, now = new Date()) {
  const departureTimestamp = new Date(departureTime).getTime();
  const currentTimestamp = new Date(now).getTime();
  return (
    Number.isFinite(departureTimestamp) &&
    Number.isFinite(currentTimestamp) &&
    currentTimestamp >= departureTimestamp
  );
}

module.exports = { canTransitionRideStatus, hasDepartureTimeArrived };
