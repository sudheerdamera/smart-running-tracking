from django.conf import settings
from django.db import models


class Activity(models.Model):
    class Status(models.TextChoices):
        RECORDING = "recording", "Recording"
        COMPLETED = "completed", "Completed"

    class Privacy(models.TextChoices):
        PRIVATE = "private", "Private"
        FOLLOWERS = "followers", "Followers"
        PUBLIC = "public", "Public"

    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="activities")
    title = models.CharField(max_length=120, default="Morning run")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.RECORDING)
    privacy = models.CharField(max_length=12, choices=Privacy.choices, default=Privacy.PRIVATE)
    started_at = models.DateTimeField()
    finished_at = models.DateTimeField(null=True, blank=True)
    paused_at = models.DateTimeField(null=True, blank=True)
    paused_seconds = models.PositiveIntegerField(default=0)
    elapsed_seconds = models.PositiveIntegerField(default=0)
    moving_seconds = models.PositiveIntegerField(default=0)
    distance_meters = models.FloatField(default=0)
    average_pace_seconds_per_km = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-started_at"]
        indexes = [models.Index(fields=["owner", "-started_at"]), models.Index(fields=["owner", "status"])]

    def __str__(self):
        return f"{self.title} ({self.owner_id})"


class GPSPoint(models.Model):
    activity = models.ForeignKey(Activity, on_delete=models.CASCADE, related_name="points")
    sampled_at = models.DateTimeField()
    latitude = models.FloatField()
    longitude = models.FloatField()
    accuracy_m = models.FloatField(null=True, blank=True)

    class Meta:
        ordering = ["sampled_at", "id"]
        indexes = [models.Index(fields=["activity", "sampled_at"])]


class ActivityPause(models.Model):
    activity = models.ForeignKey(Activity, on_delete=models.CASCADE, related_name="pauses")
    paused_at = models.DateTimeField()
    resumed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["paused_at"]
