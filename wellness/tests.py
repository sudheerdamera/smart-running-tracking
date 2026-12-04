from datetime import date, timedelta
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase
from .models import WellnessCheckIn, BreathingSession

User = get_user_model()


class WellnessApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="wellness-runner", password="SunriseTrail!47")
        self.other = User.objects.create_user(username="another-runner", password="SunriseTrail!47")
        self.client.force_authenticate(self.user)

    def test_daily_checkin_is_self_reported_and_only_one_per_day(self):
        payload = {"energy": 4, "sleep_quality": 3, "fatigue": 2, "soreness": 1, "note": "Feeling steady"}
        first = self.client.post("/api/wellness/check-ins/", payload, format="json")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.data["source"], "self_reported")
        updated = self.client.post("/api/wellness/check-ins/", {**payload, "energy": 5}, format="json")
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(WellnessCheckIn.objects.filter(user=self.user, check_in_date=timezone.localdate()).count(), 1)
        self.assertEqual(updated.data["energy"], 5)

    def test_ratings_outside_scale_are_rejected_and_data_is_private(self):
        response = self.client.post("/api/wellness/check-ins/", {
            "energy": 6, "sleep_quality": 2, "fatigue": 2, "soreness": 2,
        }, format="json")
        self.assertEqual(response.status_code, 400)
        WellnessCheckIn.objects.create(user=self.other, check_in_date=timezone.localdate(), energy=4,
                                       sleep_quality=3, fatigue=2, soreness=1)
        self.client.force_authenticate(self.user)
        rows = self.client.get("/api/wellness/trends/").data["check_ins"]
        self.assertEqual(rows, [])

    def test_breathing_history_is_saved_with_owner(self):
        response = self.client.post("/api/wellness/breathing-sessions/", {
            "exercise": "box", "duration_seconds": 120, "cycles": 7, "self_reported_calmness": 4,
        }, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(BreathingSession.objects.get().user, self.user)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get("/api/wellness/breathing-sessions/").data["results"], [])
