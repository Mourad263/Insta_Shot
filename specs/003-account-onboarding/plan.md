# Implementation Plan: Optional SMS onboarding, account discovery and management

**Branch**: `003-account-onboarding` | **Date**: 2026-12-14 | **Spec**: [spec.md](spec.md)

## Technical approach

- **No new table for discovery.** An incoming transfer to an unknown destination already commits as
  `txn.status = 'unassigned'` (signal `unregistered_destination`, outside totals). Discovered
  accounts are a bounded grouped query over those rows (`LIMIT 20`), excluding suffixes that belong
  to any existing account row.
- **Ledger v2 migration:** `ALTER TABLE account ADD COLUMN paused INTEGER NOT NULL DEFAULT 0`.
- **Capture:** the parser context marks an account `tracked` only when it is tracked and not paused,
  so paused/ignored accounts' messages are ignored without text (existing `excluded_account` path).
  Parser code is unchanged.
- **Native API** (`InstaShotLedger`): `getDiscoveredAccounts`, `approveDiscoveredAccount`,
  `ignoreDiscoveredAccount`, `setAccountNickname`, `setAccountPaused`, `setAccountTracked`;
  `listAccounts` adds `nickname`, `paused`.
- **App:** pure `captureState()` for the Home states; `DiscoveredAccountsCard`, `AccountsScreen`,
  `AddAccountScreen`; generic bank registry (`accounts/banks.ts`); shared button styles; Android
  back via `BackHandler`; local `sms-onboarding.json` through a shared settings-file helper.
- **Dependencies:** none added.

## Constitution Check

I–VI preserved (local only; no inferred values; approval keeps first-message review; unique keys and
single transactions; seal-first capture untouched; trust labels unchanged). VII tests listed in
tasks.md. VIII no new permission. IX no logging added. X and XII: no dependency, bounded queries. XI all
text bilingual. Pass.
