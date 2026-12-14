---
description: "Task list for the Android SMS-to-ledger first milestone"
---

# Tasks: Android SMS-to-ledger first milestone (Banque Misr)

**Input**: Design documents from `specs/001-android-sms-ledger/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Required by constitution VII — every task lists its tests. Tasks marked **(device)**
have tests that only run on an emulator or phone; they stay open until those runs pass.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Create pnpm workspace: `package.json` (packageManager pnpm@10.34.10, scripts typecheck/lint/test/check:privacy), `pnpm-workspace.yaml` (nodeLinker hoisted), `tsconfig.base.json` (strict), `.gitignore`, `.npmrc`
- [ ] T002 Create Expo SDK 58 app in `apps/mobile` with pinned versions from research.md, `app.json` (package `app.instashot`, minSdk 26, targetSdk 36, `allowBackup: false`, `forcesRTL`, dev client), `index.ts`, `App.tsx`
- [X] T003 [P] Lint config (`eslint-config-expo`, `no-console` in app source) in `apps/mobile/eslint.config.js`
- [ ] T004 [P] CI workflow `.github/workflows/ci.yml`: install, typecheck, lint, tests, privacy checks, parser bundle, Android `assembleDebug` + `testDebugUnitTest`

## Phase 2: Foundational (Blocking Prerequisites)

- [X] T005 [P] `packages/parser-core/src/normalize.ts` — Arabic letter/digit/separator/whitespace normalization; tests `normalize.test.ts`
- [X] T006 [P] `packages/parser-core/src/amount.ts` — amount string → integer piasters (Latin and Arabic-Indic, thousands and decimal separators, rejects ambiguous); tests incl. generated equivalence cases
- [X] T007 `packages/parser-core/src/types.ts` + `rulepack.ts` — rule-pack schema types and validation; tests
- [X] T008 `packages/bank-rules/rulepacks/banque-misr.json` — synthetic rule pack v`2026.12.11-synthetic.1`, `productionEnabled: false`; schema test
- [X] T009 `packages/bank-rules/fixtures/banque-misr.synthetic.json` — golden (incoming 300, Arabic-Indic variant) and negative (outgoing 42, purchase 100, unknown suffix, joined, other, non-bank sender) with expected outputs
- [ ] T010 [P] `modules/secure-keys` — Keystore RSA ingest key pair + public key copy in device storage, DB key wrap/unwrap, `Sealer` (seal/open), security level; JVM tests `SealerTest.kt` (round trip, tamper, wrong key, public key alone cannot open)
- [ ] T011 `modules/ledger` — SQLCipher open with raw key, WAL, busy timeout, migration v1 per data-model.md (`ingest_item.delivery_key` unique, `txn (bank_id, reference)` partial unique, `sms_evidence.ingest_item_id` unique); **(device)** `LedgerTest.kt` (wrong key fails, migration)
- [ ] T012 `modules/parser-host` — C++ JSI host on `hermes-engine::hermesvm`, Kotlin `ParserHost.parse(json)`, bundle + rule pack assets copied by Gradle from `packages/`; **(device)** `ParserHostParityTest.kt` runs every fixture and compares with expected outputs
- [X] T013 `packages/parser-core/src/host-entry.ts` + `scripts/bundle.mjs` — esbuild ES2020 IIFE defining `__instashotParse`; test runs the built bundle in a fresh `node:vm` context with no Node globals
- [X] T014 [P] `tools/check-logs.mjs` — fail on `android.util.Log`/`Log.` in modules (only `SafeLog` allowed) and on `console.` in app and parser source; self-test
- [ ] T015 [P] `modules/sms-capture/android/.../SafeLog.kt` — event-code-only logging

## Phase 3: User Story 1 — Locked-phone capture to ledger (P1) 🎯 MVP

**Goal**: an eligible incoming SMS is saved while locked and shown on reopen; replay is a no-op.
**Independent test**: emulator demo first send + replay → `confirmed=1 today_total_piasters=30000`.

- [X] T016 [US1] `packages/parser-core/src/classify.ts` — sender → bank, credit template match, field extraction; tests against golden fixtures
- [X] T017 [US1] `packages/parser-core/src/decide.ts` — auto-record gate (bank enabled, template, amount, tracked account by last 4, confirmed fingerprint, no signals); tests for every gate condition
- [ ] T018 [US1] `modules/sms-capture` `SmsReceiver.kt` — Direct Boot aware manifest receiver, multipart join, sender filter, delivery key, seal + fsync + rename into CE inbox (DE before unlock); JVM test `DeliveryKeyTest.kt`; **(device)** instrumented test with emulator injection
- [ ] T019 [US1] `InboxWorker.kt` — expedited unique work: list inbox (CE + DE), skip already committed delivery keys, open, parse via `ParserHost`, commit, delete file; `getForegroundInfo` without details; `UnlockReceiver.kt` and periodic sweep
- [ ] T020 [US1] `Ledger.commit()` — one `BEGIN IMMEDIATE`: insert-or-ignore ingest, insert txn or attach evidence on `(bank, reference)`, conflicting amount → both review, counters for ignored; **(device)** `LedgerCommitTest.kt` (same delivery twice → 1, same reference twice → 1 txn + 2 evidence, two threads at once → 1, crash before file delete → rerun 1)
- [ ] T021 [US1] Ledger `getHomeSummary()` with Africa/Cairo day bounds; **(device)** test for totals excluding review

## Phase 4: User Story 2 — Exclusions and review (P1)

- [X] T022 [US2] Exclusion templates (outgoing, card purchase) → `ignore` with no text; unknown incoming structure → `unknown_incoming` review with empty amount and reason; joined → `multiple_messages`; tests from negative fixtures
- [ ] T023 [US2] Ledger stores ignored deliveries without body and increments counters once per delivery key; **(device)** test

## Phase 5: User Story 3 — Honest Home screen and capture status (P2)

- [X] T024 [P] [US3] `apps/mobile/src/i18n/{ar,en,index}.ts` — Arabic default, English parity; test keys identical
- [X] T025 [P] [US3] `apps/mobile/src/home/format.ts` — piasters → Arabic display with Arabic-Indic digits, Cairo time; tests
- [ ] T026 [US3] `apps/mobile/src/native/*` typed wrappers + `useHomeData.ts` (load on focus, app-open sweep, `onLedgerChanged`)
- [X] T027 [US3] `HomeScreen.tsx`, `CaptureStatusCard.tsx` (status from permission + setup + bank enabled), `SmsDisclosure.tsx`; tests: empty state, populated state, each status, RTL direction
- [ ] T028 [US3] Expo modules `InstaShotLedger`, `InstaShotSmsCapture` (contracts/native-modules.md)

## Phase 6: User Story 4 — First-message confirmation (P2)

- [ ] T029 [US4] `AccountSetupScreen.tsx` (4 digits only) + `addTrackedAccount`; tests for validation
- [ ] T030 [US4] `confirmFirstMessage(txnId)` in ledger + review card action on Home; **(device)** test only `fingerprint_unconfirmed`-only items are confirmable

## Phase 7: User Story 5 — Emulator demo and release isolation (P3)

- [ ] T031 [US5] Debug-only `DemoControlReceiver.kt` + `src/debug/AndroidManifest.xml` + `src/debug/assets/rulepack-dev-overlay.json` (demo sender, dev bank enablement)
- [ ] T032 [US5] `tools/emulator-demo.mjs` — emulator console SMS (UTF-8 over the console socket with auth token), optional lock with PIN, send set, replay, status, unlock, launch, screenshot; `--empty` mode
- [X] T033 [US5] `tools/check-release-isolation.mjs` — demo sender, demo actions and overlay appear only under `src/debug`; no sample-transaction insert path; self-test

## Phase 8: Polish & Cross-Cutting

- [X] T034 [P] `packages/contracts/src/ocr.ts` — `OcrEngine`, `OcrInput`, `OcrResult` types mirroring docs/OCR_CONTRACT.md (no engine, no provider); type test
- [ ] T035 Update `docs/MASTER_PROJECT_DOCUMENT.md` only if a decision changed (none expected); record milestone status and risk-register notes in the handoff
- [ ] T036 Run quickstart.md end to end on an emulator; capture Home screenshots **(device)**

## Status on 2026-12-11 (end of implementation session)

- Checked tasks: code written and their automated tests ran and passed on this machine.
- Open tasks: code written but their tests have not run yet. Gradle compile, JVM unit tests
  (T010, T012, T018, part of T019), instrumented tests (T011, T012, T020, T021, T023, T030) and the
  emulator demo (T032, T036) need Android Studio (JDK 17, SDK 36, NDK), which was not installed.
  T002/T004/T015/T019/T026/T028/T029/T031 also wait for that first native build. T035: no decision
  changed; the Android first-message confirmation simplification is recorded in spec.md Assumptions.

## Dependencies & Execution Order

- Setup (T001–T004) → Foundational (T005–T015) → US1 (T016–T021) → US2 (T022–T023) can follow
  immediately (same parser files) → US3/US4 UI (T024–T030) can start after T028 contracts are
  stubbed → US5 (T031–T033) after US1 → Polish.
- Parallel: T005/T006/T010/T014/T015; T024/T025; T034 any time.

## Implementation Strategy

MVP = Phases 1–4 + T027/T028 (a Home screen that shows the ledger). Then US4, US5, polish. Device
tests are written with their tasks and run as soon as an emulator is available.
