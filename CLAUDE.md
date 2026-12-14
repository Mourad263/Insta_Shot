# Insta Shot

Arabic-first mobile app for Egyptian merchants that records incoming customer
transfers (mainly InstaPay) automatically from bank SMS and InstaPay screenshots,
stores them encrypted on the device, and manages Excel workbooks.

## Sources of truth (read before any work)
- .specify/memory/constitution.md       (wins on conflict; written by /speckit-constitution from docs/CONSTITUTION.md)
- docs/MASTER_PROJECT_DOCUMENT.md       (all confirmed decisions)
- docs/IMPLEMENTATION_PLAN.md           (feature order F00..F19)
- docs/OCR_CONTRACT.md                  (provider-independent OCR boundary and mock engine)

## Non-negotiable rules
- Financial data never leaves the device. The server holds identity, devices,
  entitlements, rule packs and allow-listed counters only.
- Never fabricate values or infer transactions (no balance-based inference).
- Auto-record only reliable incoming transfers with no anomaly; else review queue.
- Persist (seal) before processing; delete queue items only after commit;
  never modify original SMS.
- Idempotency via unique keys and single-transaction commits.
- No SMS text, screenshots, account identifiers, references, names or amounts
  in logs, analytics or crash reports.
- OCR is provider-independent: code only against the OcrEngine contract in
  docs/OCR_CONTRACT.md and use the mock engine. Do not choose a provider, add OCR
  hosting, or send screenshots or extracted values off the device.
- No NotificationListenerService for SMS; no Expo Go; no store-policy workarounds.
- Every task ships with tests; a task with failing or missing tests is not done.
- Bilingual is permanent (constitution XI): every user-facing string goes through the
  central i18n resources in apps/mobile/src/i18n/locales/{ar,en}/<feature>.ts, in both
  languages, never hardcoded; key parity (`pnpm check:i18n`) must pass; check Arabic RTL
  and English LTR. Arabic is the default. Never translate or rewrite financial data (SMS
  text, names, references, account suffixes); parsing and ledger never depend on language.
- Lightweight and maintainable (constitution XII): minimum production-quality code (KISS, DRY,
  YAGNI); no speculative layers, placeholders, unsafe casts or needless effects/memoization;
  bounded queries and virtualized long lists; size changes only with measured evidence. App text
  uses DirText (textAlign 'start'), never physical left/right.
- Before adding or pinning any dependency, check its official docs for
  Expo SDK 58, Android 8 (API 26), iOS 17 support and license.

## Stack
- apps/mobile: React Native + TypeScript (strict), Expo SDK 58 dev builds, EAS Build
- modules/*: local Expo modules in Kotlin and Swift
- apps/api: Node.js LTS, TypeScript, Fastify, PostgreSQL
- packages/parser-core: pure TypeScript, no RN/Node/Intl APIs
- Package manager: pnpm workspaces

## Workflow
- One Spec Kit feature per F-id, in plan order:
  /speckit-specify -> clarify -> /speckit-plan -> /speckit-tasks -> analyze -> /speckit-implement
- Branch per spec folder. CI must be green before merge.
- Stop and ask the owner before: changing a confirmed decision, adding a
  network call that carries user data, or touching store-policy permissions.
- Things only a human can do: store consoles, Play SMS declaration,
  device-matrix runs, legal review. Prepare them; do not fake them.

## Repository layout

```
insta-shot/
  apps/
    mobile/            Expo app (screens, features, i18n, design system)
    api/               Fastify + PostgreSQL
    admin/             later (F18)
  modules/             local Expo modules
    ledger/            SQLCipher database, migrations, commit API
    secure-keys/       Keystore and Keychain keys, sealing
    sms-capture/       Android receiver, worker, catch-up scan
    intent-capture/    iOS App Intent, App Group inbox
    parser-host/       standalone Hermes host and fallbacks
  packages/
    parser-core/       shared TypeScript parser
    bank-rules/        rule packs, schema, synthetic fixtures
    contracts/         OpenAPI for the API, OcrEngine contract schemas
    test-corpus/       golden and negative message sets (redacted)
  tools/               redaction tool, corpus runner, rule-pack signer
  specs/               Spec Kit feature specs
  .specify/            Spec Kit config and constitution
  docs/                MASTER_PROJECT_DOCUMENT.md, CONSTITUTION.md,
                       IMPLEMENTATION_PLAN.md, OCR_CONTRACT.md
  .github/workflows/   CI
```

## One-time setup (owner)

Prerequisites: git, Python 3.11+, `uv`, Node.js LTS supported by Expo SDK 58,
pnpm, Claude Code, an Expo account. For iOS builds and devices: a Mac with
Xcode 26.4 or later. For Android: Android Studio with an API 26 emulator.

```bash
# 1. Install the Spec Kit CLI
uv tool install specify-cli

# 2. Create the project with the Claude Code integration
specify init insta-shot --integration claude
cd insta-shot
git init   # if specify did not already create a repository

# 3. Check the generated Spec Kit commands
specify init --help
ls .claude/skills

# 4. Add the project documents
mkdir -p docs
# copy MASTER_PROJECT_DOCUMENT.md, CONSTITUTION.md, IMPLEMENTATION_PLAN.md
# and OCR_CONTRACT.md into docs/, and this file to the repository root as CLAUDE.md
git add -A && git commit -m "Project docs and Spec Kit setup"

# 5. Start Claude Code in the repository
claude
```

First prompts in Claude Code:

1. `/speckit-constitution` with the full text of docs/CONSTITUTION.md.
2. `/speckit-specify` for F00 Repository foundation, pasting its row from
   docs/IMPLEMENTATION_PLAN.md and the Confirmed decisions table from
   docs/MASTER_PROJECT_DOCUMENT.md.
3. Continue with clarify, `/speckit-plan`, `/speckit-tasks`, analyze,
   `/speckit-implement`; review and merge; then the next feature in plan order.

If `ls .claude/skills` shows different command names (for example clarify or
analyze under another name), use those; Spec Kit names can change between versions.
