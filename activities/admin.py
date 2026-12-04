from django.contrib import admin
from .models import Activity, ActivityPause, GPSPoint


class GPSPointInline(admin.TabularInline):
    model = GPSPoint
    extra = 0
    readonly_fields = ["sampled_at", "latitude", "longitude", "accuracy_m"]
    can_delete = False


@admin.register(Activity)
class ActivityAdmin(admin.ModelAdmin):
    list_display = ["title", "owner", "status", "started_at", "distance_meters", "privacy"]
    list_filter = ["status", "privacy"]
    search_fields = ["title", "owner__username"]
    inlines = [GPSPointInline]

admin.site.register(ActivityPause)
