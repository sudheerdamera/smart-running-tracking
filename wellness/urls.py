from django.urls import path
from .views import BreathingSessionListCreateView, CheckInListCreateView, WellnessTrendView

urlpatterns = [
    path("wellness/check-ins/", CheckInListCreateView.as_view(), name="wellness-checkins"),
    path("wellness/breathing-sessions/", BreathingSessionListCreateView.as_view(), name="breathing-sessions"),
    path("wellness/trends/", WellnessTrendView.as_view(), name="wellness-trends"),
]
