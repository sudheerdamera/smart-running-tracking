from django.contrib.auth import get_user_model
from datetime import timedelta
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken
from rest_framework.test import APITestCase

User = get_user_model()


class AccountApiTests(APITestCase):
    def test_registration_creates_profile_and_does_not_return_password(self):
        response = self.client.post("/api/auth/register/", {
            "username": "runner_one", "email": "runner@example.com",
            "password": "SunriseTrail!47", "display_name": "Runner One",
        }, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertNotIn("password", response.data)
        user = User.objects.get(username="runner_one")
        self.assertTrue(user.check_password("SunriseTrail!47"))
        self.assertEqual(user.athlete_profile.display_name, "Runner One")

    def test_login_returns_short_lived_api_tokens(self):
        User.objects.create_user(username="runner_two", email="two@example.com", password="SunriseTrail!47")
        response = self.client.post("/api/auth/token/", {
            "username": "runner_two", "password": "SunriseTrail!47",
        }, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

    def test_profile_requires_authentication(self):
        response = self.client.get("/api/me/")
        self.assertEqual(response.status_code, 401)

    def test_profile_returns_for_valid_access_token(self):
        user = User.objects.create_user(username="runner_three", email="three@example.com", password="SunriseTrail!47")
        login = self.client.post("/api/auth/token/", {
            "username": "runner_three", "password": "SunriseTrail!47",
        }, format="json")
        self.assertEqual(login.status_code, 200)
        access = login.data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        response = self.client.get("/api/me/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["username"], "runner_three")
        self.assertEqual(response.data["email"], "three@example.com")

    def test_profile_rejects_expired_access_token(self):
        user = User.objects.create_user(username="runner_four", email="four@example.com", password="SunriseTrail!47")
        access = AccessToken.for_user(user)
        access.set_exp(lifetime=timedelta(seconds=-1))
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        response = self.client.get("/api/me/")

        self.assertEqual(response.status_code, 401)

    def test_refresh_rotates_tokens_and_new_access_authenticates(self):
        user = User.objects.create_user(username="runner_five", email="five@example.com", password="SunriseTrail!47")
        refresh = str(RefreshToken.for_user(user))

        response = self.client.post("/api/auth/token/refresh/", {"refresh": refresh}, format="json")

        self.assertEqual(response.status_code, 200)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        self.assertEqual(self.client.get("/api/me/").status_code, 200)

        reused = self.client.post("/api/auth/token/refresh/", {"refresh": refresh}, format="json")
        self.assertEqual(reused.status_code, 401)
