# Smart RT Mobile App

The mobile app is built with Create React App and packaged for Android with Capacitor. It reuses the Smart RT screens and Django API. The Android shell uses Capacitor's native geolocation plugin for foreground GPS recording. It is a debug APK for installation/testing, not a Play Store release-signed APK. The backend must still be reachable for sign-in and saving runs.

## Prerequisites for building the APK

- Node.js 24+ and npm.
- Android Studio 2025.2.1 or newer, with an Android SDK (API 26 or newer) installed. Android Studio provides the required JDK.
- MySQL and the Django backend configured in the project root.

Install dependencies and create the Android wrapper once:

~~~powershell
cd C:\Users\damer\smartRT\mobile
npm install
npm run build
npx cap add android
~~~

## Build a debug APK for your phone

The APK needs an API URL that the phone can reach. Find the laptop's current Wi-Fi IPv4 address with `ipconfig`. Start Django from the project root, allowing that IP and listening on the LAN:

~~~powershell
cd C:\Users\damer\smartRT
.\smart\Scripts\Activate.ps1
$env:DJANGO_ALLOWED_HOSTS = "localhost,127.0.0.1,<LAPTOP-IP>"
python manage.py runserver 0.0.0.0:8000
~~~

Allow Python through Windows Firewall on Private networks if prompted. Then, in another PowerShell window:

~~~powershell
cd C:\Users\damer\smartRT\mobile
$env:REACT_APP_API_BASE_URL = "http://<LAPTOP-IP>:8000/api"
npm run android:apk
~~~

Replace `<LAPTOP-IP>` with the current address, without angle brackets. The APK is copied to `mobile\SmartRT-debug.apk`; Gradle also retains its standard output at `android\app\build\outputs\apk\debug\app-debug.apk`. If the laptop's IP changes, rebuild with the new API URL.

The debug build temporarily allows HTTP for local Wi-Fi testing. That setting is only for the debug APK. Use an HTTPS API URL for a release build and keep cleartext traffic disabled. Do not use this debug APK for public distribution.

Transfer `SmartRT-debug.apk` to the Android phone and open it to install. If you use USB debugging and Android SDK platform tools, you can instead run:

~~~powershell
adb install -r .\SmartRT-debug.apk
~~~

Keep the phone and laptop on the same Wi-Fi. Enable Location on the phone and grant Smart RT precise location access. GPS recording currently runs while the app is open; background recording and smartwatch/heart-rate integration are not implemented yet.

## Run the mobile web version

To run the PWA in a phone browser instead of installing the APK:

~~~powershell
cd C:\Users\damer\smartRT\mobile
$env:HOST = "0.0.0.0"
npm start
~~~

Open the Network URL printed by CRA. Browser GPS on a phone requires HTTPS; a plain Wi-Fi HTTP address may load the PWA but block geolocation.

## Features

- Sign-in and registration with existing Smart RT accounts.
- Training summaries, weekly plans, and editable workouts.
- Foreground GPS run tracking, pause/resume, route maps, and saved activity history.
- Daily self-reported wellness check-ins and breathing sessions.
- Profile, units, privacy, weekly goal, and sign-out.

Social feed, follows, clubs, challenges, heart-rate collection, and smartwatch support are not included in the current backend/app.
