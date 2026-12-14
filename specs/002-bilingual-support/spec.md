# Feature Specification: Permanent bilingual support (Arabic and English)

**Feature Branch**: `002-bilingual-support`

**Created**: 2026-12-12

**Status**: Draft

**Input**: User description: "Permanent bilingual support (Arabic and English) as a foundational
requirement of Insta Shot (constitution 1.2.0, principle XI). Arabic default on first launch; one-tap
globe button in the header showing "EN" while Arabic is active and "عربي" while English is active;
choice persists locally and works offline. Every existing screen and component localized. RTL for
Arabic, LTR for English, no startup flash, no loss of screen or input on switching. Mixed-language
content displays correctly. Currency, numbers, dates and times formatted per language. Financial data
never altered; parsing, ledger, totals, keys and capture independent of language. Centralized, typed,
per-feature translations; hardcoded strings prevented; missing translations fail CI. Android and iOS
configuration supported. Existing SMS, security, ledger and OCR contracts preserved."

## Governance

This feature implements the 2026-12-12 owner decision recorded in constitution 1.2.0 (principle XI
and Development Workflow step 6), the "Languages" row of the master document's Confirmed decisions,
its new "Bilingual (every feature)" acceptance criteria, and the Definition of Done in
docs/IMPLEMENTATION_PLAN.md. It delivers the language part of F02 early; the rest of F02 (tabs,
design system, app lock) stays in F02.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Merchant switches language with one tap (Priority: P1)

A merchant opens Insta Shot for the first time and sees it in Arabic, laid out right to left. A
family member who prefers English taps the globe button marked "EN" in the header; the whole app
switches to English, laid out left to right, immediately and without leaving the current screen.
Tapping the button again (now marked "عربي") switches back.

**Why this priority**: Language choice is the entry point for every other screen; without it no
English-speaking user can use the app.

**Independent Test**: Fresh install → Arabic RTL Home. Tap globe → English LTR Home on the same
screen. Tap again → Arabic RTL.

**Acceptance Scenarios**:

1. **Given** a fresh install, **When** the app opens, **Then** all text is Arabic, the layout is
   right-to-left, and the globe button shows "EN".
2. **Given** Arabic is active, **When** the merchant taps the globe button once, **Then** all text
   is English, the layout is left-to-right, and the button shows "عربي".
3. **Given** English is active, **When** the merchant taps the globe button once, **Then** the app
   returns to Arabic right-to-left.
4. **Given** the merchant is on the account setup screen with digits typed, **When** they switch
   language, **Then** they stay on the same screen and the typed digits are kept.

---

### User Story 2 - Language choice is remembered (Priority: P1)

The merchant chose English yesterday. Today, with no internet, they open the app and it opens in
English straight away, without first flashing Arabic or a mirrored layout.

**Why this priority**: A choice that resets is a broken switch; a flash of the wrong direction looks
broken to non-technical users.

**Independent Test**: Choose English, close the app fully, reopen offline: the first visible frame is
English LTR.

**Acceptance Scenarios**:

1. **Given** English was chosen, **When** the app restarts (also offline), **Then** it opens in
   English left-to-right on the first frame.
2. **Given** the stored choice is missing or unreadable, **When** the app starts, **Then** it opens
   in Arabic.

---

### User Story 3 - Every screen is complete and correct in both languages (Priority: P1)

Whatever the merchant sees — Home with today's total, the latest transfers, the review queue, the
SMS capture status, the permission disclosure, account setup, loading, empty and error states,
validation messages, confirmation actions, and the labels read by screen readers — exists in both
languages, with layout, spacing and alignment mirrored for the active direction.

**Why this priority**: A half-translated screen breaks trust in a money app.

**Independent Test**: Render each screen and state in both languages; no text from the other
language appears except financial data shown as received; layout direction matches the language.

**Acceptance Scenarios**:

1. **Given** either language, **When** any existing screen or state is shown, **Then** every
   interface text and screen-reader label is in that language.
2. **Given** English, **When** a transfer from an Arabic-named payer is listed, **Then** the Arabic
   name is shown exactly as received and the surrounding English line reads correctly.
3. **Given** Arabic, **When** an account suffix or reference with Latin digits is shown, **Then** it
   is shown exactly as received and reads correctly inside the Arabic line.
4. **Given** either language, **When** amounts, dates and times are shown, **Then** they use that
   language's digits and format (Arabic-Indic digits and "ج.م" in Arabic; Western digits and "EGP"
   in English).

---

### User Story 4 - Money is never affected by language (Priority: P1)

Switching language changes only how things are displayed. The recorded transfers, today's total,
the review queue, the encryption keys and the automatic capture of bank messages are exactly the
same before and after, and a bank message is understood the same way whatever language the app
shows.

**Why this priority**: Constitution principles II–V; a language preference must never touch money.

**Independent Test**: With transfers recorded, switch language back and forth: no record, total or
capture setting changes; the same SMS gives the same result in both languages.

**Acceptance Scenarios**:

1. **Given** a ledger with transfers, **When** the language is switched in either direction,
   **Then** no ledger write, capture change or key operation happens, and the total is the same
   value.
2. **Given** the same bank message, **When** it is processed while either language is active,
   **Then** the classification and stored values are identical.

---

### User Story 5 - Missing translations cannot ship (Priority: P2)

A developer adds a new label in Arabic only, or writes a text directly into a screen. The automated
checks fail and name the missing key or the hardcoded text.

**Why this priority**: Makes the permanent rule self-enforcing for every future feature.

**Independent Test**: Remove one English key or add a literal text to a screen: CI checks fail.

**Acceptance Scenarios**:

1. **Given** a key present in one language only, **When** checks run, **Then** they fail naming the
   key.
2. **Given** a user-facing literal text in a screen, **When** checks run, **Then** they fail naming
   the file.
3. **Given** a translation whose placeholders differ between languages, **When** checks run,
   **Then** they fail.

---

### Edge Cases

- Stored language value is corrupted or from an unknown language → Arabic.
- Switching language while a dialog (permission disclosure) is open → dialog stays open, now in the
  new language and direction.
- Text from the bank (names, references) mixes scripts → each piece is isolated so punctuation and
  digits do not jump to the wrong side.
- Device system language is English but the merchant never chose → Arabic (first launch default).
- Screen reader: the globe button announces the action ("Switch to Arabic" / "التبديل إلى
  الإنجليزية"), not just "EN".
- Very long English strings vs short Arabic ones → layout wraps without clipping amounts.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST provide complete Arabic and English interfaces for every existing screen,
  state, message and accessibility label (Home, transfer list, review queue, capture status,
  permission disclosure, account setup, loading, empty, error, validation and confirmation).
- **FR-002**: On first launch the app MUST use Arabic regardless of the device language.
- **FR-003**: A globe button in the app header MUST switch language with one tap; it MUST show "EN"
  while Arabic is active and "عربي" while English is active, use a vector globe icon, have a touch
  target of at least 48 by 48 points, and announce the switch action to screen readers.
- **FR-004**: The chosen language MUST be stored on the device, work without network, and be applied
  before the first frame on every start.
- **FR-005**: Layout direction MUST be right-to-left for Arabic and left-to-right for English,
  including alignment, spacing, ordering of row items and any directional icons, and MUST change
  with the language without restarting the app or losing the current screen or input.
- **FR-006**: Amounts, numbers, dates and times MUST be formatted for the active language; Arabic-
  Indic digits MUST be accepted in all input in both languages.
- **FR-007**: Original SMS text, sender names, payer names, reference numbers and account suffixes
  MUST be shown exactly as received, isolated for correct bidirectional display.
- **FR-008**: Changing language MUST NOT write to the ledger, change totals, touch encryption keys,
  or change SMS capture behaviour; bank message parsing MUST NOT depend on the UI language.
- **FR-009**: All user-facing text MUST come from central, typed translation resources organized by
  feature; there MUST be no hardcoded user-facing text in screens or components.
- **FR-010**: Automated checks MUST fail when a key is missing in either language, a value is empty,
  placeholders differ between languages, or a screen contains hardcoded user-facing text; these
  checks MUST run in CI.
- **FR-011**: Android and iOS app configuration MUST both declare Arabic and English and MUST NOT
  force a permanent layout direction.

### Key Entities

- **Language preference**: the merchant's chosen interface language (Arabic or English), stored
  locally on the device; absent means Arabic. Not financial data, never sent off the device.
- **Translation resource**: per-feature set of keyed texts with an Arabic and an English value.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of user-facing texts and screen-reader labels exist in both languages (automated
  parity check passes; zero hardcoded texts reported).
- **SC-002**: Switching language takes one tap and completes in under 1 second, with the current
  screen and input preserved.
- **SC-003**: After a restart, 100% of launches show the chosen language and direction on the first
  frame.
- **SC-004**: Switching language 10 times in a row changes zero ledger records and leaves the total
  identical.
- **SC-005**: The same bank message produces identical stored results under either language in 100%
  of fixture cases.
- **SC-006**: A missing or mismatched translation is caught by automated checks in 100% of seeded
  test cases.

## Assumptions

- "Transaction history" in this milestone is the latest incoming transfers list on Home; a separate
  history tab arrives with F10 and must be bilingual under the same rules.
- There are no confirmation dialogs today other than the permission disclosure and the "I checked it
  in my bank app" confirmation; both are covered.
- The app name "Insta Shot" is a brand name and is not translated; the Arabic interface shows the
  Arabic rendering "إنستا شوت" as the header title.
- Background capture shows no user-facing text except a minimal foreground notice on Android 8–11
  that contains only the brand name; it is unaffected by language.
- iOS native modules are not built yet (F08); this feature verifies iOS app configuration only.

## Amendment 2026-12-14: alignment regression on Android

- **Cause (confirmed in RN 0.88 source):** Fabric's Android `TextLayoutManager.getTextAlignment`
  compares the paragraph direction (the text node's Yoga direction, `ParagraphShadowNode.cpp:81`)
  with the script direction. Under our RTL root, `textAlign: 'right'` becomes `Gravity.LEFT`, which
  left-aligned Arabic text. `'start'` (the default branch) resolves to right in RTL and left in LTR.
- **Rule:** app text uses `DirText` (`textAlign: 'start'`); physical `left`/`right` are forbidden
  for app text (tested in `__tests__/alignment.test.tsx`).
- **Status:** source-level fix in place; the device screenshot of 2026-12-14 02:40 predates the fix
  (applied 02:47). Physical verification pending.
- **Test timing:** under parallel load on the 4-core/8 GB dev machine the first, cold test of the
  App-level suites exceeded Jest's 5 s default (`artifacts/jest-run-4.log`); the app's Jest config
  uses `testTimeout` 20 s and `--maxWorkers=2`.
