from datetime import timedelta
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import TrainingPlan, TrainingWorkout
from .serializers import TrainingPlanSerializer, TrainingWorkoutSerializer
from .services import build_weekly_plan


class CurrentPlanView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        today = timezone.localdate()
        monday = today - timedelta(days=today.weekday())
        plan = TrainingPlan.objects.filter(owner=request.user, week_start_date=monday).prefetch_related("workouts").first()
        return Response({"plan": TrainingPlanSerializer(plan).data if plan else None})


class GeneratePlanView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        plan = build_weekly_plan(request.user)
        return Response(TrainingPlanSerializer(plan).data, status=status.HTTP_201_CREATED)


class TrainingWorkoutViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = TrainingWorkoutSerializer
    http_method_names = ["get", "patch", "head", "options"]

    def get_queryset(self):
        return TrainingWorkout.objects.filter(plan__owner=self.request.user).select_related("plan")
