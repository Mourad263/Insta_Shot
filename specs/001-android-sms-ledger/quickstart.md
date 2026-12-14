# Quickstart: validate the milestone

## Prerequisites

- Node.js 22.13+ and pnpm 10.34.10 (`npm i -g pnpm@10.34.10`)
- Android Studio with SDK Platform 36, platform-tools, emulator and one API 26+ Google APIs image;
  `ANDROID_HOME` set and `platform-tools` on `PATH`

## Checks that need no device

```powershell
pnpm install
pnpm typecheck
pnpm lint
pnpm test          # parser-core, bank-rules fixtures, contracts, app Home screen tests
pnpm check:privacy # log scan + release isolation
```

Expected: all pass; fixture run reports 1 incoming (30000 piasters), 2 excluded, 2 review.

## Android build and JVM tests

```powershell
pnpm --filter @instashot/mobile android        # expo run:android: builds, installs, starts Metro
cd apps/mobile/android; .\gradlew testDebugUnitTest; cd ../../..
```

## Emulator demo (synthetic SMS through the real receive path)

```powershell
node tools/emulator-demo.mjs            # setup, lock, send set, replay, check, screenshot
node tools/emulator-demo.mjs --empty    # clear app data, open, screenshot the real empty state
```

Expected demo output: `confirmed=1 … today_total_piasters=30000` after the first send and after
the replay; `review=2` after the unknown-suffix and joined messages; screenshot in
`artifacts/home-demo.png`.

## Instrumented tests (emulator running)

```powershell
cd apps/mobile/android; .\gradlew connectedDebugAndroidTest
```

## Not covered by the emulator

A real Banque Misr SMS on a locked physical phone (alphanumeric sender, OEM battery managers,
real Direct Boot) must be checked on hardware and recorded in the release risk register.
