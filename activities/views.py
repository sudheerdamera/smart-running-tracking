from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .models import Activity, ActivityPause, GPSPoint
from .serializers import (ActivityDetailSerializer, ActivityStartSerializer, ActivitySummarySerializer,
                          GPSPointBatchSerializer)
from .services import calculate_metrics


class ActivityViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        return Activity.objects.filter(owner=self.request.user).prefetch_related("points", "pauses")

    def get_serializer_class(self):
        if self.action == "create":
            return ActivityStartSerializer
        if self.action == "list":
            return ActivitySummarySerializer
        if self.action == "points":
            return GPSPointBatchSerializer
        return ActivityDetailSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        activity = serializer.save(owner=request.user, started_at=timezone.now())
        return Response(ActivityDetailSerializer(activity).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def points(self, request, pk=None):
        activity = self.get_object()
        if activity.status != Activity.Status.RECORDING or activity.paused_at:
            return Response({"detail": "GPS points can only be added while recording."}, status=status.HTTP_409_CONFLICT)
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        points = serializer.validated_data["points"]
        prior = activity.points.order_by("-sampled_at").first()
        lower_bound = prior.sampled_at if prior else activity.started_at
        if points[0]["sampled_at"] <= lower_bound:
            return Response({"detail": "GPS points must be later than the activity start and previous samples."}, status=status.HTTP_400_BAD_REQUEST)
        if any(point["sampled_at"] < activity.started_at for point in points):
            return Response({"detail": "GPS samples cannot predate the activity."}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            GPSPoint.objects.bulk_create([GPSPoint(activity=activity, **point) for point in points])
        return Response({"accepted": len(points)}, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def pause(self, request, pk=None):
        with transaction.atomic():
            activity = get_object_or_404(self.get_queryset().select_for_update(), pk=pk)
            if activity.status != Activity.Status.RECORDING or activity.paused_at:
                return Response({"detail": "This activity cannot be paused in its current state."}, status=status.HTTP_409_CONFLICT)
            now = timezone.now()
            activity.paused_at = now
            activity.save(update_fields=["paused_at", "updated_at"])
            ActivityPause.objects.create(activity=activity, paused_at=now)
        return Response(ActivityDetailSerializer(activity).data)

    @action(detail=True, methods=["post"])
    def resume(self, request, pk=None):
        with transaction.atomic():
            activity = get_object_or_404(self.get_queryset().select_for_update(), pk=pk)
            if activity.status != Activity.Status.RECORDING or not activity.paused_at:
                return Response({"detail": "This activity is not paused."}, status=status.HTTP_409_CONFLICT)
            now = timezone.now()
            pause = activity.pauses.filter(resumed_at__isnull=True).order_by("-paused_at").first()
            if pause:
                pause.resumed_at = now
                pause.save(update_fields=["resumed_at"])
            activity.paused_seconds += max(0, int((now - activity.paused_at).total_seconds()))
            activity.paused_at = None
            activity.save(update_fields=["paused_seconds", "paused_at", "updated_at"])
        return Response(ActivityDetailSerializer(activity).data)

    @action(detail=True, methods=["post"])
    def finish(self, request, pk=None):
        with transaction.atomic():
            activity = get_object_or_404(self.get_queryset().select_for_update(), pk=pk)
            if activity.status != Activity.Status.RECORDING:
                return Response({"detail": "This activity is already finished."}, status=status.HTTP_409_CONFLICT)
            now = timezone.now()
            if activity.paused_at:
                pause = activity.pauses.filter(resumed_at__isnull=True).order_by("-paused_at").first()
                if pause:
                    pause.resumed_at = now
                    pause.save(update_fields=["resumed_at"])
                activity.paused_seconds += max(0, int((now - activity.paused_at).total_seconds()))
                activity.paused_at = None
            activity.finished_at = now
            activity.elapsed_seconds = max(0, int((now - activity.started_at).total_seconds()))
            activity.status = Activity.Status.COMPLETED
            metrics = calculate_metrics(activity.points.all(), activity.pauses.all())
            activity.distance_meters = metrics["distance_meters"]
            activity.moving_seconds = metrics["moving_seconds"]
            activity.average_pace_seconds_per_km = metrics["average_pace_seconds_per_km"]
            activity.save(update_fields=["finished_at", "paused_at", "paused_seconds", "elapsed_seconds", "status",
                                         "distance_meters", "moving_seconds", "average_pace_seconds_per_km", "updated_at"])
        return Response(ActivityDetailSerializer(activity).data)
