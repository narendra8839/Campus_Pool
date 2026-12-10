function withoutVerificationOtp(booking) {
  const { verificationOtp, ...safeBooking } = booking;
  return safeBooking;
}

function withoutPrivateContactForUnacceptedBooking(booking) {
  const safeBooking = withoutVerificationOtp(booking);
  if (['ACCEPTED', 'COMPLETED'].includes(booking.status)) {
    return safeBooking;
  }

  if (safeBooking.passenger) {
    const { phone, emergencyPhone, ...passenger } = safeBooking.passenger;
    safeBooking.passenger = passenger;
  }

  if (safeBooking.ride?.driver) {
    const { phone, ...driver } = safeBooking.ride.driver;
    safeBooking.ride = { ...safeBooking.ride, driver };
  }

  return safeBooking;
}

module.exports = {
  withoutPrivateContactForUnacceptedBooking,
  withoutVerificationOtp,
};
