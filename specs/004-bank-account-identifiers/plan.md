# Implementation Plan: Bank account setup and transaction identifier matching

**Branch**: `004-bank-account-identifiers` | **Date**: 2026-12-14 | **Spec**: [spec.md](spec.md)

- **parser-core**: `IdentifierKind`, `IdentifierRule`, `RulePack.maskChars/identifiers` (validated);
  `identifiers.ts` (`normalizeIdentifier`, `supportedIdentifierKinds`); `ParsedFields.destinationId/
  destinationKind` replace `accountLast4`; `decide()` matches by kind and sends a missing destination
  to review. Bundle rebuilt for the Android host.
- **Ledger (Kotlin) v3**: rebuild `account_identifier` with kinds `account_suffix|card_suffix` and a
  2–16 digit CHECK (rows copied, ids kept, `account_last4` → `account_suffix`); `account.color/icon`;
  `txn.account_last4` renamed `destination_id`; `txn.destination_kind` back-filled; triggers allow one owner per bank + kind + value (added to v3 in review, before any install of v3). One transaction.
  API: `createAccount`, `addIdentifier`, `removeIdentifier`, `setAccountAppearance`; discovery,
  approve and ignore keyed by bank + identifier.
- **App**: shared `AccountSetupScreen` (bank chips, name, digits, help example, cards when supported,
  `AppearancePicker`), `AccountsScreen` identifiers and appearance, `AccountBadge`; bank list from
  `@instashot/bank-rules` rule packs validated at load. No new dependencies (workspace packages only).

## Constitution Check

I–V: local only; nothing guessed; matching never guesses; unique keys, single-transaction commits
and migration; capture unchanged. VI unchanged. VII tests below. VIII no permission change. IX no
logging. X/XII no dependency, small additive model. XI bilingual. Pass.
