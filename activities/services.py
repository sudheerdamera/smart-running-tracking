from math import asin, cos, radians, sin, sqrt

MAX_ACCURACY_METERS = 50
MAX_RUNNING_SPEED_MPS = 12
MAX_GPS_GAP_SECONDS = 60
EARTH_RADIUS_METERS = 6_371_000


def haversine_m(lat1, lon1, lat2, lon2):
    """Return great-circle distance in meters for two GPS coordinates."""
    phi1, phi2 = radians(lat1), radians(lat2)
    d_phi, d_lambda = radians(lat2 - lat1), radians(lon2 - lon1)
    a = sin(d_phi / 2) ** 2 + cos(phi1) * cos(phi2) * sin(d_lambda / 2) ** 2
    return 2 * EARTH_RADIUS_METERS * asin(sqrt(min(1, a)))


def _pause_overlap_seconds(start, end, pauses):
    overlap = 0.0
    for pause in pauses:
        pause_end = pause.resumed_at or end
        overlap += max(0.0, (min(end, pause_end) - max(start, pause.paused_at)).total_seconds())
    return overlap


def calculate_metrics(points, pauses=()):
    """Ignore poor fixes and implausible jumps; derive distance and GPS-estimated moving time."""
    points = sorted(points, key=lambda p: (p.sampled_at, p.pk or 0))
    valid = [p for p in points if p.accuracy_m is None or p.accuracy_m <= MAX_ACCURACY_METERS]
    distance_m = 0.0
    moving_seconds = 0
    accepted = []
    previous = None
    for point in valid:
        if previous is None:
            accepted.append(point)
            previous = point
            continue
        elapsed = (point.sampled_at - previous.sampled_at).total_seconds()
        if elapsed <= 0:
            continue
        segment_m = haversine_m(previous.latitude, previous.longitude, point.latitude, point.longitude)
        if elapsed > MAX_GPS_GAP_SECONDS:
            previous = point
            accepted.append(point)
            continue
        active_seconds = max(0.0, elapsed - _pause_overlap_seconds(previous.sampled_at, point.sampled_at, pauses))
        if active_seconds <= 0 or segment_m / active_seconds > MAX_RUNNING_SPEED_MPS:
            continue
        distance_m += segment_m
        moving_seconds += int(active_seconds)
        previous = point
        accepted.append(point)
    pace = round(moving_seconds / (distance_m / 1000)) if distance_m > 0 and moving_seconds > 0 else 0
    return {"distance_meters": round(distance_m, 1), "moving_seconds": moving_seconds,
            "average_pace_seconds_per_km": pace, "accepted_points": accepted}
