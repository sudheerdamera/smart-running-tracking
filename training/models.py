from django.conf import settings
from django.db import models


class TrainingPlan(models.Model):
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="training_plans")
    week_start_date = models.DateField()
    weekly_target_meters = models.PositiveIntegerField()
    recommendation_reason = models.CharField(max_length=500)
    recovery_adjusted = models.BooleanField(default=False)
    generated_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-week_start_date"]
        constraints = [models.UniqueConstraint(fields=["owner", "week_start_date"], name="one_training_plan_per_week")]
        indexes = [models.Index(fields=["owner", "-week_start_date"])]


class TrainingWorkout(models.Model):
    class Kind(models.TextChoices):
        EASY = "easy", "Easy run"
        STEADY = "steady", "Steady run"
        LONG = "long", "Long run"

    class Status(models.TextChoices):
        SCHEDULED = "scheduled", "Scheduled"
        COMPLETED = "completed", "Completed"
        SKIPPED = "skipped", "Skipped"

    plan = models.ForeignKey(TrainingPlan, on_delete=models.CASCADE, related_name="workouts")
    scheduled_date = models.DateField()
    title = models.CharField(max_length=100)
    kind = models.CharField(max_length=12, choices=Kind.choices)
    target_distance_meters = models.PositiveIntegerField()
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.SCHEDULED)
    notes = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["scheduled_date", "id"]
        constraints = [models.UniqueConstraint(fields=["plan", "scheduled_date"], name="one_workout_per_plan_day")]
