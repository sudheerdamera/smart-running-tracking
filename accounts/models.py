from django.conf import settings
from django.db import models


class AthleteProfile(models.Model):
    class Privacy(models.TextChoices):
        PRIVATE = "private", "Private"
        FOLLOWERS = "followers", "Followers"
        PUBLIC = "public", "Public"

    class Units(models.TextChoices):
        METRIC = "metric", "Metric"
        IMPERIAL = "imperial", "Imperial"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="athlete_profile")
    display_name = models.CharField(max_length=80, blank=True)
    privacy = models.CharField(max_length=12, choices=Privacy.choices, default=Privacy.PRIVATE)
    units = models.CharField(max_length=10, choices=Units.choices, default=Units.METRIC)
    weekly_goal_km = models.PositiveSmallIntegerField(default=20)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.display_name or self.user.username
