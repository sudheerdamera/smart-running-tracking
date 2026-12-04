from datetime import timedelta
from django.utils import timezone
from rest_framework import serializers
from .models import Activity, GPSPoint
from .services import calculate_metrics


class ActivityStartSerializer(serializers.ModelSerializer):
    class Meta:
        model = Activity
        fields = ["id", "title", "started_at", "status", "privacy"]
        read_only_fields = ["id", "started_at", "status", "privacy"]


class ActivitySummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Activity
        fields = ["id", "title", "status", "privacy", "started_at", "finished_at", "elapsed_seconds",
                  "moving_seconds", "distance_meters", "average_pace_seconds_per_km"]
        read_only_fields = fields


class GPSPointInputSerializer(serializers.Serializer):
    sampled_at = serializers.DateTimeField()
    latitude = serializers.FloatField(min_value=-90, max_value=90)
    longitude = serializers.FloatField(min_value=-180, max_value=180)
    accuracy_m = serializers.FloatField(min_value=0, max_value=10000, required=False, allow_null=True)

    def validate_sampled_at(self, value):
        if value > timezone.now() + timedelta(minutes=5):
            raise serializers.ValidationError("Sample time cannot be more than five minutes in the future.")
        return value


class GPSPointBatchSerializer(serializers.Serializer):
    points = GPSPointInputSerializer(many=True, allow_empty=False, max_length=1000)

    def validate_points(self, points):
        for index in range(1, len(points)):
            if points[index]["sampled_at"] <= points[index - 1]["sampled_at"]:
                raise serializers.ValidationError("GPS sample timestamps must be strictly increasing.")
        return points


class GPSPointSerializer(serializers.ModelSerializer):
    class Meta:
        model = GPSPoint
        fields = ["sampled_at", "latitude", "longitude", "accuracy_m"]


class ActivityDetailSerializer(ActivitySummarySerializer):
    points = serializers.SerializerMethodField()
    paused_seconds = serializers.IntegerField(read_only=True)

    class Meta(ActivitySummarySerializer.Meta):
        fields = ActivitySummarySerializer.Meta.fields + ["paused_at", "paused_seconds", "points"]

    def get_points(self, activity):
        metrics = calculate_metrics(activity.points.all(), activity.pauses.all())
        return GPSPointSerializer(metrics["accepted_points"], many=True).data
