const { createHash } = require('node:crypto');

function withoutVerificationOtp(booking) {
  const { verificationOtp, ...safeBooking } = booking;
  return safeBooking;
}

function aliasRideParticipant(participant, rideId, viewerId) {
  if (
    !participant ||
    !participant.id ||
    !rideId ||
    participant.id === viewerId ||
    typeof participant.name !== 'string'
  ) {
    return participant;
  }

  const suffix = createHash('sha256')
    .update(`${rideId}:${participant.id}`)
    .digest('hex')
    .slice(0, 6)
    .toUpperCase();

  return { ...participant, name: `Rider ${suffix}` };
}

function withoutPrivateContactForUnacceptedBooking(booking, viewerId) {
  const safeBooking = withoutVerificationOtp(booking);
  const isAccepted = ['ACCEPTED', 'COMPLETED'].includes(booking.status);

  if (
    !isAccepted &&
    safeBooking.passenger
  ) {
    const { phone, emergencyPhone, ...passenger } = safeBooking.passenger;
    safeBooking.passenger = passenger;
  }

  const rideId = safeBooking.rideId || safeBooking.ride?.id;
  if (safeBooking.passenger) {
    safeBooking.passenger = aliasRideParticipant(
      safeBooking.passenger,
      rideId,
      viewerId,
    );
  }

  if (safeBooking.ride?.driver) {
    let driver = safeBooking.ride.driver;
    if (!isAccepted) {
      const { phone, ...driverWithoutPhone } = driver;
      driver = driverWithoutPhone;
    }
    safeBooking.ride = {
      ...safeBooking.ride,
      driver: aliasRideParticipant(driver, rideId, viewerId),
    };
  }

  return safeBooking;
}

function withRideParticipantAliases(ride, viewerId) {
  return {
    ...ride,
    driver: aliasRideParticipant(ride.driver, ride.id, viewerId),
    ...(Array.isArray(ride.bookings)
      ? {
          bookings: ride.bookings.map((booking) =>
            withoutPrivateContactForUnacceptedBooking(booking, viewerId),
          ),
        }
      : {}),
  };
}

module.exports = {
  aliasRideParticipant,
  withoutPrivateContactForUnacceptedBooking,
  withoutVerificationOtp,
  withRideParticipantAliases,
};
