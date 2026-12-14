# Research: Android SMS-to-ledger first milestone

All versions checked on 2026-12-11 against the npm registry, Maven Central, Google Maven and
official docs.

## Expo SDK and toolchain

- **Decision**: Expo SDK 58 (`expo` 58.1.2), React Native 0.88.2, React 19.3.0, TypeScript ~6.0.3,
  `@types/react` ~19.3.0 — the set pinned by `expo-template-blank-typescript@sdk-58` and the
  `bundledNativeModules.json` of `expo@58.1.2`.
- **Rationale**: Confirmed decision (Expo SDK 58). `expo@58.1.2` requires Node `^22.13.0 || ^24.3.0
  || ...`; Node 22.16 is installed.
- **Alternatives**: SDK 59 exists as `next`; not used (unconfirmed, pre-release).

## Package manager

- **Decision**: pnpm 10.34.10 (`latest-10` tag) via `packageManager`, `nodeLinker: hoisted`.
- **Rationale**: Expo docs: pnpm supported, isolated installs supported from SDK 54, hoisting
  remains the documented safe option; hoisted avoids Gradle/CMake resolution surprises with local
  modules on Windows. pnpm 12 is the newest major but has no Expo-specific guidance yet.
- **Alternatives**: isolated linker (revisit after first green Android CI).

## Encrypted database

- **Decision**: `net.zetetic:sqlcipher-android:4.21.0` + `androidx.sqlite:sqlite:2.7.0`.
- **Checks**: AAR `minSdkVersion` 23 (≤ 26); native libraries for arm64-v8a, armeabi-v7a, x86,
  x86_64; arm64 `LOAD` segments aligned to 0x4000 (16 KB pages, required by Play for API 35+
  targets). License: SQLCipher Community Edition (BSD-style, zetetic.net/sqlcipher/license).
- **Raw key**: 32 random bytes passed as `x'<hex>'`, so no KDF runs on each open.

## Background work

- **Decision**: `androidx.work:work-runtime-ktx:2.12.0`, one unique expedited work chain
  (`APPEND_OR_REPLACE`) plus a 15-minute periodic sweep.
- **Checks**: AAR `minSdkVersion` 24. Expedited work below API 31 runs as a foreground service, so
  the worker implements `getForegroundInfo()` with a notification that has no amount or name.
- WorkManager is not Direct Boot aware: the receiver never enqueues before first unlock. The
  first-unlock sweep is triggered by `BOOT_COMPLETED` (exempt from implicit-broadcast limits and
  sent once credential storage is unlocked) with `ACTION_USER_UNLOCKED` also registered; the master
  document names `ACTION_USER_UNLOCKED`, which is not on the manifest-receiver exemption list.

## Standalone Hermes parser host

- **Decision**: C++ JSI host linking `hermes-engine::hermesvm` and `ReactAndroid::jsi` through
  React Native's prefab packages (the same targets RN 0.88 uses in
  `ReactAndroid/src/main/jni/react/runtime/hermes/jni/CMakeLists.txt`). One runtime per batch,
  evaluating the ES2020 parser bundle shipped as an asset, then calling `__instashotParse(json)`.
- **Rationale**: Confirmed decision; Hermes is already in the APK.
- **Open (F06)**: bytecode precompilation, Android 8 start-time and memory budget, parity CI job.
- **Fallback (documented, not built)**: embedded QuickJS.

## SMS reception

- Manifest receiver for `android.provider.Telephony.SMS_RECEIVED`, `android:permission=
  "android.permission.BROADCAST_SMS"`, `directBootAware="true"`; `Telephony.Sms.Intents.
  getMessagesFromIntent` returns all parts of a multipart SMS, joined in order.
- Delivery key = SHA-256(sender ‖ timestamp from the SMS PDU ‖ SHA-256(body)).
- Emulator injection: the emulator console `sms send <number> <text>` delivers through the real
  telephony path. The console takes a phone number, so development builds add a numeric demo
  sender (`15550001001`) to the Banque Misr rule pack through a debug-only overlay asset.

## Sealing

- RSA-2048 key pair in Android Keystore (`PURPOSE_DECRYPT`, OAEP, digest SHA-256, MGF1-SHA1 — the
  combination Keystore supports on API 26), no user-authentication flag. The public key is copied
  to device-protected storage so the receiver can seal before first unlock.
- Record format `IS1 | u16 wrappedKeyLen | wrappedKey | 12-byte IV | AES-256-GCM(ciphertext+tag)`,
  AAD = delivery key. Written to a temp file, fsynced, then renamed.

## Database key

- 32 random bytes wrapped with a Keystore AES-256-GCM key (no user authentication), stored in
  credential-encrypted storage. Usable after first unlock. Security level detected through
  `KeyInfo.isInsideSecureHardware()` (API 26–30) / `securityLevel` (API 31+).

## RTL and strings

- `expo-localization` ~58.0.5 config plugin with `forcesRTL: true` (Expo localization guide).
  Arabic is the default string set; English set must have identical keys (tested).

## Tests without extra dependencies

- Pure TS packages: `node --experimental-strip-types --test` (Node 22.16) instead of adding a test
  framework.
- App: `jest-expo` ~58.0.16 (Expo's preset for SDK 58) and `@testing-library/react-native`.

## Things this machine cannot check yet

- No JDK, Android SDK or emulator was installed at planning time: Gradle build, JVM unit tests,
  instrumented tests and the emulator demo are pending until Android Studio is installed.
