from collections import defaultdict
from datetime import timedelta
from django.utils import timezone
from accounts.models import AthleteProfile
from activities.models import Activity
from wellness.models import WellnessCheckIn
from .models import TrainingPlan, TrainingWorkout


def build_weekly_plan(user):
    today = timezone.localdate()
    monday = today - timedelta(days=today.weekday())
    history_start = monday - timedelta(days=28)
    runs = Activity.objects.filter(owner=user, status=Activity.Status.COMPLETED,
                                   started_at__date__gte=history_start, started_at__date__lt=monday)
    weekly_totals = defaultdict(float)
    for run in runs.only("started_at", "distance_meters"):
        local_day = timezone.localtime(run.started_at).date()
        run_week = local_day - timedelta(days=local_day.weekday())
        weekly_totals[run_week] += run.distance_meters
    active_weeks = [value for value in weekly_totals.values() if value > 0]
    profile = getattr(user, "athlete_profile", None)
    goal_meters = profile.weekly_goal_km * 1000 if profile else 20000
    if active_weeks:
        baseline = sum(active_weeks) / len(active_weeks)
        target = min(goal_meters, round(baseline * 1.05))
        reason = f"Based on {len(active_weeks)} recent active training week(s), this target stays within 5% of your average completed distance."
    else:
        target = min(goal_meters, 10000)
        reason = "No recent completed runs were available, so this uses a modest starter week. Adjust the workouts to suit your schedule."

    recent_checkin = WellnessCheckIn.objects.filter(user=user, check_in_date__gte=today - timedelta(days=6),
                                                    check_in_date__lte=today).order_by("-check_in_date").first()
    recovery_adjusted = bool(recent_checkin and (
        recent_checkin.fatigue >= 4 or recent_checkin.soreness >= 4 or recent_checkin.sleep_quality <= 2
    ))
    if recovery_adjusted:
        target = round(target * 0.8)
        reason += " A recent self-reported check-in points toward a lighter week; this is training guidance, not a medical assessment."
    target = max(1000, target)

    plan, _ = TrainingPlan.objects.update_or_create(
        owner=user, week_start_date=monday,
        defaults={"weekly_target_meters": target, "recommendation_reason": reason,
                  "recovery_adjusted": recovery_adjusted},
    )
    plan.workouts.all().delete()
    easy = round(target * 0.3 / 100) * 100
    steady = round(target * 0.3 / 100) * 100
    long = max(0, target - easy - steady)
    TrainingWorkout.objects.bulk_create([
        TrainingWorkout(plan=plan, scheduled_date=monday + timedelta(days=1), title="Easy run",
                        kind=TrainingWorkout.Kind.EASY, target_distance_meters=easy),
        TrainingWorkout(plan=plan, scheduled_date=monday + timedelta(days=3), title="Steady effort",
                        kind=TrainingWorkout.Kind.STEADY, target_distance_meters=steady),
        TrainingWorkout(plan=plan, scheduled_date=monday + timedelta(days=5), title="Long run",
                        kind=TrainingWorkout.Kind.LONG, target_distance_meters=long),
    ])
    return plan
