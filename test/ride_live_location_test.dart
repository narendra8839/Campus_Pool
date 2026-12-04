import 'package:flutter_test/flutter_test.dart';
import 'package:campus_pool/models/ride_live_location.dart';

void main() {
  group('RideLiveLocation', () {
    test('parses a valid location and capture time', () {
      final location = RideLiveLocation.fromJson({
        'latitude': 18.52,
        'longitude': 73.85,
        'accuracy': 12.5,
        'capturedAt': '2026-12-04T12:00:00.000Z',
      });

      expect(location.latitude, 18.52);
      expect(location.longitude, 73.85);
      expect(location.accuracy, 12.5);
      expect(location.capturedAt.isUtc, isFalse);
    });

    test('rejects invalid coordinates and missing capture time', () {
      expect(
        () => RideLiveLocation.fromJson({
          'latitude': 91,
          'longitude': 73,
          'capturedAt': '2026-12-04T12:00:00.000Z',
        }),
        throwsFormatException,
      );
      expect(
        () =>
            RideLiveLocation.fromJson({'latitude': 18.52, 'longitude': 73.85}),
        throwsFormatException,
      );
    });
  });
}
