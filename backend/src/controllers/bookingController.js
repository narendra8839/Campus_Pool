const prisma = require('../config/prisma');
const {
  getRideRouteCoordinates,
  validateBookingRoutePoints,
} = require('../services/bookingRoutePointService');
const { priceRide } = require('../services/ridePricingService');
const {
  BookingConflictError,
  cancelBooking: cancelBookingTransaction,
  respondToBooking: transitionBooking,
} = require('../services/bookingApprovalService');
const {
  withoutPrivateContactForUnacceptedBooking,
} = require('../utils/bookingPrivacy');
const {
  bookingPairGroupKey,
  getRepeatPairCutoff,
  prioritizeNewPairsWithinGroups,
} = require('../services/repeatPairingService');
const { canRequestArrivalConfirmation } = require('../services/rideArrivalService');
const RIDE_GENDER_PREFERENCES = new Set(['any', 'male', 'female', 'other']);

async function getRecentlyPairedPassengerIds(driverId) {
  const completedPairings = await prisma.booking.findMany({
    where: {
      status: { in: ['ACCEPTED', 'COMPLETED'] },
      ride: {
        is: {
          driverId,
          status: 'COMPLETED',
          departureTime: { gte: getRepeatPairCutoff() },
        },
      },
    },
    select: { passengerId: true },
  });

  return new Set(completedPairings.map(({ passengerId }) => passengerId));
}

// @desc    Request a lift / book a seat
// @route   POST /api/bookings
// @access  Private
const createBooking = async (req, res, next) => {
  try {
    const {
      rideId,
      pickupName,
      pickupLat,
      pickupLng,
      dropName,
      dropLat,
      dropLng,
      seatsRequested = 1,
      passengerNote,
    } = req.body;

    if (!rideId || !pickupName || !dropName) {
      return res.status(400).json({
        success: false,
        message: 'Please provide rideId, pickupName, and dropName',
      });
    }

    const ride = await prisma.ride.findUnique({
      where: { id: rideId },
    });

    if (!ride) {
      return res.status(404).json({
        success: false,
        message: 'Ride not found',
      });
    }

    if (ride.status !== 'SCHEDULED') {
      return res.status(400).json({
        success: false,
        message: `Cannot book a ride that is ${ride.status.toLowerCase()}`,
      });
    }

    // Driver cannot book their own ride
    if (ride.driverId === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'You cannot request a lift on your own ride',
      });
    }

    const passengerGenderPreference = String(
      ride.passengerGenderPreference || 'any',
    ).toLowerCase();
    if (
      !RIDE_GENDER_PREFERENCES.has(passengerGenderPreference) ||
      (passengerGenderPreference !== 'any' &&
        req.user.gender?.toLowerCase() !== passengerGenderPreference)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Your gender does not match this ride’s passenger preference.',
      });
    }

    const requestedSeats = parseInt(seatsRequested, 10);
    if (!Number.isInteger(requestedSeats) || requestedSeats < 1) {
      return res.status(400).json({
        success: false,
        message: 'Please request at least 1 seat',
      });
    }

    // Check available seats
    if (ride.availableSeats < requestedSeats) {
      return res.status(400).json({
        success: false,
        message: `Only ${ride.availableSeats} seat(s) available`,
      });
    }

    const parseCoordinate = (value) =>
      typeof value === 'number' || (typeof value === 'string' && value.trim())
        ? Number(value)
        : Number.NaN;
    const parsedPickup = {
      latitude: parseCoordinate(pickupLat),
      longitude: parseCoordinate(pickupLng),
    };
    const parsedDropoff = {
      latitude: parseCoordinate(dropLat),
      longitude: parseCoordinate(dropLng),
    };
    const routeCoordinates = await getRideRouteCoordinates(ride);
    const routePointError = validateBookingRoutePoints({
      routeCoordinates,
      pickup: parsedPickup,
      dropoff: parsedDropoff,
    });
    if (routePointError) {
      return res.status(400).json({
        success: false,
        message: routePointError,
      });
    }

    const { contribution: farePerSeat } = await priceRide({
      origin: parsedPickup,
      destination: parsedDropoff,
    });
    const fare = farePerSeat * requestedSeats;

    const booking = await prisma.$transaction(async (tx) => {
      // Serialize requests by passenger and ride to prevent duplicate active
      // bookings when two submissions arrive at the same time.
      const lockKey = `booking:${rideId}:${req.user.id}`;
      await tx.$queryRaw`
        WITH advisory_lock AS MATERIALIZED (
          SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))
        )
        SELECT 1 FROM advisory_lock
      `;

      const existingBooking = await tx.booking.findFirst({
        where: {
          rideId,
          passengerId: req.user.id,
          status: { in: ['PENDING', 'ACCEPTED'] },
        },
        select: { id: true },
      });

      if (existingBooking) return null;

      return tx.booking.create({
        data: {
          rideId,
          passengerId: req.user.id,
          pickupName,
          pickupLat: parsedPickup.latitude,
          pickupLng: parsedPickup.longitude,
          dropName,
          dropLat: parsedDropoff.latitude,
          dropLng: parsedDropoff.longitude,
          seatsRequested: requestedSeats,
          passengerNote: passengerNote || '',
          fareAmount: fare,
        },
        include: {
          passenger: {
            select: {
              id: true,
              name: true,
              phone: true,
              avatar: true,
              rollNumber: true,
              college: true,
              ratingAvg: true,
            },
          },
          ride: true,
        },
      });
    });

    if (!booking) {
      return res.status(400).json({
        success: false,
        message: 'You already have an active request or booking for this ride',
      });
    }

    res.status(201).json({
      success: true,
      message: 'Lift request sent successfully to the driver',
      data: withoutPrivateContactForUnacceptedBooking(booking, req.user.id),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Driver responds to a booking request (ACCEPT or REJECT)
// @route   PATCH /api/bookings/:id/respond
// @access  Private
const respondToBooking = async (req, res, next) => {
  try {
    const { status, driverResponseNote } = req.body;

    if (!['ACCEPTED', 'REJECTED'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status must be either ACCEPTED or REJECTED',
      });
    }

    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: { ride: true },
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking request not found',
      });
    }

    // Verify current user is the driver of the ride
    if (booking.ride.driverId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to respond to this booking request',
      });
    }

    if (booking.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: `This booking has already been ${booking.status.toLowerCase()}`,
      });
    }

    const updatedBooking = await prisma.$transaction(async (tx) =>
      transitionBooking(tx, booking, status, driverResponseNote),
    );

    res.json({
      success: true,
      message: `Booking request ${status.toLowerCase()} successfully`,
      data: withoutPrivateContactForUnacceptedBooking(updatedBooking, req.user.id),
    });
  } catch (error) {
    if (error instanceof BookingConflictError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }
    next(error);
  }
};

// @desc    Cancel a booking (by passenger or driver)
// @route   PATCH /api/bookings/:id/cancel
// @access  Private
const cancelBooking = async (req, res, next) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: { ride: true },
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    const isPassenger = booking.passengerId === req.user.id;
    const isDriver = booking.ride.driverId === req.user.id;

    if (!isPassenger && !isDriver) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to cancel this booking',
      });
    }

    if (['CANCELLED', 'COMPLETED'].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: `Booking is already ${booking.status.toLowerCase()}`,
      });
    }

    const cancelledBooking = await prisma.$transaction((tx) =>
      cancelBookingTransaction(tx, booking),
    );

    res.json({
      success: true,
      message: 'Booking cancelled successfully',
      data: withoutPrivateContactForUnacceptedBooking(cancelledBooking, req.user.id),
    });
  } catch (error) {
    if (error instanceof BookingConflictError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }
    next(error);
  }
};

// @desc    Get passenger's bookings
// @route   GET /api/bookings/my-bookings
// @access  Private
const getMyBookings = async (req, res, next) => {
  try {
    const bookings = await prisma.booking.findMany({
      where: { passengerId: req.user.id },
      include: {
        ride: {
          include: {
            driver: {
              select: {
                id: true,
                name: true,
                phone: true,
                ratingAvg: true,
                ratingCount: true,
                avatar: true,
                college: true,
                gender: true,
                isVerified: true,
                vehicleType: true,
                vehicleModel: true,
                vehiclePlate: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      count: bookings.length,
      data: bookings.map((booking) =>
        withoutPrivateContactForUnacceptedBooking(booking, req.user.id),
      ),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get bookings for a specific ride (for the driver)
// @route   GET /api/bookings/ride/:rideId
// @access  Private
const getRideBookings = async (req, res, next) => {
  try {
    const ride = await prisma.ride.findUnique({
      where: { id: req.params.rideId },
    });

    if (!ride) {
      return res.status(404).json({
        success: false,
        message: 'Ride not found',
      });
    }

    if (ride.driverId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view bookings for this ride',
      });
    }

    const bookings = await prisma.booking.findMany({
      where: { rideId: req.params.rideId },
      include: {
        passenger: {
          select: {
            id: true,
            name: true,
            phone: true,
            ratingAvg: true,
            ratingCount: true,
            avatar: true,
            gender: true,
            isVerified: true,
            college: true,
            rollNumber: true,
            emergencyPhone: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const recentPassengerIds = await getRecentlyPairedPassengerIds(req.user.id);
    const prioritizedBookings = prioritizeNewPairsWithinGroups(
      bookings,
      recentPassengerIds,
      (booking) => booking.passengerId,
      bookingPairGroupKey,
      (booking) => booking.status === 'PENDING',
    );

    res.json({
      success: true,
      count: bookings.length,
      data: prioritizedBookings.map((booking) =>
        withoutPrivateContactForUnacceptedBooking(booking, req.user.id),
      ),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all booking requests for rides offered by the logged-in driver
// @route   GET /api/bookings/driver-requests
// @access  Private
const getDriverBookings = async (req, res, next) => {
  try {
    const { status, rideId } = req.query;
    const where = {
      ride: { driverId: req.user.id },
      ...(status ? { status } : {}),
      ...(rideId ? { rideId } : {}),
    };

    const bookings = await prisma.booking.findMany({
      where,
      include: {
        passenger: {
          select: {
            id: true,
            name: true,
            phone: true,
            ratingAvg: true,
            ratingCount: true,
            avatar: true,
            gender: true,
            isVerified: true,
            college: true,
            rollNumber: true,
            emergencyPhone: true,
          },
        },
        ride: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const recentPassengerIds = await getRecentlyPairedPassengerIds(req.user.id);
    const prioritizedBookings = prioritizeNewPairsWithinGroups(
      bookings,
      recentPassengerIds,
      (booking) => booking.passengerId,
      bookingPairGroupKey,
      (booking) => booking.status === 'PENDING',
    );

    res.json({
      success: true,
      count: prioritizedBookings.length,
      data: prioritizedBookings.map((booking) =>
        withoutPrivateContactForUnacceptedBooking(booking, req.user.id),
      ),
    });
  } catch (error) {
    next(error);
  }
};

const requestBookingArrivalConfirmation = async (req, res, next) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: { ride: true },
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    if (booking.ride.driverId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Only this ride’s driver can request arrival confirmation.',
      });
    }

    if (booking.ride.status !== 'ONGOING' || booking.status !== 'ACCEPTED') {
      return res.status(400).json({
        success: false,
        message: 'Arrival confirmation can only be requested for an accepted passenger during an ongoing ride.',
      });
    }

    if (booking.arrivalRequestedAt) {
      return res.json({
        success: true,
        message: 'Arrival confirmation has already been requested.',
        data: withoutPrivateContactForUnacceptedBooking(booking, req.user.id),
      });
    }

    const updatedBooking = await prisma.$transaction(async (tx) => {
      const currentBooking = await tx.booking.findUnique({
        where: { id: booking.id },
        include: { ride: true },
      });
      const location = await tx.rideLiveLocation.findUnique({
        where: { rideId: booking.rideId },
      });
      if (
        !currentBooking ||
        currentBooking.ride.status !== 'ONGOING' ||
        currentBooking.status !== 'ACCEPTED' ||
        currentBooking.arrivalRequestedAt ||
        !canRequestArrivalConfirmation(currentBooking, location)
      ) {
        return null;
      }

      const updated = await tx.booking.updateMany({
        where: {
          id: booking.id,
          status: 'ACCEPTED',
          arrivalRequestedAt: null,
        },
        data: { arrivalRequestedAt: new Date() },
      });
      if (updated.count !== 1) return null;

      return tx.booking.findUnique({ where: { id: booking.id } });
    });
    if (!updatedBooking) {
      return res.status(409).json({
        success: false,
        message: 'The driver must be within 300 metres of the passenger’s drop-off with a recent location update, and the ride must still be active.',
      });
    }

    res.json({
      success: true,
      message: 'Arrival confirmation requested from the passenger.',
      data: withoutPrivateContactForUnacceptedBooking(updatedBooking, req.user.id),
    });
  } catch (error) {
    next(error);
  }
};

const confirmBookingArrival = async (req, res, next) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: { ride: true },
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    if (booking.passengerId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Only the booked passenger can confirm arrival.',
      });
    }

    if (
      booking.status === 'COMPLETED' &&
      booking.passengerArrivalConfirmedAt
    ) {
      return res.json({
        success: true,
        message: 'Arrival was already confirmed.',
        data: withoutPrivateContactForUnacceptedBooking(booking, req.user.id),
      });
    }

    if (
      booking.ride.status !== 'ONGOING' ||
      booking.status !== 'ACCEPTED' ||
      !booking.arrivalRequestedAt
    ) {
      return res.status(409).json({
        success: false,
        message: 'There is no active arrival confirmation request for this booking.',
      });
    }

    const updatedBooking = await prisma.$transaction(async (tx) => {
      const currentBooking = await tx.booking.findUnique({
        where: { id: booking.id },
        include: { ride: true },
      });
      if (
        !currentBooking ||
        currentBooking.ride.status !== 'ONGOING' ||
        currentBooking.passengerId !== req.user.id ||
        currentBooking.status !== 'ACCEPTED' ||
        !currentBooking.arrivalRequestedAt
      ) {
        const error = new Error(
          'There is no active arrival confirmation request for this booking.',
        );
        error.statusCode = 409;
        throw error;
      }

      const updated = await tx.booking.updateMany({
        where: {
          id: booking.id,
          passengerId: req.user.id,
          status: 'ACCEPTED',
          arrivalRequestedAt: { not: null },
        },
        data: {
          status: 'COMPLETED',
          passengerArrivalConfirmedAt: new Date(),
        },
      });

      if (updated.count !== 1) {
        const error = new Error(
          'This booking changed before arrival could be confirmed. Refresh and try again.',
        );
        error.statusCode = 409;
        throw error;
      }

      return tx.booking.findUnique({ where: { id: booking.id } });
    });

    res.json({
      success: true,
      message: 'Arrival confirmed successfully.',
      data: withoutPrivateContactForUnacceptedBooking(updatedBooking, req.user.id),
    });
  } catch (error) {
    if (error.statusCode === 409) {
      return res.status(409).json({
        success: false,
        message: error.message,
      });
    }
    next(error);
  }
};

module.exports = {
  createBooking,
  respondToBooking,
  cancelBooking,
  getMyBookings,
  getRideBookings,
  getDriverBookings,
  requestBookingArrivalConfirmation,
  confirmBookingArrival,
};
