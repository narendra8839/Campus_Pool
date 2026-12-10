const test = require('node:test');
const assert = require('node:assert/strict');
const {
  withoutPrivateContactForUnacceptedBooking,
  withoutVerificationOtp,
} = require('../src/utils/bookingPrivacy');

test('does not expose legacy OTP values in shared booking data', () => {
  const booking = {
    id: 'booking-1',
    status: 'ACCEPTED',
    verificationOtp: '4821',
  };

  const safeBooking = withoutVerificationOtp(booking);

  assert.deepEqual(safeBooking, {
    id: 'booking-1',
    status: 'ACCEPTED',
  });
  assert.equal(Object.hasOwn(safeBooking, 'verificationOtp'), false);
  assert.equal(booking.verificationOtp, '4821');
});

test('hides both users phone numbers until the driver accepts the booking', () => {
  const booking = {
    id: 'booking-1',
    status: 'PENDING',
    passenger: {
      id: 'passenger-1',
      phone: '1111111111',
      emergencyPhone: '3333333333',
    },
    ride: {
      id: 'ride-1',
      driver: { id: 'driver-1', phone: '2222222222' },
    },
  };

  const safeBooking = withoutPrivateContactForUnacceptedBooking(booking);

  assert.deepEqual(safeBooking.passenger, { id: 'passenger-1' });
  assert.deepEqual(safeBooking.ride.driver, { id: 'driver-1' });
  assert.equal(booking.passenger.phone, '1111111111');
  assert.equal(booking.passenger.emergencyPhone, '3333333333');
  assert.equal(booking.ride.driver.phone, '2222222222');
});

test('shares both users phone numbers after the booking is accepted', () => {
  const booking = {
    id: 'booking-1',
    status: 'ACCEPTED',
    passenger: { id: 'passenger-1', phone: '1111111111' },
    ride: {
      id: 'ride-1',
      driver: { id: 'driver-1', phone: '2222222222' },
    },
  };

  const safeBooking = withoutPrivateContactForUnacceptedBooking(booking);

  assert.equal(safeBooking.passenger.phone, '1111111111');
  assert.equal(safeBooking.ride.driver.phone, '2222222222');
});
