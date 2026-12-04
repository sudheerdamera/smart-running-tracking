from unittest.mock import patch
from django.db.utils import OperationalError
from rest_framework.test import APITestCase

class HealthEndpointTests(APITestCase):
    def test_health_reports_database_connection(self):
        response = self.client.get('/api/health/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'status': 'ok', 'database': 'ok'})

    @patch('healthcheck.views.connections')
    def test_health_reports_database_failure(self, connections):
        connections.__getitem__.return_value.ensure_connection.side_effect = OperationalError('database unavailable')
        response = self.client.get('/api/health/')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {'status': 'unavailable', 'database': 'unavailable'})
