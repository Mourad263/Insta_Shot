---
description: "Task list for permanent bilingual support"
---

# Tasks: Permanent bilingual support (Arabic and English)

**Input**: Design documents from `specs/002-bilingual-support/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Required by the owner and constitution VII; each story lists its tests.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [X] T001 Add pinned dependencies `i18next` 27.2.12, `react-i18next` 18.0.3, `react-native-svg` 15.16.0, `expo-file-system` 58.0.17 to apps/mobile/package.json and install
- [X] T002 Disable permanent forced RTL: `expo-localization` plugin `supportsRTL: false`, `forcesRTL: false`; declare `ar` and `en` for iOS (`CFBundleLocalizations`, development region `ar`) in apps/mobile/app.json

## Phase 2: Foundational

- [X] T003 [P] Per-feature Arabic resources in apps/mobile/src/i18n/locales/ar/{common,home,capture,review,setup,disclosure}.ts and namespace registry in apps/mobile/src/i18n/locales/index.ts
- [X] T004 [P] English resources typed to the Arabic shape in apps/mobile/src/i18n/locales/en/*.ts
- [X] T005 Typed keys via i18next `CustomTypeOptions` in apps/mobile/src/i18n/types.ts
- [X] T006 Synchronous preference store (data-model.md `Language preference.language`, `Language preference.version`) in apps/mobile/src/i18n/languageStore.ts
- [X] T007 i18n bootstrap (`initI18n`, `setLanguage`, `toggleLanguage`, `useLanguage`) in apps/mobile/src/i18n/index.ts; call `initI18n()` before `registerRootComponent` in apps/mobile/index.ts
- [X] T008 Direction and bidi helpers (`isolate`, `isolateLtr`, text alignment) in apps/mobile/src/i18n/direction.ts
- [X] T009 Localized formatters (amount, count, date, time; digits per language) in apps/mobile/src/home/format.ts

## Phase 3: User Story 1 — One-tap switch (P1) 🎯 MVP

- [X] T010 [P] [US1] SVG globe in apps/mobile/src/components/GlobeIcon.tsx
- [X] T011 [US1] Reusable `LanguageSwitch` (EN / عربي, 48×48 target, a11y label) in apps/mobile/src/components/LanguageSwitch.tsx and `AppHeader` in apps/mobile/src/components/AppHeader.tsx
- [X] T012 [US1] Root direction + header in apps/mobile/App.tsx (no remount on switch; modal root direction in apps/mobile/src/setup/SmsDisclosure.tsx)
- [X] T013 [US1] Tests: switching both ways, label/a11y, touch target, setup input preserved, disclosure stays open in apps/mobile/__tests__/languageSwitch.test.tsx

## Phase 4: User Story 2 — Remembered choice (P1)

- [X] T014 [US2] Tests: default Arabic, persistence across simulated restart (module re-import), corrupt/unknown file → Arabic, write failure tolerated in apps/mobile/__tests__/languagePersistence.test.ts

## Phase 5: User Story 3 — Every screen bilingual (P1)

- [X] T015 [US3] Migrate apps/mobile/src/home/HomeScreen.tsx and CaptureStatusCard.tsx to `useTranslation`; real a11y labels (test hooks via `testID`); bank values through `isolate*`
- [X] T016 [US3] Migrate apps/mobile/src/setup/AccountSetupScreen.tsx and SmsDisclosure.tsx; remove old apps/mobile/src/i18n/{ar,en}.ts tables
- [X] T017 [US3] Tests: every screen/state in Arabic (RTL) and English (LTR), mixed-content isolation, financial formatting in apps/mobile/__tests__/HomeScreen.test.tsx and apps/mobile/__tests__/logic.test.ts

## Phase 6: User Story 4 — Money unaffected (P1)

- [X] T018 [US4] Integrity test: switching 10 times makes no ledger/capture calls and totals unchanged (App with mocked native modules) in apps/mobile/__tests__/integrity.test.tsx
- [X] T019 [P] [US4] Parser independence: parser-core must not import i18n/UI packages in packages/parser-core/test/purity.test.ts

## Phase 7: User Story 5 — Missing translations cannot ship (P2)

- [X] T020 [US5] `tools/check-i18n.mjs` (parity, empty, placeholders) + self-tests in tools/checks.test.mjs; root script `check:i18n`
- [X] T021 [US5] ESLint `react/jsx-no-literals` for app source in apps/mobile/eslint.config.js; CI step in .github/workflows/ci.yml

## Phase 8: Polish

- [X] T022 Update spec 001 FR-001 note and quickstart references; run all checks; prebuild Android and iOS configuration; native build if tooling present

## Status on 2026-12-12

All tasks implemented and their automated tests pass on this machine (see the handoff report).
T022 native part: Android and iOS configuration verified (Android prebuild; iOS through
`expo config --type introspect`, because Expo does not generate iOS projects on Windows). Native
compile, emulator RTL/LTR screenshots and device checks wait for Android Studio (and a Mac for iOS).

## Dependencies & Execution Order

Setup → Foundational (T003–T009) → US1 → US2 (needs T006/T007) → US3 → US4 → US5 → Polish.
Parallel: T003/T004; T010 with T008/T009; T019 any time.

## Implementation Strategy

Foundation plus US1 gives a working switch; US3 completes coverage; US4/US5 lock in guarantees.
