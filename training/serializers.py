from rest_framework import serializers
from .models import TrainingPlan, TrainingWorkout


class TrainingWorkoutSerializer(serializers.ModelSerializer):
    class Meta:
        model = TrainingWorkout
        fields = ["id", "scheduled_date", "title", "kind", "target_distance_meters", "status", "notes"]
        read_only_fields = ["id", "kind"]


class TrainingPlanSerializer(serializers.ModelSerializer):
    workouts = TrainingWorkoutSerializer(many=True, read_only=True)

    class Meta:
        model = TrainingPlan
        fields = ["id", "week_start_date", "weekly_target_meters", "recommendation_reason", "recovery_adjusted", "generated_at", "workouts"]
        read_only_fields = fields
