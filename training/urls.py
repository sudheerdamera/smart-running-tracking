from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import CurrentPlanView, GeneratePlanView, TrainingWorkoutViewSet

router = DefaultRouter()
router.register("training/workouts", TrainingWorkoutViewSet, basename="training-workout")
urlpatterns = [
    path("training/plan/current/", CurrentPlanView.as_view(), name="training-plan-current"),
    path("training/plan/generate/", GeneratePlanView.as_view(), name="training-plan-generate"),
    path("", include(router.urls)),
]
