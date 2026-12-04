from datetime import timedelta
from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import BreathingSession, WellnessCheckIn
from .serializers import BreathingSessionSerializer, WellnessCheckInSerializer


class CheckInListCreateView(generics.ListAPIView):
    serializer_class = WellnessCheckInSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return WellnessCheckIn.objects.filter(user=self.request.user)[:30]

    @transaction.atomic
    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data.copy()
        check_in_date = values.pop("check_in_date", timezone.localdate())
        instance, created = WellnessCheckIn.objects.update_or_create(
            user=request.user, check_in_date=check_in_date, defaults=values,
        )
        return Response(self.get_serializer(instance).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class BreathingSessionListCreateView(generics.ListCreateAPIView):
    serializer_class = BreathingSessionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return BreathingSession.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class WellnessTrendView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        since = timezone.localdate() - timedelta(days=13)
        checkins = WellnessCheckIn.objects.filter(user=request.user, check_in_date__gte=since).order_by("check_in_date")
        return Response({"source": "self_reported", "check_ins": WellnessCheckInSerializer(checkins, many=True).data})
