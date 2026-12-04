from datetime import timedelta
from django.contrib.auth import get_user_model
from django.utils.dateparse import parse_datetime
from django.utils import timezone
from rest_framework.test import APITestCase
from .services import calculate_metrics, haversine_m

User = get_user_model()


class GpsMetricTests(APITestCase):
    def test_haversine_distance_is_in_meters(self):
        self.assertAlmostEqual(haversine_m(0, 0, 0, 0.001), 111.2, delta=1)


class ActivityApiTests(APITestCase):
    def setUp(self):
        self.runner = User.objects.create_user(username="runner", password="SunriseTrail!47")
        self.other_runner = User.objects.create_user(username="other_runner", password="SunriseTrail!47")
        self.client.force_authenticate(self.runner)

    def start_activity(self):
        response = self.client.post("/api/activities/", {"title": "River path"}, format="json")
        self.assertEqual(response.status_code, 201)
        return response.data

    def test_activity_metrics_are_calculated_and_saved_by_server(self):
        activity = self.start_activity()
        start = parse_datetime(activity["started_at"])
        point_data = {"points": [
            {"sampled_at": (start + timedelta(seconds=5)).isoformat(), "latitude": 0, "longitude": 0, "accuracy_m": 8},
            {"sampled_at": (start + timedelta(seconds=15)).isoformat(), "latitude": 0, "longitude": 0.0005, "accuracy_m": 8},
            {"sampled_at": (start + timedelta(seconds=25)).isoformat(), "latitude": 0, "longitude": 0.001, "accuracy_m": 8},
        ]}
        points_response = self.client.post(f"/api/activities/{activity['id']}/points/", point_data, format="json")
        self.assertEqual(points_response.status_code, 201)
        self.assertEqual(points_response.data["accepted"], 3)

        finished = self.client.post(f"/api/activities/{activity['id']}/finish/", {}, format="json")
        self.assertEqual(finished.status_code, 200)
        self.assertEqual(finished.data["status"], "completed")
        self.assertGreater(finished.data["distance_meters"], 100)
        self.assertEqual(finished.data["moving_seconds"], 20)
        self.assertEqual(finished.data["average_pace_seconds_per_km"], 180)
        self.assertEqual(len(finished.data["points"]), 3)

    def test_activity_data_is_scoped_to_authenticated_owner(self):
        activity = self.start_activity()
        self.client.force_authenticate(self.other_runner)
        detail = self.client.get(f"/api/activities/{activity['id']}/")
        listing = self.client.get("/api/activities/")
        self.assertEqual(detail.status_code, 404)
        self.assertEqual(listing.data["results"], [])

    def test_pause_blocks_gps_until_resume(self):
        activity = self.start_activity()
        paused = self.client.post(f"/api/activities/{activity['id']}/pause/", {}, format="json")
        self.assertEqual(paused.status_code, 200)
        rejected = self.client.post(f"/api/activities/{activity['id']}/points/", {"points": [{
            "sampled_at": timezone.now().isoformat(), "latitude": 0, "longitude": 0,
        }]}, format="json")
        self.assertEqual(rejected.status_code, 409)
        resumed = self.client.post(f"/api/activities/{activity['id']}/resume/", {}, format="json")
        self.assertEqual(resumed.status_code, 200)

    def test_outlier_fix_is_filtered_from_metrics(self):
        from types import SimpleNamespace
        start = timezone.now()
        points = [
            SimpleNamespace(sampled_at=start, pk=1, latitude=0, longitude=0, accuracy_m=5),
            SimpleNamespace(sampled_at=start + timedelta(seconds=10), pk=2, latitude=0, longitude=0.0005, accuracy_m=5),
            SimpleNamespace(sampled_at=start + timedelta(seconds=20), pk=3, latitude=0, longitude=0.02, accuracy_m=5),
            SimpleNamespace(sampled_at=start + timedelta(seconds=30), pk=4, latitude=0, longitude=0.001, accuracy_m=100),
        ]
        metrics = calculate_metrics(points)
        self.assertAlmostEqual(metrics["distance_meters"], 55.6, delta=1)
        self.assertEqual(metrics["moving_seconds"], 10)
        self.assertEqual([point.pk for point in metrics["accepted_points"]], [1, 2])
