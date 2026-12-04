import 'package:flutter_test/flutter_test.dart';
import 'package:campus_pool/models/booking_model.dart';

void main() {
  test(
    'BookingModel parses arrival request and passenger confirmation times',
    () {
      final booking = BookingModel.fromJson({
        'id': 'booking-1',
        'rideId': 'ride-1',
        'passengerId': 'passenger-1',
        'status': 'ACCEPTED',
        'createdAt': '2026-12-04T12:00:00.000Z',
        'updatedAt': '2026-12-04T12:00:00.000Z',
        'arrivalRequestedAt': '2026-12-04T12:30:00.000Z',
        'passengerArrivalConfirmedAt': null,
      });

      expect(booking.arrivalRequestedAt, isNotNull);
      expect(booking.passengerArrivalConfirmedAt, isNull);
      expect(booking.toJson().containsKey('verificationOtp'), isFalse);
    },
  );
}
