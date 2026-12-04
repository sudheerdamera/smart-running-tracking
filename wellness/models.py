from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone


class WellnessCheckIn(models.Model):
    class Source(models.TextChoices):
        SELF_REPORTED = "self_reported", "Self-reported"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="wellness_checkins")
    check_in_date = models.DateField(default=timezone.localdate)
    energy = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    sleep_quality = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    fatigue = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    soreness = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    note = models.CharField(max_length=300, blank=True)
    source = models.CharField(max_length=20, choices=Source.choices, default=Source.SELF_REPORTED)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-check_in_date"]
        constraints = [models.UniqueConstraint(fields=["user", "check_in_date"], name="one_wellness_checkin_per_day")]
        indexes = [models.Index(fields=["user", "-check_in_date"])]


class BreathingSession(models.Model):
    class Exercise(models.TextChoices):
        BOX = "box", "Box breathing"
        STEADY = "steady", "Steady rhythm"
        LONG_EXHALE = "long_exhale", "Longer exhale"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="breathing_sessions")
    exercise = models.CharField(max_length=20, choices=Exercise.choices)
    duration_seconds = models.PositiveSmallIntegerField(validators=[MinValueValidator(30), MaxValueValidator(3600)])
    cycles = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(300)])
    self_reported_calmness = models.PositiveSmallIntegerField(null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(5)])
    completed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-completed_at"]
        indexes = [models.Index(fields=["user", "-completed_at"])]
