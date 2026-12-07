# coco-mobile DOX

## Purpose
- `coco-mobile` is the Expo/React Native mobile client for LAN and device testing.

## Ownership
- Owns mobile app source, Expo configuration, generated native Android project files, and local mobile build scripts.

## Local Contracts
- Android build pitfalls and commands are documented in `ANDROID_BUILD_NOTES.md`.
- Keep local LAN testing pointed at the backend through `EXPO_PUBLIC_COCO_BACKEND_URL` in `.env`.
- LAN HTTP backend requires `EXPO_PUBLIC_COCO_ALLOW_CLEARTEXT=true`; production builds must use HTTPS and leave cleartext disabled through `app.config.ts`.
- Prefer Metro/dev-client workflows for day-to-day JS/TS testing; avoid full native rebuilds unless native dependencies, Expo config, or Android project files change.
- Do not run `expo prebuild --clean` casually; it invalidates native project state and can force slow Gradle/NDK rebuilds.
- Existing-session text and voice continuation should use backend NDJSON streaming so story text appears sentence by sentence and sentence TTS is queued; result adjustment remains non-streaming unless explicitly changed. A `story` event of type `reset` means the backend discarded a failed upstream attempt: clear the streaming card and stop/discard queued sentence audio before applying later events.
- Photo-assisted story creation uses `expo-image-picker` to upload an image first, then passes the returned image message id with the next text or voice continuation so backend vision can combine the photo and child input.
- AI upstream settings in the mobile settings UI are backend account settings, not local-only preferences; choosing OpenAI/Anthropic with blank URL/key/model must leave backend defaults in effect.
- Story segment “点心” likes are backend account state: chat cards toggle `/generated-items/:id/like`, and the “我的点心” drawer entry reads `/likes`.
- `App.tsx` only assembles: screen/drawer/banner state plus wiring. Business state lives in `src/hooks/` (`useAuthSession`, `useContexts`, `useAccountSettings`, `useStoryPlayback`, `useStoryCreation`, `useLikedItems`, `useParentInsights`); header and drawer live in `src/components/app-shell.tsx`. Add new feature state as a hook, not inline in `App.tsx`.
- Session reset is forwarded through a late-bound ref in `App.tsx` (`sessionResetRef`) because `useAuthSession` must exist before the hooks that consume `authorizedJson`; new hooks with per-user state must expose a reset and be added there.

## Work Guidance
- Fastest JS/UI loop: `npm run start:lan` for Expo Go when native modules permit.
- Dev-client loop after one APK install: `npm run start:dev-client`; rebuild only after native/config changes.
- For a phone build that must open normally without Metro, use `npm run android:build-installable` then `npm run android:install-installable`.
- Do not use ordinary debug/dev APKs for standalone testing; React Native debug builds try Metro at `localhost:8081`.
- Build only `:app:assembleRelease` for installable APKs; do not run root `assembleRelease`, which can trigger unneeded Expo/RN library annotation/lint publishing tasks.
- Keep `ANDROID_BUILD_NOTES.md` current whenever Android build commands, SDK assumptions, local Maven cache requirements, or known Gradle workarounds change.
- Android builds target `arm64-v8a` for the connected phone to avoid unnecessary x86/armeabi native work.
- Use `react-native-safe-area-context` for app-level status bar and navigation bar safe-area handling; avoid hard-coded fullscreen offsets for the chat shell.

## Verification
- Run `npx expo-doctor` after dependency or Expo SDK changes.
- Run `npx tsc --noEmit` after TypeScript UI or client API changes.
- For installable phone verification, run `npm run android:build-installable`, install `android/app/build/outputs/apk/release/app-release.apk`, and confirm the app opens without `localhost:8081` or Metro.

## Child DOX Index
