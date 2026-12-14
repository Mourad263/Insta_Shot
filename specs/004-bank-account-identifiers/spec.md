# Feature Specification: Bank account setup and transaction identifier matching

**Feature Branch**: `004-bank-account-identifiers` | **Created**: 2026-12-14 | **Status**: Implemented (device verification pending)

**Input**: Owner decision 2026-12-14 (after reviewing SAY's account management): replace the fixed
four-digit setup with bank-aware manual setup and typed identifier matching. No OCR, no historical
SMS, no READ_SMS. Extends spec 003 (discovery, nicknames, pause/resume) and parts of F09.

## User Scenarios & Testing

- **US1 (P1) Manual setup on any platform**: choose bank (from shipped rule packs), optional name
  (default "<bank> <digits>"), the digits shown in the transfer SMS, optional linked cards where the
  bank rule supports them, color and icon. Needs no SMS permission, screenshot or transfer.
- **US2 (P1) Help**: "أين أجد هذه الأرقام؟" expands a synthetic example of the bank's approved message
  with only the destination identifier highlighted (synthetic suffix 1234).
- **US3 (P1) Correct matching**: an incoming transfer matches an account only by bank + identifier
  kind + normalized digits among monitored accounts; otherwise discovery (unknown) or review.
- **US4 (P2) Manage identifiers and appearance**: see masked identifiers and card count; add cards
  (where supported), remove identifiers (never the last); change color and icon.

## Requirements

- **FR-001** Each rule pack declares `identifiers` per kind (`account_suffix`, `card_suffix`) with
  lengths and separators, plus `maskChars`. Banque Misr: `account_suffix` of 4 digits, no separators,
  no card identifier (its approved incoming template shows `xxx####` for the account).
- **FR-002** One shared `normalizeIdentifier` (parser-core) is used by message parsing and the setup
  form: Arabic-Indic/Persian digits → ASCII, leading masks and declared separators removed, length
  must be declared; values are strings (leading zeros kept); never truncated.
- **FR-003** Templates mark the destination with a named group (`account` or `card`); references,
  amounts, phone numbers and balances are never used as identifiers.
- **FR-004** Matching: same bank, same kind, same value, monitored account. Card digits never match
  account digits. More than one match → unassigned review; no usable destination → review
  (`missing_destination`), never the only configured account. Unknown → discovery (spec 003).
- **FR-005** An identifier used by another account of the same bank is rejected; the last identifier
  of an account cannot be removed; removing identifiers never changes recorded transactions.
- **FR-005a** (review amendment) One owner per bank + kind + value, enforced by the ledger API and by
  database triggers; resuming or re-monitoring an account that would share an identifier with
  another monitored account is refused with a bilingual message. Older conflicting rows are never
  merged; their transfers stay in review.
- **FR-005b** (review amendment) A manually added account (or identifier) claims existing unassigned
  transfers for that exact identifier, atomically and once, into first-message review; never confirmed.
- **FR-006** Color (6-color palette) and icon (4 built-in glyphs) are display preferences only.
- **FR-007** Ledger v3 migration is atomic and preserves all ids, values, nicknames, monitoring
  decisions, fingerprints, pending and confirmed transactions and delivery keys.
- **FR-008** All text in Arabic and English; identifiers shown LTR-isolated inside RTL text.

## Out of scope

OCR; READ_SMS/historical discovery; iOS native capture; new bank parsers; full numbers, IBAN, CVV,
PIN, OTP, credentials, balances, limits or expiry dates (never requested).
