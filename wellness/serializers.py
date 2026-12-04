from django.utils import timezone
from rest_framework import serializers
from .models import BreathingSession, WellnessCheckIn


class WellnessCheckInSerializer(serializers.ModelSerializer):
    source = serializers.CharField(read_only=True)

    class Meta:
        model = WellnessCheckIn
        fields = ["id", "check_in_date", "energy", "sleep_quality", "fatigue", "soreness", "note", "source", "created_at", "updated_at"]
        read_only_fields = ["id", "source", "created_at", "updated_at"]

    def validate_check_in_date(self, value):
        today = timezone.localdate()
        if value > today:
            raise serializers.ValidationError("A check-in cannot be dated in the future.")
        return value


class BreathingSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = BreathingSession
        fields = ["id", "exercise", "duration_seconds", "cycles", "self_reported_calmness", "completed_at"]
        read_only_fields = ["id", "completed_at"]
