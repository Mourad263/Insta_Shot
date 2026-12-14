# Implementation Plan: Permanent bilingual support (Arabic and English)

**Branch**: `002-bilingual-support` | **Date**: 2026-12-12 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-bilingual-support/spec.md`

## Summary

Replace the milestone's hand-rolled string tables with i18next/react-i18next using typed, bundled,
per-feature Arabic and English resources. Arabic is the default; the choice is read synchronously
from a small local file before the first render, so the first frame already has the right language
and direction. Direction is applied with the Yoga `direction` style on the app root (and inside
modals) while native RTL is disabled, so switching never needs a native reload and keeps all React
state. A reusable header language switch with an SVG globe toggles languages. Financial values from
the bank are displayed verbatim inside Unicode isolates. ESLint `react/jsx-no-literals` and a
`check:i18n` script (key parity, empty values, placeholder parity) run in CI.

## Technical Context

**Language/Version**: TypeScript ~6.0.3 (strict), React 19.3, React Native 0.88.2 (New Architecture /
Fabric), Expo SDK 58.

**Primary Dependencies**: `i18next` 27.2.12, `react-i18next` 18.0.3 (owner-mandated, MIT),
`react-native-svg` 15.16.0 (SDK 58 bundled version, MIT), `expo-file-system` ~58.0.17 (already
linked via `expo`; now a direct, pinned dependency).

**Storage**: one JSON file `insta-shot-settings/language.json` in the app's document directory
(credential-protected storage; app backup is disabled). Not financial data.

**Testing**: Jest (`jest-expo`) + React Native Testing Library 14 for rendering, switching,
persistence (module re-import), RTL/LTR and integrity; `node:test` for `tools/check-i18n.mjs`;
existing parser/ledger/tools suites as regression.

**Target Platform**: Android 8.0+ (API 26, target 36) and iOS 17+ configuration.

**Project Type**: Mobile app (pnpm monorepo, `apps/mobile`).

**Performance Goals**: Language switch < 1 s (SC-002); zero extra startup latency (synchronous read
of a < 100-byte file).

**Constraints**: Offline; no network; no ledger, key or capture interaction; no native restart.

**Scale/Scope**: 6 translation namespaces, ~70 keys per language, 4 screens/components.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Compliance | Status |
| --- | --- | --- |
| I Local-first | Preference stored on device only; translations bundled; no network | Pass |
| II Never fabricate | Formatting only; financial values displayed verbatim | Pass |
| III–V Totals, idempotency, durable capture | Language code path never calls ledger writes, capture or keys (tested) | Pass |
| VI Trust levels | Trust labels translated, meaning unchanged | Pass |
| VII Tests | Every task has tests; native build verification pending tooling | Pass (device runs pending) |
| VIII Store compliance | No permission changes | Pass |
| IX Telemetry | No logging added; `no-console` kept | Pass |
| X Simplicity / deps | Two owner-mandated libs + one bundled SVG lib; no storage lib added (reuse expo-file-system) | Pass |
| XI Bilingual (1.2.0) | This feature implements it | Pass |

Re-check after design: unchanged, all pass.

## Project Structure

### Documentation (this feature)

```text
specs/002-bilingual-support/
├── plan.md, research.md, data-model.md, quickstart.md, tasks.md
├── contracts/i18n-resources.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
apps/mobile/
  index.ts                         # initI18n() before registerRootComponent
  App.tsx                          # DirectionRoot + AppHeader around screens
  src/i18n/
    index.ts                       # i18next init (sync), changeLanguage + persist, hooks
    languageStore.ts               # synchronous read/write of the preference file
    types.ts                       # i18next CustomTypeOptions (typed keys)
    direction.ts                   # dir helpers: rowDirection, textAlign, isolate()
    locales/ar/{common,home,capture,review,setup,disclosure}.ts
    locales/en/{common,home,capture,review,setup,disclosure}.ts
    locales/index.ts               # resources object, namespaces
  src/components/LanguageSwitch.tsx, GlobeIcon.tsx, AppHeader.tsx
  src/home/*, src/setup/*          # migrated to useTranslation
  __tests__/i18n.*.test.ts(x)
tools/check-i18n.mjs (+ tests)     # parity, empty values, placeholders
```

**Structure Decision**: Everything lives in `apps/mobile`; no native module changes. Native RTL is
disabled through the existing `expo-localization` config plugin (`supportsRTL: false`,
`forcesRTL: false`).

## Complexity Tracking

No constitution violations.
