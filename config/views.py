from django.http import JsonResponse


def api_root(request):
    """Give a useful response when a developer opens the backend root URL."""
    return JsonResponse(
        {
            'service': 'Smart RT API',
            'status': 'running',
            'health': '/api/health/',
            'admin': '/admin/',
            'message': 'Open the frontend app to use Smart RT. The API health endpoint checks database connectivity.',
        }
    )
