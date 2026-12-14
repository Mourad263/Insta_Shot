# Implementation Plan: Android SMS-to-ledger first milestone (Banque Misr)

**Branch**: `001-android-sms-ledger` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-android-sms-ledger/spec.md`

## Summary

Build the shortest production-grade Android path from a received Banque Misr SMS to an Arabic
Home screen total. A Direct Boot aware manifest receiver seals bank messages (RSA-OAEP + AES-GCM)
into an inbox file before any other work; an expedited WorkManager worker opens the record with a
Keystore key, runs the shared TypeScript parser in a standalone Hermes runtime (no React Native),
and commits the result to a SQLCipher ledger in one `BEGIN IMMEDIATE` transaction keyed by
delivery key and `(bank, reference)`. The React Native Home screen reads the ledger through a
local Expo module. Development builds add a demo sender and demo setup hook from the `debug`
source set only, so emulator SMS injection exercises the real receive path while release builds
cannot create sample transactions.

## Technical Context

**Language/Version**: TypeScript ~6.0.3 (strict) on Node.js 22 LTS (≥22.13); Kotlin (version
supplied by the Expo SDK 58 / RN 0.88.2 Gradle toolchain); C++20 for the JSI parser host.

**Primary Dependencies**: Expo SDK 58 (`expo` 58.1.2, `react-native` 0.88.2, `react` 19.3.0,
`expo-dev-client` ~58.0.22, `expo-build-properties` ~58.0.12, `expo-localization` ~58.0.5,
`expo-status-bar` ~58.0.6, `react-native-safe-area-context` ~5.11.1); Android:
`net.zetetic:sqlcipher-android` 4.21.0, `androidx.sqlite:sqlite` 2.7.0,
`androidx.work:work-runtime-ktx` 2.12.0, Hermes via React Native's `hermes-engine` prefab;
build: `esbuild` 0.28.2 (parser bundle). See [research.md](research.md) for the checks.

**Storage**: SQLCipher database owned by the native `ledger` module (credential-encrypted app
storage, WAL, busy timeout); sealed inbox files in credential-encrypted storage, or
device-encrypted storage before first unlock.

**Testing**: `node:test` for pure TypeScript packages (no extra dependency); `jest-expo` +
`@testing-library/react-native` for the Home screen; JUnit (JVM) for sealing, delivery keys and
rule-pack loading; Android instrumented tests for the ledger (SQLCipher), Hermes parity and the
receiver-to-ledger path; `tools/` scripts for the log scan and release-isolation check.

**Target Platform**: Android 8.0 (API 26) to current, target API 36. iOS is not built in this
milestone.

**Project Type**: Mobile app in a pnpm monorepo (app + local Expo modules + shared packages).

**Performance Goals**: Locked-phone message to committed transaction within 10 s (SC-003).

**Constraints**: Financial data never leaves the device; no network calls added; no SMS text,
names, references, account digits or amounts in logs; no NotificationListenerService; no Expo Go.

**Scale/Scope**: One bank (Banque Misr), one approved incoming template, two exclusion templates,
one tracked account, Home and setup screens.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Status |
| --- | --- | --- |
| I Local-first | Ledger and inbox on device only; no network module added; backup disabled | Pass |
| II Never fabricate | Review items from unmatched structure keep amount empty with a reason; no balance logic | Pass |
| III Correct totals | Auto-record gate = bank enabled + template + amount + tracked account + confirmed fingerprint + no signal; totals sum `confirmed` only | Pass |
| IV Idempotent | Unique delivery key, partial unique `(bank, reference)`, single `BEGIN IMMEDIATE` commit, insert-or-ignore | Pass |
| V Durable capture | Receiver seals and fsyncs before enqueueing; inbox file deleted only after commit | Pass |
| VI Trust levels | `bank_sms` on auto-record; `user_verified` only after merchant confirmation | Pass |
| VII Tests | Every task lists its tests; device-only tests are written now and run when an emulator exists (reported as pending, not passed) | Pass with pending device runs |
| VIII Store compliance | Manifest receiver with RECEIVE_SMS only; prominent disclosure; SMS module isolated in `sms-capture` | Pass |
| IX Telemetry | `SafeLog` accepts event codes only; CI log scan forbids raw `android.util.Log` and `console.*` in capture paths | Pass |
| X Simplicity / deps | Each dependency checked in research.md; pinned exactly; `node:test` instead of a test framework for packages | Pass |
| XI Arabic-first | Forced RTL, Arabic default strings, English set present, Arabic-Indic digits parsed | Pass |
| Workflow 1 (one feature per F-id) | Deviation: one milestone spec spanning F00–F10 slices, requested by the owner; coverage table in spec.md | Justified below |

Re-check after Phase 1 design: unchanged, all pass.

## Project Structure

### Documentation (this feature)

```text
specs/001-android-sms-ledger/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── parser-io.md        # parser host input/output JSON
│   └── native-modules.md   # JS ↔ native module API, debug-only demo hook
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/mobile/                     Expo app (SDK 58 development build)
  app.json, App.tsx, index.ts
  src/i18n/ (ar.ts, en.ts, index.ts)
  src/home/ (HomeScreen.tsx, CaptureStatusCard.tsx, format.ts, useHomeData.ts)
  src/setup/ (AccountSetupScreen.tsx, SmsDisclosure.tsx)
  src/native/ (typed wrappers over the local modules)
  __tests__/
modules/
  secure-keys/   Kotlin: Keystore keys, DB key wrapping, sealing (RSA-OAEP + AES-GCM)
  ledger/        Kotlin: SQLCipher schema, migrations, commit API, Home queries
  parser-host/   Kotlin + C++: standalone Hermes runtime running the parser bundle
  sms-capture/   Kotlin: receiver, inbox, worker, sweeps, status; debug-only demo hook
packages/
  parser-core/   pure TS parser + decision; esbuild host bundle
  bank-rules/    Banque Misr rule pack + synthetic fixtures (golden and negative)
  contracts/     OcrEngine contract types (kept for F11/F15; no engine code)
tools/
  emulator-demo.mjs, check-logs.mjs, check-release-isolation.mjs
.github/workflows/ci.yml
```

**Structure Decision**: The repository layout from CLAUDE.md, limited to the directories this
milestone needs. `apps/api`, `intent-capture` and `test-corpus` are created by their features.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| One spec spanning slices of F00, F01, F02, F05, F06, F07, F09, F10 | Owner asked for one runnable end-to-end Android feature first | Strict F-id order delivers nothing runnable until F07, weeks later |
| C++ JSI host for standalone Hermes | Confirmed decision: parser runs in standalone Hermes in background hosts | Headless JS starts React Native (forbidden by the master doc); QuickJS is the documented fallback only if Hermes proves unstable |
