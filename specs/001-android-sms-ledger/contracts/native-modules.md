# Contract: local Expo modules used by the app

All functions are async from JavaScript. No function returns or logs raw SMS text.

## `InstaShotLedger` (modules/ledger)

| Function | Returns |
| --- | --- |
| `getHomeSummary()` | `{ todayTotalPiasters, todayCount, latest: Txn[], review: { count, knownAmountPiasters, items: ReviewItem[] } }` |
| `listAccounts()` | `{ id, bankId, last4, tracked, fingerprintConfirmed }[]` |
| `addTrackedAccount(bankId, last4)` | account id; rejects anything but 4 ASCII digits |
| `confirmFirstMessage(txnId)` | `true` when the item's only signal was `fingerprint_unconfirmed`; inserts the fingerprint and moves the item to `confirmed` with trust `user_verified` |
| event `onLedgerChanged` | emitted after a commit or confirmation while the app process is alive (no payload) |

`Txn = { id, amountPiasters, occurredAt, counterpartyName, accountLast4, trust }`
`ReviewItem = { id, amountPiasters | null, occurredAt, signals: string[], confirmable: boolean }`

## `InstaShotSmsCapture` (modules/sms-capture)

| Function / event | Meaning |
| --- | --- |
| `getStatus()` | `{ permission: 'granted' | 'denied', keysReady, securityLevel: 'hardware' | 'software' | 'unknown', pendingInbox, bankEnabled, demoBuild }` |
| `requestSweep()` | enqueue the inbox worker (app-open sweep) and the 15-minute periodic sweep |

Permission prompting uses React Native `PermissionsAndroid` after the in-app disclosure; "blocked"
is derived from the request result (`never_ask_again`).

## Debug-only demo hook (absent from release builds)

Receiver `app.instashot.smscapture.DemoControlReceiver`, declared in
`modules/sms-capture/android/src/debug/AndroidManifest.xml`, exported but protected by
`android.permission.DUMP` (granted to `adb shell`, not to apps).

| Action (`-a`) | Effect | Result data |
| --- | --- | --- |
| `app.instashot.demo.SETUP` | add tracked Banque Misr account `1234` and confirm its fingerprint for the demo sender | `setup=ok` |
| `app.instashot.demo.STATUS` | run nothing; read counts | `confirmed=N review=N ignored=N today_total_piasters=N pending_inbox=N` |
