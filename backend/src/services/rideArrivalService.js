const ARRIVAL_RADIUS_METERS = 300;
const LIVE_LOCATION_MAX_AGE_MS = 2 * 60 * 1000;
const MAX_LOCATION_FUTURE_SKEW_MS = 30 * 1000;

function isValidCoordinatePair(latitude, longitude) {
  return (
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function distanceMeters(first, second) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(second.latitude - first.latitude);
  const longitudeDelta = toRadians(second.longitude - first.longitude);
  const firstLatitude = toRadians(first.latitude);
  const secondLatitude = toRadians(second.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(firstLatitude) *
      Math.cos(secondLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;

  return 6371000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function isLiveLocationFresh(location, now = new Date()) {
  if (!location) return false;
  const capturedAt = new Date(location.capturedAt).getTime();
  const currentTime = now.getTime();
  return (
    Number.isFinite(capturedAt) &&
    currentTime - capturedAt <= LIVE_LOCATION_MAX_AGE_MS &&
    capturedAt - currentTime <= MAX_LOCATION_FUTURE_SKEW_MS
  );
}

function canRequestArrivalConfirmation(booking, location, now = new Date()) {
  if (!booking || !location) return false;

  const destination = {
    latitude: booking.dropLat,
    longitude: booking.dropLng,
  };
  const currentLocation = {
    latitude: location.latitude,
    longitude: location.longitude,
  };
  if (
    !isValidCoordinatePair(destination.latitude, destination.longitude) ||
    (destination.latitude === 0 && destination.longitude === 0) ||
    !isValidCoordinatePair(
      currentLocation.latitude,
      currentLocation.longitude,
    ) ||
    !isLiveLocationFresh(location, now)
  ) {
    return false;
  }

  return (
    distanceMeters(destination, currentLocation) <= ARRIVAL_RADIUS_METERS
  );
}

module.exports = {
  ARRIVAL_RADIUS_METERS,
  LIVE_LOCATION_MAX_AGE_MS,
  canRequestArrivalConfirmation,
  distanceMeters,
  isLiveLocationFresh,
  isValidCoordinatePair,
};
