# Tasks: Bank account setup and transaction identifier matching

- [X] T001 Identifier rule schema, validation and `normalizeIdentifier` (packages/parser-core/src/{types,rulepack,identifiers}.ts); tests test/identifiers.test.ts
- [X] T002 Typed destination in classify/decide; missing destination → review (classify.ts, decide.ts); Banque Misr rule pack `identifiers` + fixtures
- [X] T003 Ledger v3 migration, typed identifiers, cards, appearance, keyed discovery (modules/ledger/.../{Schema,Models,Ledger,LedgerModule}.kt, index.ts) — instrumented tests compiled; [ ] execution pending a device
- [X] T004 Capture mapping (sms-capture ParsedMapper, InboxProcessor); JVM test updated
- [X] T005 Account setup form, help example, appearance picker, accounts management (apps/mobile/src/{setup,accounts}/*)
- [X] T006 Arabic/English strings (setup, accounts, home)
- [X] T007 App tests (logic, accountJourney, languageSwitch, alignment, integrity, HomeScreen)
- [X] T009 Review amendments: synthetic 1234 examples, claim of unassigned transfers on manual setup, one-owner triggers and resume/re-monitor conflict checks, v2 upgrade and rollback tests — instrumented tests compiled; [ ] execution pending a device
- [X] T010 Financial-integrity review: five early transfers, concurrent identifier claims, history kept when digits move, populated v2 upgrade; release isolation limited to module test source sets and packaged parser bundle scanned — instrumented tests compiled; [ ] execution pending a device
- [ ] T008 Physical-device verification (phone disconnected)
