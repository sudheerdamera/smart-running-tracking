# Smart RT

Smart RT is a running and wellness platform. The current web MVP supports secure accounts, private GPS runs, performance summaries, self-reported wellness check-ins, guided breathing history, and adjustable weekly training plans.

## Run the backend

From the project root in PowerShell:

First complete [Configure MySQL](#configure-mysql), including creating the database and filling in the password in `.env`.

```powershell
.\smart\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py check
python manage.py test
python manage.py runserver
```

The backend root `http://127.0.0.1:8000/` returns service information. Check the API and database at `GET http://127.0.0.1:8000/api/health/`.

## Configure MySQL

MySQL 8.0 or newer is the default database. Start the MySQL Server service, then open a terminal and create a database and a dedicated local user:

```powershell
mysql -u root -p
```

At the MySQL prompt, run these statements, replacing the example password with your own:

```sql
CREATE DATABASE smart_rt CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'smart_rt_user'@'127.0.0.1' IDENTIFIED BY 'choose-a-strong-password';
GRANT ALL PRIVILEGES ON smart_rt.* TO 'smart_rt_user'@'127.0.0.1';
EXIT;
```

Copy `.env.example` to `.env` in the project root and set `DB_PASSWORD` to the password you chose. Django loads `.env` automatically; `.env` is ignored by Git. Then install dependencies and create the tables:

```powershell
Copy-Item .env.example .env
notepad .env
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py check
```

The MySQL database settings can also be overridden with process environment variables. Set `DB_ENGINE=sqlite` only if you intentionally want the old local SQLite database. To retain records already stored in `db.sqlite3`, export them before switching and import after MySQL migrations:

```powershell
$env:DB_ENGINE = "sqlite"
python manage.py dumpdata --natural-foreign --natural-primary --exclude contenttypes --exclude auth.permission --indent 2 --output smart-rt-data.json
Remove-Item Env:DB_ENGINE
python manage.py migrate
python manage.py loaddata smart-rt-data.json
```

Keep the export file private and delete it after confirming the import.


## Run the web app

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal (usually `http://localhost:5173`). The Vite development proxy sends `/api` requests to Django on port 8000. Browser GPS requires a secure context; localhost is supported by modern browsers.

### Test from a phone on the same Wi-Fi

This opens the existing mobile-responsive web app in your phone's browser; it does not install a native Android/iOS app. Keep both development servers running on the laptop.

1. Find the laptop's Wi-Fi IPv4 address with `ipconfig` (for example, `192.168.1.25`).
2. In the backend PowerShell window, allow that address and bind Django to the network:

   ```powershell
   $env:DJANGO_ALLOWED_HOSTS = "localhost,127.0.0.1,<LAPTOP-IP>"
   python manage.py runserver 0.0.0.0:8000
   ```

   Replace `<LAPTOP-IP>` with the actual IPv4 address, without angle brackets.
3. In the frontend terminal, run `npm run dev -- --host 0.0.0.0`.
4. On the phone, open `http://<LAPTOP-IP>:5173` while connected to the same Wi-Fi.

If the page does not load, allow Python/Node on Windows' Private network firewall prompt and check that the phone is not on a guest Wi-Fi network. GPS recording in mobile browsers generally requires HTTPS; localhost is treated as secure, but a LAN HTTP address may not be. Use this setup to test the layout and account flows; GPS testing may need an HTTPS tunnel or a deployed HTTPS test site.

## Mobile app

The CRA mobile app lives in [mobile](mobile/README.md). It can run as a phone-browser PWA or be packaged as a native Android debug APK with Capacitor. The Android wrapper uses native foreground geolocation; API accounts and saved data still come from Django/MySQL.

## Product features

- Create an account and sign in with short-lived access tokens and rotating refresh tokens.
- Set display name, metric/imperial units, privacy preference, and weekly distance goal.
- Record a run with browser GPS; pause, resume, finish, and reopen an in-progress session.
- Review route maps, activity history, distance, elapsed/moving time, pace, and persisted weekly summaries.
- Save one daily self-reported energy, sleep quality, fatigue, and soreness check-in.
- Follow guided box, even-flow, and longer-exhale breathing timers; completed sessions are saved to personal history.
- Generate an editable three-run weekly plan using recent completed running history and recent self-reported recovery ratings.

Wellness ratings are personal reports, not sensor measurements or medical assessments. Ordinary browser software does not measure heart rate, blood oxygen, lung capacity, or clinical fitness. Training suggestions are adjustable guidance, not medical advice.

Activity routes and wellness data are private to their owner. GPS fixes above 50 m accuracy and implausible jumps are excluded from server-calculated route metrics. Client-supplied user IDs, distances, and pace values are not trusted. JWT access tokens expire after 15 minutes; refresh tokens rotate and expire after seven days.

## API outline

- `POST /api/auth/register/`
- `POST /api/auth/token/`, `POST /api/auth/token/refresh/`, `POST /api/auth/logout/`
- `GET/PATCH /api/me/`
- `GET/POST /api/activities/`
- `POST /api/activities/{id}/points/`, `/pause/`, `/resume/`, `/finish/`
- `GET /api/activities/{id}/`
- `GET /api/analytics/summary/?period=week|month|year|all`
- `GET/POST /api/wellness/check-ins/`, `GET /api/wellness/trends/`
- `GET/POST /api/wellness/breathing-sessions/`
- `GET /api/training/plan/current/`, `POST /api/training/plan/generate/`
- `GET/PATCH /api/training/workouts/` and `/api/training/workouts/{id}/`

Collection endpoints are paginated. Training plans and wellness resources are scoped to the authenticated user.

## Configuration

MySQL 8.0+ is the default database; SQLite remains available by setting `DB_ENGINE=sqlite`. Configure secrets and connection details in `.env` or process environment variables. Before deployment, set a random `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=false`, and production `DJANGO_ALLOWED_HOSTS`. HTTPS redirects and secure cookies are enabled when debug is off. Configure trusted CORS/CSRF origins, static files, logging, backups, and monitoring for the deployment topology.

The mobile client is the CRA application in [mobile](mobile/README.md), packaged for Android with Capacitor.

## Next product phase

Build the privacy-aware social feed, follows, reactions, clubs, and challenges. Add API schema documentation and production database/deployment checks before public release.
