from datetime import timedelta
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase
from activities.models import Activity
from accounts.models import AthleteProfile

User = get_user_model()


class SummaryApiTests(APITestCase):
    def test_summary_uses_only_completed_owned_activities(self):
        runner = User.objects.create_user(username="summary-runner", password="SunriseTrail!47")
        other = User.objects.create_user(username="other-summary", password="SunriseTrail!47")
        AthleteProfile.objects.create(user=runner, weekly_goal_km=25)
        started = timezone.now() - timedelta(days=1)
        Activity.objects.create(owner=runner, title="Completed run", status=Activity.Status.COMPLETED,
                                started_at=started, finished_at=started + timedelta(minutes=20),
                                distance_meters=5000, elapsed_seconds=1200, moving_seconds=1200)
        Activity.objects.create(owner=runner, title="In progress", status=Activity.Status.RECORDING, started_at=started)
        Activity.objects.create(owner=other, title="Private to another athlete", status=Activity.Status.COMPLETED,
                                started_at=started, distance_meters=10000, moving_seconds=3000)
        self.client.force_authenticate(runner)
        response = self.client.get("/api/analytics/summary/?period=week")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["activity_count"], 1)
        self.assertEqual(response.data["distance_meters"], 5000)
        self.assertEqual(response.data["average_pace_seconds_per_km"], 240)
        self.assertEqual(response.data["weekly_goal_distance_meters"], 25000)

    def test_invalid_period_returns_validation_error(self):
        user = User.objects.create_user(username="period-runner", password="SunriseTrail!47")
        self.client.force_authenticate(user)
        response = self.client.get("/api/analytics/summary/?period=decade")
        self.assertEqual(response.status_code, 400)
