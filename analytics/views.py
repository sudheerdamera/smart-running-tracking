from datetime import date, datetime, time, timedelta
from django.db.models import Count, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from activities.models import Activity


class SummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        period = request.query_params.get("period", "week")
        today = timezone.localdate()
        if period == "week":
            start_date = today - timedelta(days=today.weekday())
        elif period == "month":
            start_date = today.replace(day=1)
        elif period == "year":
            start_date = today.replace(month=1, day=1)
        elif period == "all":
            start_date = None
        else:
            return Response({"detail": "period must be week, month, year, or all."}, status=400)

        activities = Activity.objects.filter(owner=request.user, status=Activity.Status.COMPLETED)
        if start_date:
            start_at = timezone.make_aware(datetime.combine(start_date, time.min))
            activities = activities.filter(started_at__gte=start_at)
        totals = activities.aggregate(
            activity_count=Count("id"), distance_meters=Sum("distance_meters"),
            elapsed_seconds=Sum("elapsed_seconds"), moving_seconds=Sum("moving_seconds"),
        )
        distance = totals["distance_meters"] or 0
        moving = totals["moving_seconds"] or 0
        pace = round(moving / (distance / 1000)) if distance > 0 and moving > 0 else 0
        daily = activities.annotate(day=TruncDate("started_at")).values("day").annotate(
            distance_meters=Sum("distance_meters"), activity_count=Count("id")
        ).order_by("day")
        profile = getattr(request.user, "athlete_profile", None)
        weekly_goal = profile.weekly_goal_km if profile else 20
        weekly_distance = Activity.objects.filter(
            owner=request.user, status=Activity.Status.COMPLETED,
            started_at__date__gte=today - timedelta(days=today.weekday()),
        ).aggregate(value=Sum("distance_meters"))["value"] or 0
        return Response({
            "period": period,
            "start_date": start_date.isoformat() if start_date else None,
            "activity_count": totals["activity_count"],
            "distance_meters": round(distance, 1),
            "elapsed_seconds": totals["elapsed_seconds"] or 0,
            "moving_seconds": moving,
            "average_pace_seconds_per_km": pace,
            "weekly_goal_distance_meters": weekly_goal * 1000,
            "weekly_goal_progress_percent": min(100, round(weekly_distance / (weekly_goal * 1000) * 100)) if weekly_goal else 0,
            "daily": [{"date": row["day"].isoformat(), "distance_meters": round(row["distance_meters"], 1),
                       "activity_count": row["activity_count"]} for row in daily],
        })
