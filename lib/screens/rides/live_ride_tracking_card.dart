import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';

import '../../models/ride_live_location.dart';
import '../../utils/runtime_environment.dart';
import '../map/map_config.dart';

class LiveRideTrackingCard extends StatefulWidget {
  const LiveRideTrackingCard({super.key, required this.location, this.error});

  final RideLiveLocation? location;
  final String? error;

  @override
  State<LiveRideTrackingCard> createState() => _LiveRideTrackingCardState();
}

class _LiveRideTrackingCardState extends State<LiveRideTrackingCard> {
  MapLibreMapController? _controller;

  @override
  void didUpdateWidget(covariant LiveRideTrackingCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    final location = widget.location;
    if (location != null &&
        (oldWidget.location?.capturedAt != location.capturedAt)) {
      _moveTo(location);
    }
  }

  void _moveTo(RideLiveLocation location) {
    _controller?.animateCamera(
      CameraUpdate.newLatLng(LatLng(location.latitude, location.longitude)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final location = widget.location;
    if (location == null) {
      return _status(
        widget.error ?? 'Waiting for the driver’s live location…',
        icon: Icons.location_searching,
      );
    }

    final supportsMap =
        !isFlutterTest &&
        (kIsWeb ||
            defaultTargetPlatform == TargetPlatform.android ||
            defaultTargetPlatform == TargetPlatform.iOS);
    if (supportsMap) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Live driver location',
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: SizedBox(
              height: 190,
              child: Stack(
                children: [
                  MapLibreMap(
                    styleString: MapConfig.styleUrl,
                    initialCameraPosition: CameraPosition(
                      target: LatLng(location.latitude, location.longitude),
                      zoom: 15,
                    ),
                    gestureRecognizers: <Factory<OneSequenceGestureRecognizer>>{
                      Factory<EagerGestureRecognizer>(
                        () => EagerGestureRecognizer(),
                      ),
                    },
                    onMapCreated: (controller) {
                      _controller = controller;
                    },
                  ),
                  const IgnorePointer(
                    child: Center(
                      child: Icon(
                        Icons.navigation_rounded,
                        color: Colors.blue,
                        size: 36,
                        shadows: [Shadow(blurRadius: 4, color: Colors.white)],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Updated ${_relativeTime(location.capturedAt)}',
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ],
      );
    }

    return _status(
      'Driver location: ${location.latitude.toStringAsFixed(5)}, '
      '${location.longitude.toStringAsFixed(5)} · '
      'updated ${_relativeTime(location.capturedAt)}',
      icon: Icons.my_location,
    );
  }

  Widget _status(String message, {required IconData icon}) => Container(
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surfaceContainerHighest,
      borderRadius: BorderRadius.circular(12),
    ),
    child: Row(
      children: [
        Icon(icon),
        const SizedBox(width: 8),
        Expanded(child: Text(message)),
      ],
    ),
  );

  String _relativeTime(DateTime time) {
    final elapsed = DateTime.now().difference(time);
    if (elapsed.inSeconds < 60) return '${elapsed.inSeconds} sec ago';
    if (elapsed.inMinutes < 60) return '${elapsed.inMinutes} min ago';
    return '${elapsed.inHours} hr ago';
  }
}
