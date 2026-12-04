from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase
from accounts.models import AthleteProfile
from wellness.models import WellnessCheckIn
from .models import TrainingPlan, TrainingWorkout

User = get_user_model()


class TrainingPlanApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="plan-runner", password="SunriseTrail!47")
        self.other = User.objects.create_user(username="other-plan-runner", password="SunriseTrail!47")
        AthleteProfile.objects.create(user=self.user, weekly_goal_km=20)
        self.client.force_authenticate(self.user)

    def test_generated_plan_uses_checkin_and_workouts_are_adjustable(self):
        WellnessCheckIn.objects.create(user=self.user, check_in_date=timezone.localdate(), energy=2,
                                        sleep_quality=2, fatigue=4, soreness=4)
        response = self.client.post("/api/training/plan/generate/", {}, format="json")
        self.assertEqual(response.status_code, 201)
        plan = TrainingPlan.objects.get(owner=self.user)
        self.assertTrue(plan.recovery_adjusted)
        self.assertEqual(plan.weekly_target_meters, 8000)
        self.assertIn("self-reported", plan.recommendation_reason)
        self.assertEqual(sum(w.target_distance_meters for w in plan.workouts.all()), plan.weekly_target_meters)
        workout = plan.workouts.first()
        updated = self.client.patch(f"/api/training/workouts/{workout.id}/", {"status": "completed"}, format="json")
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["status"], "completed")

    def test_user_cannot_update_another_users_workout(self):
        plan = TrainingPlan.objects.create(owner=self.other, week_start_date=timezone.localdate(), weekly_target_meters=5000,
                                           recommendation_reason="private")
        workout = TrainingWorkout.objects.create(plan=plan, scheduled_date=timezone.localdate(), title="Easy",
                                                 kind="easy", target_distance_meters=2000)
        response = self.client.patch(f"/api/training/workouts/{workout.id}/", {"status": "completed"}, format="json")
        self.assertEqual(response.status_code, 404)
