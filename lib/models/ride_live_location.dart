class RideLiveLocation {
  const RideLiveLocation({
    required this.latitude,
    required this.longitude,
    required this.capturedAt,
    this.accuracy,
  });

  final double latitude;
  final double longitude;
  final double? accuracy;
  final DateTime capturedAt;

  factory RideLiveLocation.fromJson(Map<String, dynamic> json) {
    final latitude = _parseDouble(json['latitude']);
    final longitude = _parseDouble(json['longitude']);
    final capturedAt = DateTime.tryParse(json['capturedAt']?.toString() ?? '');
    if (latitude == null ||
        longitude == null ||
        capturedAt == null ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180) {
      throw const FormatException('Invalid live ride location response.');
    }

    return RideLiveLocation(
      latitude: latitude,
      longitude: longitude,
      accuracy: _parseDouble(json['accuracy']),
      capturedAt: capturedAt.toLocal(),
    );
  }

  static double? _parseDouble(dynamic value) {
    if (value is num) return value.toDouble();
    if (value is String) return double.tryParse(value);
    return null;
  }
}
