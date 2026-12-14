# Feature Specification: Optional SMS onboarding, account discovery and management

**Feature Branch**: `003-account-onboarding` | **Created**: 2026-12-14 | **Status**: Implemented (device verification pending)

**Input**: Owner milestone of 2026-12-14: optional SMS recording, automatic discovery of eligible
accounts from incoming transfers, manual fallback, multi-account management (nicknames, pause,
resume, ignore), pending first-transfer handling, size audit. Covers parts of F02, F09 and F10 in
docs/IMPLEMENTATION_PLAN.md. Out of scope: OCR, Excel, sign-in, biometrics, billing, iOS native
capture (F08), other bank parsers.

## User Scenarios & Testing

### US1 — SMS recording is optional (P1)
A merchant opens the app and can enable automatic recording or skip it; skipping is remembered and
the rest of the app stays usable. **Test**: Home shows the onboarding card with "تفعيل التسجيل
التلقائي" and "تخطي الآن"; after skip, state is "skipped" across restarts.

### US2 — Accounts are discovered from incoming transfers (P1)
An incoming Banque Misr transfer to an unknown account is kept for review, outside totals, and Home
lists the account (bank, "الحساب المنتهي بـ ####", count and amount) unselected. The merchant
selects one or more to track, or ignores some. **Test**: unselected by default; approving only the
selected ones; approved transfers still need the existing first-message confirmation.

### US3 — Manual fallback (P2)
"إزاي تحب تضيف حسابك؟": automatic discovery (recommended) or manual (choose a supported bank, enter
the last four digits).

### US4 — Manage several accounts (P2)
One screen lists accounts with bank, masked suffix, optional nickname and status (tracked, paused,
ignored); rename, pause, resume, track an ignored account. Several accounts per bank are supported.

### Edge cases
Ambiguous suffix (matches an existing account) stays in review and is not rediscovered; the same
suffix at another bank is a different account; paused and ignored accounts are never rediscovered
and their new messages are ignored without text; replays of deleted pending deliveries stay no-ops.

## Requirements

- **FR-001** Home shows the SMS states: not configured, disclosure, denied, permanently denied,
  waiting for first transfer, discovered accounts, active, paused, transfers awaiting review (review
  card), capture unavailable; iOS shows an automation explanation and claims nothing.
- **FR-002** Skipping SMS onboarding is stored locally; no SMS permission is needed for other features.
- **FR-003** Unknown destinations of eligible incoming transfers are grouped by bank and suffix as
  discovered accounts, excluding any suffix that already belongs to an account (ambiguity → review).
- **FR-004** Discovered accounts are never monitored until the merchant selects them.
- **FR-005** Approving moves that account's pending transfers once, atomically, into the existing
  first-message review (`fingerprint_unconfirmed`); nothing enters totals by approval alone.
- **FR-006** Ignoring stores the account as excluded, deletes its pending transfers' text and rows,
  keeps delivery keys (idempotent replays) and can be reversed for future messages.
- **FR-007** Nicknames are display-only; pause/resume never alters recorded transactions; messages
  received while paused are not recorded or backfilled.
- **FR-008** Ledger migration v2 is additive (`account.paused`), non-destructive.
- **FR-009** All new text exists in Arabic and English; layout follows RTL/LTR.

## Superseded details

Account identifiers are typed and bank-declared since [spec 004](../004-bank-account-identifiers/spec.md); "last 4 digits" above means the bank's declared account suffix.

## Not implemented in this milestone

- Historical inbox discovery with READ_SMS (needs an independently switchable permission flag and
  Play policy review; owner-approved for later). Discovery works from new messages only.
- iOS Shortcuts / App Intent onboarding (F08); only the platform-specific state text exists.

## Success Criteria

- **SC-001** No financial total changes from onboarding, discovery, approval, ignore, rename or pause
  except through the existing first-message confirmation (ledger instrumented tests).
- **SC-002** 100% key parity and no hardcoded strings (CI checks).
