# Android build notes

## What to build for phone testing

For a phone APK that opens normally without Metro, build only the app release variant:

```powershell
cd D:\code\coco\coco-mobile
npm run android:build-installable
npm run android:install-installable
```

The expected APK is:

```text
D:\code\coco\coco-mobile\android\app\build\outputs\apk\release\app-release.apk
```

This package uses the debug keystore configured in `android/app/build.gradle`, but it runs with release/standalone React Native behavior: the JS bundle is embedded and the app does not try `localhost:8081`.

## Do not use debug APK for standalone phone testing

Avoid installing the normal React Native debug/dev APK when the requirement is "install and use normally".

Symptoms of the wrong package:

- red screen: `Unable to load script`
- banner/status: `Loading from localhost:8081...`
- app requires `npx expo start`, Metro, or `adb reverse tcp:8081 tcp:8081`

Reason: React Native debug builds enable DevSupport and load JavaScript from Metro. `localhost:8081` is the Metro JS server, not the backend URL.

Use debug/Metro only for JS development:

```powershell
npm run start:dev-client
npm run android:build-dev-metro
npm run android:install-dev-metro
```

## Critical Gradle rule

Do **not** run the root task for installable APKs:

```powershell
# Avoid for this project when all you need is the app APK
cd android
.\gradlew.bat assembleRelease
```

Use the app task instead:

```powershell
cd android
.\gradlew.bat --no-daemon --no-parallel --max-workers=1 --console=plain :app:assembleRelease
```

Why: root `assembleRelease` continues into Expo/RN library module release tasks after `:app:assembleRelease`. In this project those tasks can stall or fail around annotation/lint/AAR publishing work such as:

- `extractReleaseAnnotations`
- `generateReleaseLintVitalReportModel`
- `syncReleaseLibJars`
- missing `annotations_typedef_file/.../typedefs.txt`

Those library publishing tasks are not needed to install the app APK.

## Local dependency cache requirement

The build uses a local Maven mirror at:

```text
D:\code\coco\coco-mobile\.gradle-local-maven
```

It must contain both RN AAR variants for `react-android:0.83.6`:

```text
com/facebook/react/react-android/0.83.6/react-android-0.83.6-debug.aar
com/facebook/react/react-android/0.83.6/react-android-0.83.6-release.aar
```

If Gradle reports a missing `react-android-0.83.6-release.aar`, fetch it from Maven Central into that local path before rebuilding. The `.gradle-local-*` directories are local caches and are intentionally gitignored.

## Network and SDK notes

- Gradle proxy is configured in `android/gradle.properties` for `127.0.0.1:7897`.
- `198.18.0.x` addresses are from the local TUN/proxy layer, not a backend target.
- Current local SDK assumptions:
  - Android SDK: `D:\androidsdk`
  - JDK: `D:\Program Files\Android\Android Studio\jbr`
  - NDK: `28.2.13676358`
  - Build tools: `36.1.0`
- Debug/release native builds target `arm64-v8a` for the connected phone.

## Backend URL

The backend URL used by the bundled app comes from `.env` at build time:

```env
EXPO_PUBLIC_COCO_BACKEND_URL=http://192.168.31.20:3001
```

If the LAN IP changes, update `.env` and rebuild the installable APK.

## Legacy script names

`android:build-debug` and `android:install-debug` are treated as dev/Metro aliases only. Do not use them when the user asks for a normal installable APK.

## Cleartext HTTP for LAN backend

Installable Android builds must allow cleartext traffic for local backend URLs such as `http://192.168.31.20:3001`. Keep both places in sync:

- `app.json`: `expo.android.usesCleartextTraffic = true`
- generated native manifest: `android/app/src/main/AndroidManifest.xml` application has `android:usesCleartextTraffic="true"`

If this is missing, release/standalone builds can show `Network request failed` even when the backend is healthy and reachable from `adb shell`.

## Slow release rebuild causes

Even when only TypeScript/React UI changes are made, a standalone release APK rebuild still runs `:app:createBundleReleaseJsAndAssets`, starts Metro, embeds `index.android.bundle`, then continues through resource processing, dex merge, native/CMake checks, and `:app:packageRelease`.

If Metro prints:

```text
Bundler cache is empty, rebuilding (this may take a minute)
```

expect the JS bundling step to take noticeably longer. This is normal for the installable release path and is separate from backend connectivity.

Use the documented local toolchain when launching Gradle from a fresh shell:

```powershell
$env:JAVA_HOME = 'D:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME = 'D:\androidsdk'
$env:ANDROID_SDK_ROOT = 'D:\androidsdk'
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"
```

The current installable release build completed successfully but took about 11m30s because Gradle rebuilt Expo/RN Kotlin plugin tasks, Metro had an empty bundler cache, and the package path still ran native/CMake/package tasks.

## Voice recognition quality

For usable Chinese transcription, keep mobile recording on `RecordingPresets.HIGH_QUALITY`. On Android, `LOW_QUALITY` uses 3gp/amr_nb and produced very small files around 9-16 KB in local tests, which hurt Whisper accuracy.

Backend transcription is API-only. Production builds should point `EXPO_PUBLIC_COCO_BACKEND_URL` at the public HTTPS backend domain; no Whisper model, Python process, or ffmpeg runtime is required on the backend host.

For local LAN builds, set `EXPO_PUBLIC_COCO_ALLOW_CLEARTEXT=true`. Production builds must use HTTPS and set it to `false`; `app.config.ts` then keeps Android cleartext traffic disabled.
