# Implementation plan

V1 is built as 19 Spec Kit features in dependency order; each feature is one `/speckit-specify` run (spec folder `specs/NNN-name`), and every task inside it ships with its tests.

## Build order

1. **Foundation:** F00
2. **Core, in parallel:** F01, F02, F03, F05
3. **Platform hosts and sign-in:** F04, F06
4. **Capture, in parallel:** F07, F08 (Play declaration submitted as soon as F07 captures)
5. **Product flows:** F09 → F10
6. **Data features, in parallel:** F11, F12, F13
7. **Operations:** F14, then F15 when the OCR engine is delivered and its delivery mode is decided (does not block any other feature)
8. **Commercial, last:** F16 → F17 → F18
9. **Release:** F19, closed beta, then stores

## Features

| ID | Feature | Depends on | Done when | Automated tests |
| --- | --- | --- | --- | --- |
| F00 | Repository foundation: pnpm monorepo, Expo SDK 58 app, EAS profiles, Fastify API skeleton, CI | — | Dev builds install on an Android 8 emulator and an iOS 17 simulator; CI runs typecheck, lint and tests | CI self-test; app and API smoke tests |
| F01 | Ledger and key management (`ledger`, `secure-keys`) | F00 | SQLCipher opens only with its key; migrations; WAL; idempotent commit API; after-first-unlock keys; sealing; software-key detection and notice | Kotlin and Swift unit tests; crash-injection at each commit step; two concurrent writers; locked-key tests |
| F02 | App shell: three tabs, Arabic RTL design system, English (language foundation delivered early in spec 002-bilingual-support), app lock | F00, F01 | RTL screens match the design direction; biometric, device credential and Insta Shot PIN lock; privacy screen | Component and RTL snapshot tests; lock flow on devices with and without biometrics |
| F03 | Backend: auth, sessions, devices, trial entitlement, rule-pack endpoint | F00 | Every row of the auth threat model has a passing test; account deletion; trial state | Integration tests on real Postgres (Testcontainers); token tamper, replay, reuse; rate-limit load test |
| F04 | Mobile sign-in and devices | F02, F03 | Google and Apple sign-in; tokens in Keystore/Keychain; device list and remote sign-out; capture works with an expired session | End-to-end sign-in with test accounts; refresh and revocation tests |
| F05 | Bank template engine: `parser-core`, rule-pack schema and signing, classification, fingerprint and anomaly signals | F00 | NBE, Banque Misr and CIB templates with synthetic fixtures; every classification row and signal covered | Golden and negative corpus; property tests for amounts and Arabic digits; signature and rollback tests |
| F06 | Parser runtime hosts: standalone Hermes on Android and iOS, fallbacks | F01, F05 | Same corpus output in all hosts; start time and memory within budget on Android 8 | Engine-parity CI job; device tests on the matrix |
| F07 | Android SMS capture | F01, F06 | Direct Boot receiver, sealing, expedited worker, unlock sweep, catch-up scan, permission disclosure, OEM guidance | Instrumented tests with emulator SMS injection; reboot and Direct Boot tests; crash injection; primary scenario on devices |
| F08 | iOS capture | F01, F06 | App Intent, App Group inbox, shareable shortcut and guided setup, reboot and health notices | XCTest for the intent; device checklist for locked and rebooted states; primary scenario on devices |
| F09 | Accounts, fingerprint setup, bank activation (account setup, typed identifiers and discovery delivered early in specs 003–004) | F05, F07, F08 | Accounts and identifiers; tracked or excluded; genuine-message confirmation; per-bank production switch | Matching rule tests; setup flow end-to-end on both platforms |
| F10 | Transactions, review queue, notifications | F09 | Bank Messages tab with search, filters and totals; review actions; user-verified marking; reversal linking; optional notifications without details on the lock screen | UI tests; totals property tests; notification content tests |
| F11 | Screenshot pipeline with the provider-independent `OcrEngine` | F01, F10 | Picker, resumable queue of 200+ images, mock engine through the contract, validation, review, dedup, cross-source conflicts, Excel hand-off; no off-device transmission | Contract tests with the mock engine and all its scenarios; resume after kill; 200-image run on a low-end Android |
| F12 | Excel workbooks | F10 | Create and name sheets; export, import, reopen and append without duplicates; formula-injection escaping; share | Round-trip and re-import idempotency tests; malformed-file fuzz tests |
| F13 | Backup and restore | F01, F10 | Encrypted backup; restore merges without duplicates across platforms | Round trip; wrong password; corrupted file; Android-to-iOS restore |
| F14 | Analytics and crash reporting | F03 | Allow-listed counters; scrubbed crash reports; consent | Scrubber tests; CI log scan; payload schema tests |
| F15 | Real OCR integration (provider adapter) | F11, OCR engine delivery, delivery-mode decision | Delivered engine wrapped as an `OcrEngine` adapter and passing the conformance suite; any off-device processing only after an approved constitution amendment | Contract conformance suite; accuracy benchmark on the labelled set |
| F16 | Trial and entitlement in the app | F03, F04 | Trial banner; after expiry records stay readable and exportable | Entitlement state tests |
| F17 | Billing | F16, pricing decision | Defined when pricing is decided | Defined in its spec |
| F18 | Owner admin dashboard | F14, F17 | Defined later | Defined in its spec |
| F19 | Release preparation | All | Privacy policy, store forms, Play SMS declaration approved, trademark check, closed beta exit criteria met | Release checklist; primary scenario on the final build |

## Definition of done (every task)

- Tests written with the code and passing in CI
- No financial data in logs (CI log scan passes)
- Bilingual (constitution XI): every user-facing string, accessibility label, error, empty state and dialog in Arabic and English through the central translation resources; key parity check passing; RTL (Arabic) and LTR (English) layouts verified
- Master document updated if a decision changed
- Security review done for ledger, keys, capture, auth and signing changes
