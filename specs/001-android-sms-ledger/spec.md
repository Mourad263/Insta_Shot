# Feature Specification: Android SMS-to-ledger first milestone (Banque Misr)

**Feature Branch**: `001-android-sms-ledger`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "First runnable milestone of Insta Shot: an Arabic RTL Home screen with
today's incoming total, the latest incoming transfers and SMS capture status based on the actual
permission and setup state. Connect the Banque Misr parser to the encrypted local ledger, with
Android SMS reception and durable background processing so an eligible incoming message is saved
while the screen is locked after first unlock. Reopening the app shows it; replaying the same
delivery does not increase the total. Synthetic fixtures: incoming EGP 300 is recorded, outgoing
EGP 42 and card purchase EGP 100 are excluded, unknown suffix and joined messages go to review.
Repeatable emulator demo with synthetic SMS, verified real empty state, and no sample data in a
merchant's production ledger."

## Milestone coverage of the original feature plan

This milestone is one vertical slice through several features of
[docs/IMPLEMENTATION_PLAN.md](../../docs/IMPLEMENTATION_PLAN.md). The owner asked for one
end-to-end Android feature, so it is specified as a single Spec Kit feature instead of one per
F-id. Each F-id stays open until its full "Done when" row passes.

| F-id | Covered in this milestone | Left for that feature's own spec |
| --- | --- | --- |
| F00 Repository foundation | pnpm workspace, Expo SDK 58 app with development build, Android build config (min API 26, target API 36), CI workflow for typecheck, lint, tests | EAS profiles, Fastify API skeleton, iOS 17 simulator build, API smoke test |
| F01 Ledger and keys | Encrypted local ledger opened only with its device key; after-first-unlock keys; public-key sealing; idempotent single-transaction commit; software-key detection | iOS (Swift) side, crash-injection matrix at every step, locked-key device tests, software-key notice UI |
| F02 App shell | Arabic RTL Home screen, Arabic and English strings, minimal account setup screen | Three tabs, design system, app lock (biometric, credential, PIN), privacy screen, language switch |
| F05 Template engine | Shared parser, Banque Misr rule pack with one approved incoming template and two exclusion templates, synthetic fixtures, classification and the anomaly signals listed here | NBE and CIB, rule-pack signing and rollback, property-test suite, full signal set |
| F06 Parser hosts | Same parser running in a background host on Android without the app open | iOS host, engine-parity CI job, Android 8 start-time and memory budget, bytecode precompilation |
| F07 Android capture | Direct Boot aware receiver, sealing before any other work, expedited background processing, unlock and app-open sweeps, permission disclosure, emulator SMS demo | Catch-up scan (READ_SMS), OEM battery guidance, reboot and Direct Boot device tests, crash injection, device matrix |
| F09 Accounts and fingerprint | Register one tracked Banque Misr account by last 4 digits; confirm the merchant fingerprint from the first held message | Multiple accounts and identifier kinds, excluded accounts UI, SMS-list fingerprint selection, service-centre check |
| F10 Transactions and review | Review count and amount shown on Home, confirm action for fingerprint-held items | Bank Messages tab, search, filters, all review actions, reversals, notifications |

Out of scope and kept in their own specs: iOS Shortcuts capture (F08), Google and Apple sign-in
(F04), biometrics and app lock (F02), OCR (F11 with the mock engine, F15 for the delivered
engine through [docs/OCR_CONTRACT.md](../../docs/OCR_CONTRACT.md)), Excel (F12), backup (F13),
analytics (F14), entitlement and billing (F16, F17), dashboards (F18).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Incoming transfer is recorded while the phone is locked (Priority: P1)

A merchant with Banque Misr has set up Insta Shot once. They lock the phone and put it away. A
customer sends an InstaPay transfer and the bank sends the usual Arabic SMS. Without the merchant
touching the phone, the transfer is captured, stored encrypted on the device and added to today's
total. When the merchant opens the app later, the transfer and the correct total are there.

**Why this priority**: This is the product's primary requirement (hands-off recording); without it
nothing else matters.

**Independent Test**: On an emulator or device with setup done, lock the screen after it was
unlocked once, deliver the synthetic incoming SMS, wait, then open the app and check the Home
screen shows one transfer of EGP 300 and a total of EGP 300.

**Acceptance Scenarios**:

1. **Given** setup is complete and the screen is locked after first unlock, **When** the incoming
   Banque Misr SMS for EGP 300 arrives, **Then** it is stored as a confirmed incoming transfer
   within 10 seconds without the app being opened.
2. **Given** that transfer is stored, **When** the merchant opens the app, **Then** Home shows
   today's incoming total EGP 300 and the transfer at the top of the latest transfers list,
   labelled as coming from a bank SMS.
3. **Given** the same SMS delivery is processed again (retry, duplicate delivery or the same
   transfer reference arriving again), **When** processing finishes, **Then** the total stays
   EGP 300 and only one transfer is listed.

---

### User Story 2 - Only incoming transfers count; everything doubtful goes to review (Priority: P1)

The merchant's bank also sends outgoing-transfer and card-purchase messages, and sometimes a
message has an unexpected wording. The merchant needs the total to include only real incoming
customer transfers, and anything uncertain must be held for them to check rather than counted.

**Why this priority**: Correct totals before automation (constitution III); a wrong total is worse
than no total.

**Independent Test**: Deliver the full synthetic set (incoming 300, outgoing 42, card purchase
100). Home shows exactly one transfer and EGP 300. Then deliver the unknown-suffix message and the
two-joined-messages message; the total is unchanged and the review count increases by two.

**Acceptance Scenarios**:

1. **Given** setup is complete, **When** the outgoing EGP 42 and card purchase EGP 100 messages
   arrive, **Then** neither is recorded, neither text is kept, and only a count per excluded type
   is stored.
2. **Given** setup is complete, **When** an incoming-looking message with an unknown suffix
   arrives, **Then** it goes to review, is excluded from the total, and no amount is invented for
   it.
3. **Given** setup is complete, **When** a message containing two bank messages joined together
   arrives, **Then** it goes to review and is excluded from the total.
4. **Given** a message from a sender that is not a known bank sender, **When** it arrives,
   **Then** it is dropped in memory and nothing is written.

---

### User Story 3 - Merchant sees an honest Home screen and capture status (Priority: P2)

On first open the merchant sees an Arabic, right-to-left Home screen: today's incoming total,
the latest incoming transfers and a capture status that reflects reality — whether SMS permission
is granted, whether a bank account is set up, and whether automatic recording is active for the
bank in this build. On a fresh install everything is empty and the status asks for the next step.

**Why this priority**: The merchant must know whether capture works; a status that claims capture
when permission is missing would break trust.

**Independent Test**: Fresh install shows total 0, no transfers and "permission needed". After
granting permission it shows "account setup needed"; after entering the account's last 4 digits it
shows capture as active (or "awaiting first message confirmation").

**Acceptance Scenarios**:

1. **Given** a fresh install, **When** the app opens, **Then** Home shows a zero total, an empty
   transfers list with an explanatory empty message, and a status asking for SMS permission.
2. **Given** permission has not been requested, **When** the merchant taps to enable capture,
   **Then** a clear Arabic disclosure explains what is read and that data stays on the phone
   before the system permission prompt is shown.
3. **Given** permission is denied permanently, **When** Home is shown, **Then** the status says so
   and offers to open system settings.
4. **Given** permission is granted and no account is set up, **When** Home is shown, **Then** the
   status asks the merchant to set up their Banque Misr account.
5. **Given** the bank is not yet approved for automatic recording in this build, **When** a
   message arrives, **Then** it is held for review and the status says automatic recording is not
   yet active for this bank.

---

### User Story 4 - Merchant confirms the first message (fingerprint) (Priority: P2)

The first transfer message for a newly set-up account is not trusted automatically. The merchant
checks it in the bank app and confirms it once; from then on matching messages are recorded
automatically.

**Why this priority**: The master document requires a confirmed fingerprint before automatic
recording; without a way to confirm it a real merchant could never reach automatic recording.

**Independent Test**: With an account set up but unconfirmed, deliver the incoming SMS: it appears
in review with its amount, not in the total. Confirm it: the total becomes EGP 300 and the record
is marked as verified by the user. A second, different incoming transfer is then recorded
automatically.

**Acceptance Scenarios**:

1. **Given** an account is set up and no fingerprint is confirmed, **When** a matching incoming
   message arrives, **Then** it is held in review with reason "first message needs confirmation".
2. **Given** such a held item, **When** the merchant confirms they checked it in the bank app,
   **Then** it moves into the total and later matching messages are recorded automatically.

---

### User Story 5 - Developer can reproduce the result on an emulator (Priority: P3)

A developer or the owner can run one command against an Android emulator that sets up the demo
account, sends the synthetic SMS set through the real SMS path (including with the screen locked),
and shows the Home screen with one transfer and EGP 300, including after a replay. A separate step
resets the app to verify the real empty state.

**Why this priority**: Fast, repeatable verification for the team; not merchant-facing.

**Independent Test**: Run the demo command on a fresh emulator with the development build
installed; the command prints the ledger result and saves a Home screenshot.

**Acceptance Scenarios**:

1. **Given** a development build on an emulator, **When** the demo command runs, **Then** it
   reports one confirmed transfer and EGP 300, and again after replaying the set.
2. **Given** a release build, **When** the same synthetic messages are sent, **Then** none of them
   can create a transaction, because the demo sender and demo setup are absent from release
   builds.

---

### Edge Cases

- Message arrives after a reboot before the first unlock: it is sealed with the always-available
  public key into device-protected storage and processed on first unlock (device test pending).
- Processing is interrupted after sealing or after commit but before cleanup: the sealed record
  stays and the next sweep finishes it without creating a second transaction.
- Same transfer reference arrives in a second, different delivery: one transaction, two pieces of
  evidence; the total does not change.
- Same reference with a different amount: both are held for review.
- Multipart (long) SMS: parts are joined into one body before any check.
- Arabic-Indic digits and Arabic separators in the amount parse to the same value as Latin digits.
- Destination account digits do not match the registered account: held as unassigned review.
- Storage key unavailable (device not unlocked since boot): record stays sealed and is processed
  later; nothing is lost and nothing is shown before the key is available.
- Database cannot be opened with the stored key: the app shows an error state; it never silently
  deletes or recreates the ledger.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST present its Home screen in Arabic with right-to-left layout, with an
  equivalent English string set present for every text. *Superseded and extended on 2026-12-12 by
  constitution 1.2.0 principle XI and [spec 002](../002-bilingual-support/spec.md): Arabic and
  English are permanent, switchable in the app, and required for every feature.*
- **FR-002**: Home MUST show today's incoming total (Africa/Cairo calendar day, by SMS time), the
  number of transfers in it, and the latest confirmed incoming transfers (newest first, up to 20)
  with amount, time, payer name when present, account last digits and the label "bank SMS" or
  "verified by you".
- **FR-003**: Home MUST show SMS capture status derived from the actual state: permission not
  requested, denied, permanently denied, granted; account set up or not; first-message
  confirmation pending; bank enabled for automatic recording in this build or not.
- **FR-004**: Before the system SMS permission prompt, the app MUST show a prominent disclosure
  explaining that only bank messages are read, that they are processed and stored on the phone
  only, and that original messages are never changed.
- **FR-005**: The app MUST receive incoming SMS while closed or locked, drop non-bank senders
  in memory, and seal bank messages with a public key into a durable inbox before any other work.
- **FR-006**: Sealed messages MUST be processed in the background without the app open whenever
  the device has been unlocked once since boot, and also on first unlock, periodically and on app
  open.
- **FR-007**: The parser MUST classify Banque Misr messages: the approved incoming transfer
  template → incoming transfer; outgoing transfer and card purchase → excluded with no text kept;
  incoming-looking messages that do not match exactly, or that contain more than one message →
  review with no invented amount; any other message → excluded.
- **FR-008**: An incoming transfer MUST be recorded automatically only when the bank is enabled
  for automatic recording, the template matched, amount and currency parsed, the destination last
  4 digits match exactly one tracked account, the merchant fingerprint for that account is
  confirmed and no anomaly signal is raised; otherwise it MUST go to review (or unassigned
  review) and stay out of the total.
- **FR-009**: Amounts MUST be stored as integer piasters; Arabic-Indic digits and separators MUST
  be accepted.
- **FR-010**: The same delivery MUST never be committed twice (unique delivery key), and two
  deliveries with the same bank reference MUST produce one transaction with two evidence links.
- **FR-011**: Each commit MUST be a single atomic database transaction; the sealed inbox record
  MUST be deleted only after its commit (or after classification as excluded).
- **FR-012**: All transactions, bank message text and evidence MUST be stored only on the device
  in an encrypted database whose key is protected by the device keystore and usable after first
  unlock; the database and inbox MUST be excluded from system backup.
- **FR-013**: The merchant MUST be able to register one tracked Banque Misr account by its last 4
  digits, and confirm a held first message as checked in the bank app, which records the
  fingerprint and moves that item into the total with trust "verified by you".
- **FR-014**: Home MUST show the review count and the sum of known review amounts separately from
  the total.
- **FR-015**: Logs MUST NOT contain SMS text, account identifiers, references, names or amounts;
  an automated check MUST enforce this for the capture, ledger and parser code.
- **FR-016**: Development builds MUST provide a repeatable emulator demo using the real SMS
  receive path with synthetic messages; the demo sender, demo setup hook and bank enablement for
  development MUST be absent from release builds, and no code path may insert sample
  transactions.
- **FR-017**: Banque Misr automatic recording MUST stay disabled in release builds until its
  per-bank production criteria pass (real redacted corpus); in release builds its messages go to
  review.

### Key Entities

- **Ingest item**: one captured delivery; delivery key (unique), source, sender, received time,
  state (committed, ignored, review), encrypted original text only for kept types.
- **Transaction**: an incoming transfer; amount in piasters, currency, account, time, reference,
  status (confirmed, review, unassigned), trust (bank SMS, verified by you), review reasons.
- **SMS evidence**: link between an ingest item and a transaction with the parsed fields.
- **Account**: tracked bank account with its last 4 digits.
- **Fingerprint**: confirmation that a bank, sender and template are genuine for an account.
- **Excluded-message counter**: count per excluded type; no text.
- **Rule pack**: versioned bank sender IDs, templates and exclusion rules.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For the synthetic set (incoming 300, outgoing 42, card purchase 100) the ledger shows
  exactly 1 transaction and a total of EGP 300; after replaying the set, still 1 and EGP 300.
- **SC-002**: The unknown-suffix and joined messages each add one review item and change the total
  by EGP 0.
- **SC-003**: A message received with the screen locked after first unlock is a stored transaction
  within 10 seconds, with the app not opened.
- **SC-004**: A fresh install shows a zero total, no transfers and a capture status that matches
  the real permission and setup state, every time.
- **SC-005**: 100% of synthetic golden and negative fixtures classify as expected in every
  automated parser run.
- **SC-006**: Zero transactions can be created in a release build from the synthetic demo messages.
- **SC-007**: The emulator demo goes from installed build to Home screenshot with one command.

## Assumptions

- The approved synthetic Banque Misr incoming fixture is the owner-supplied text; the outgoing
  (EGP 42) and card purchase (EGP 100) fixture bodies are synthetic texts built from the
  owner-supplied leading phrases. Real redacted messages are needed before Banque Misr is
  enabled in production (master document, Remaining blockers #4).
- The Banque Misr sender ID is `BanqueMisr` (master document). Emulator injection cannot use
  alphanumeric senders reliably, so development builds add one synthetic numeric demo sender.
- Fingerprint confirmation on Android uses the "first captured message is held for confirmation"
  flow (the master document's iOS variant). Selecting a message from the SMS list on Android
  needs READ_SMS and is left to F09. This is a milestone simplification for owner review, not a
  change to the decision.
- Transfer reference format: digits only, 8–20 long, provisional until real messages are seen.
- Today's total uses the SMS timestamp in Africa/Cairo, per the master document.
- READ_SMS and the catch-up scan are not part of this milestone; only RECEIVE_SMS is requested.
