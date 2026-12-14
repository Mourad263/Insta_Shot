<!--
Sync Impact Report
- Version change: 1.2.0 → 1.3.0 (MINOR: principle XII added, 2026-12-14); earlier 1.1.0 → 1.2.0 (XI)
- Modified principles: "XI. Arabic-first and accessible" → "XI. Bilingual, Arabic-first and accessible"
- Added sections: Development Workflow step 6 (bilingual Definition of Done)
- Removed sections: none
- Templates checked: plan-template.md (Constitution Check reads this file at runtime),
  spec-template.md, tasks-template.md — no edits required
- Follow-up: docs/CONSTITUTION.md, docs/MASTER_PROJECT_DOCUMENT.md, docs/IMPLEMENTATION_PLAN.md and
  CLAUDE.md updated in the same change (feature 002-bilingual-support)
- Deferred TODOs: none
-->
# Insta Shot Constitution

This constitution overrides every other project document when they conflict.
Source: docs/CONSTITUTION.md (version 1.2.0, ratified 2026-12-10; amended 2026-12-10: OCR boundary
added to principle I; amended 2026-12-12: permanent bilingual support in principle XI; amended
2026-12-14: principle XII, lightweight and maintainable).

## Core Principles

### I. Local-first financial data

Transactions, bank messages, screenshot results, workbooks and backups live only on the device,
encrypted with SQLCipher. The server holds identity, devices, entitlements, rule packs and
allow-listed counters. Sending any financial data off the device requires a constitution
amendment.

OCR runs behind a provider-independent `OcrEngine` interface. No OCR provider may transmit
screenshots or extracted values off the device unless a constitution amendment explicitly
reviews and approves it; until then only on-device or mock engines are allowed.

### II. Never fabricate

A missing or uncertain value stays empty with a reason. No transaction is inferred from
balances, guesses, partial matches or unapproved templates.

### III. Correct totals before automation

A transfer is recorded automatically only when bank, transaction type, amount and destination
account are reliably identified and no anomaly signal is raised. Everything else goes to the
review queue and stays out of totals until resolved.

### IV. Idempotent by design

Every ingest, import, OCR result and commit is safe under retries, crashes, duplicate deliveries
and concurrent workers. This is enforced by unique keys and single-transaction commits, never by
timing.

### V. Durable capture first

A received message is sealed and persisted before any other work. A queue item is deleted only
after its commit. Original SMS messages are never modified.

### VI. Honest trust levels

SMS-derived records are labelled "bank SMS", screenshot-derived records "screenshot".
"Bank-verified" is set only after the user's independent confirmation. Templates are never
learned from unverified messages.

### VII. Tests in every task

Every task ships with automated tests and is not done while any test is missing or failing.
Parser changes run the golden and negative corpus on every JavaScript engine in use. Native
capture changes include device tests. Security-relevant changes include the matching
threat-model tests.

### VIII. Platform and store compliance

No workaround that breaks Google Play or App Store policy (for example reading SMS through
notification access). Platform limits are documented in the release risk register, not hidden.

### IX. Privacy-preserving telemetry

Logs, analytics and crash reports never contain SMS text, screenshots, account identifiers,
references, names or amounts. A scrubber and a CI log scan enforce this.

### X. Simplicity and verified dependencies

Choose the smallest design that meets the requirement. Each new dependency is justified
(license, size, maintenance, Android 8 and iOS 17 support), checked against official
documentation and pinned.

### XI. Bilingual, Arabic-first and accessible

Arabic and English are both permanent, first-class product languages for every current and future
user-facing feature. Arabic is the default on first launch; the user switches language in the app
with one tap and the choice is stored locally on the device.

- A feature is not done until every user-facing string, accessibility label, error, empty state,
  validation message and dialog exists in both languages through the central translation
  resources. Hardcoded user-facing strings are not allowed.
- Translation key parity between Arabic and English is enforced automatically in CI.
- Every screen renders correctly right-to-left in Arabic and left-to-right in English.
- Numbers, currency, dates and times are formatted for the active language; Arabic-Indic digits
  are accepted in all input.
- Financial data is never translated or rewritten: original SMS text, sender names, payer names,
  reference numbers and account suffixes are shown exactly as received, isolated for correct
  bidirectional display.
- Bank message parsing, ledger contents, totals, keys and capture behaviour are independent of
  the UI language.
- Amounts stay large and readable, and flows stay usable by people with limited technical
  experience.

### XII. Lightweight, efficient and maintainable

Insta Shot serves merchants with older Android phones, limited RAM and storage. Size, performance,
battery use and maintainability are requirements, never traded against privacy, security or
financial correctness.

- Write the minimum production-quality code (KISS, DRY, YAGNI); no speculative abstractions,
  placeholder or commented-out code, unsafe type assertions or unnecessary effects and memoization.
- Prefer existing dependencies and platform APIs; every new dependency is justified by size and
  maintenance impact. No extra JavaScript engines, database engines or UI frameworks.
- Database queries are bounded; long lists are paginated or virtualized; no unbounded caches,
  polling, wake locks or leaked listeners.
- Size optimizations are applied only with measured evidence; release size targets are claimed only
  from real release measurements.

## Technical Constraints

- React Native + TypeScript (strict), Expo SDK 58 development builds, EAS Build; Expo Go is not
  supported.
- Kotlin and Swift only inside local Expo modules: `ledger`, `secure-keys`, `sms-capture`,
  `intent-capture`, `parser-host`.
- Backend: Node.js LTS, TypeScript, Fastify, PostgreSQL.
- Android 8.0 (API 26) to current, target API 36; iOS 17.0 to current, built with the current
  required Xcode.
- Security baseline: OWASP MASVS (mobile) and OWASP ASVS level 2 (API).

## Development Workflow

1. Each feature follows `/speckit-specify` → clarify → `/speckit-plan` → `/speckit-tasks` →
   analyze → `/speckit-implement`, on a branch named after its spec folder.
2. Specs reference the master project document; any conflict is resolved in the master document
   first.
3. A pull request merges only with CI green: typecheck, lint, unit, integration, parser corpus on
   all engines, and end-to-end tests where the feature has UI.
4. Changes to `ledger`, `secure-keys`, capture modules, auth or rule-pack signing need a human
   security review.
5. Device-matrix results for capture features are recorded in the release risk register.
6. The Definition of Done for every task includes Arabic and English strings for all user-facing
   text, a passing translation key parity check, and verification of the RTL (Arabic) and LTR
   (English) layouts.

## Governance

Amendments are made by pull request that updates this file, bumps the version (major for removed
or changed principles, minor for new ones, patch for wording) and states the reason. Reviews
check every change against these principles. Runtime development guidance for agents lives in
CLAUDE.md; this constitution wins over it and over every document in docs/ on conflict.

**Version**: 1.3.0 | **Ratified**: 2026-12-10 | **Last Amended**: 2026-12-14
