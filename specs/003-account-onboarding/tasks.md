# Tasks: Optional SMS onboarding, account discovery and management

Status legend: [X] implemented and its automated tests ran and passed on this machine;
[ ] open (reason given).

- [X] T001 Ledger migration v2 `account.paused` (modules/ledger/.../Schema.kt)
- [X] T002 Discovery, approve, ignore, nickname, pause, track (modules/ledger/.../Ledger.kt, Models.kt, LedgerModule.kt, modules/ledger/index.ts) — tests compile; [ ] instrumented run pending a device
- [X] T003 Paused/ignored accounts excluded from matching (modules/sms-capture/.../InboxProcessor.kt); parser tests for other-bank suffix and tracked=false (packages/parser-core/src/decide.test.ts)
- [X] T004 Capture states incl. optional onboarding and iOS text (apps/mobile/src/home/captureState.ts, CaptureStatusCard.tsx)
- [X] T005 Skip persistence via shared settings file (apps/mobile/src/settings/*, i18n/languageStore.ts)
- [X] T006 Discovered accounts card, accounts screen, add-account options, generic manual setup (apps/mobile/src/accounts/*, setup/AccountSetupScreen.tsx)
- [X] T007 Navigation with header back and Android back (apps/mobile/App.tsx, components/AppHeader.tsx)
- [X] T008 Arabic and English strings (i18n/locales/{ar,en}/{capture,accounts,setup}.ts)
- [X] T009 App journey tests (apps/mobile/__tests__/accountJourney.test.tsx) and updated suites
- [ ] T010 Historical READ_SMS discovery — not implemented (permission flag + Play review needed)
- [ ] T011 Physical-device verification of RTL/LTR and the journey — phone disconnected
