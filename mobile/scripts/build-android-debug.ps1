$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($env:REACT_APP_API_BASE_URL)) {
  throw 'Set REACT_APP_API_BASE_URL to the reachable Django API before building the APK, for example http://192.168.0.117:8000/api.'
}

$root = Split-Path -Parent $PSScriptRoot
$configPath = Join-Path $root 'capacitor.config.json'
$debugConfigPath = Join-Path $root 'capacitor.config.debug.json'
$androidPath = Join-Path $root 'android'
$apkPath = Join-Path $androidPath 'app\build\outputs\apk\debug\app-debug.apk'
$outputApk = Join-Path $root 'SmartRT-debug.apk'
$originalConfig = [System.IO.File]::ReadAllText($configPath)
$syncSucceeded = $false

if (-not (Test-Path -LiteralPath (Join-Path $androidPath 'gradlew.bat'))) {
  throw 'Android project is missing. Run npx cap add android once before building.'
}

Push-Location $root
try {
  Copy-Item -LiteralPath $debugConfigPath -Destination $configPath -Force

  npm run build
  if ($LASTEXITCODE -ne 0) { throw 'CRA production build failed.' }

  npx cap sync android
  if ($LASTEXITCODE -ne 0) { throw 'Capacitor Android sync failed.' }
  $syncSucceeded = $true

  Push-Location $androidPath
  try {
    .\gradlew.bat assembleDebug
    if ($LASTEXITCODE -ne 0) { throw 'Gradle debug APK build failed.' }
  }
  finally {
    Pop-Location
  }

  if (-not (Test-Path -LiteralPath $apkPath)) { throw 'Gradle completed but the APK output was not found.' }
  Copy-Item -LiteralPath $apkPath -Destination $outputApk -Force
  Write-Output "Debug APK created: $outputApk"
}
finally {
  [System.IO.File]::WriteAllText($configPath, $originalConfig, [System.Text.UTF8Encoding]::new($false))
  if ($syncSucceeded) {
    npx cap sync android
    if ($LASTEXITCODE -ne 0) { Write-Warning 'Could not restore the generated Android project to the secure production Capacitor config.' }
  }
  Pop-Location
}
