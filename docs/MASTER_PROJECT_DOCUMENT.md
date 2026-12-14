# Insta Shot — Master Project Document

Dec 10, 2026 · @saher

## Product scope and confirmed decisions (V1)

Insta Shot V1 is one production release built complete from day one, with a closed beta inside the release process; this section is the single source of truth for scope and decisions.

**Primary requirement: hands-off incoming transfer recording (Android and iOS)**

1. The merchant configures bank and account once.
2. The merchant closes the app, locks the phone and puts it away.
3. Several incoming transfer SMS arrive during the day.
4. With no app open, no unlock, no notification tap and no per-message confirmation, supported transfers are captured, processed and stored locally.
5. At the end of the day, every successfully captured transfer and the correct total are already in the app.

Known platform limits on this requirement (force-stop, restart before first unlock, background restrictions, failed delivery) are tracked in the Release risk register; any failure to meet it is reported there as a release risk.

**In scope (V1)**

- Automatic incoming transfer recording from bank SMS: NBE, Banque Misr, CIB, each enabled separately
- Multiple accounts and cards, with tracked and excluded selection
- Bulk screenshot OCR (200+ images) through the provider-independent `OcrEngine` contract, with a mock engine until the real engine is delivered
- Review queue, duplicate prevention and message anomaly detection
- Local encrypted storage, encrypted backup and restore
- Excel workbooks: create, import, reopen, append without duplicates, export, share
- Google and Apple sign-in; multiple devices per account, no sync
- Biometric app lock; optional transfer notifications with details hidden on the lock screen
- First month free; existing records stay readable after the trial
- Privacy-preserving analytics and sanitized crash reports
- Permanent Arabic and English support in every feature: Arabic default with right-to-left layout, English with left-to-right layout, one-tap in-app language switch

**Deferred**

- Expense and outgoing tracking, balance-based gap detection, bank statement reconciliation
- Mobile wallets (Vodafone Cash and others), cloud sync of financial data, Strict mode
- OCR delivery decisions until the OCR developer delivers: on-device versus remote, OCR hosting, any image transmission, privacy exceptions, provider authentication, final performance and cost targets
- Pricing, billing implementation and owner admin dashboard: built last
- Anything outside the in-scope list; later features follow customer feedback

**Confirmed decisions**

| Area | Decision |
| --- | --- |
| Release | Complete production app from day one; closed beta in the release process; no prototype phase |
| Mobile | React Native + TypeScript, Expo SDK 58 development builds, EAS Build; Kotlin and Swift as local Expo modules; Expo Go not used |
| Backend | Node.js + TypeScript (Fastify) and PostgreSQL: authentication, trial and subscription state, rule packs, approved operational analytics |
| Hosting | API on a Hetzner Cloud VPS, database on Neon Postgres (see Minimal backend) |
| Financial data | On device only: transactions, messages, sheets and backups |
| Local database | Native Ledger module, SQLite + SQLCipher, shared by foreground and background |
| Parser | Shared TypeScript parser-core; standalone Hermes in background hosts, subject to compatibility checks |
| OCR | Delivery method undecided until the OCR component is delivered; app built on a provider-independent `OcrEngine` with a mock engine; no remote transmission of screenshots or extracted data is authorized; any future exception needs an approved constitution amendment |
| Sign-in | Google on Android and iOS, Apple on iOS |
| Minimum OS | Android 8.0 (API 26), iOS 17.0; software-only Android key storage allowed with a setup notice |
| Transaction scope | Incoming customer transfers and their reversals only |
| Auto-recording | Only when bank, type, amount and destination account are reliably identified and no anomaly is found; otherwise review queue |
| Trust | SMS-derived records are "bank SMS"; "bank-verified" only after the user's independent confirmation |
| Banks | NBE, Banque Misr, CIB; each enabled in production only after its acceptance criteria pass |
| App lock | Biometric or device credential on by default; Insta Shot PIN fallback |
| Notifications | Optional; lock screen hides amount and names |
| Devices | Multiple devices per account; each keeps its own local data |
| Rooted devices, emulators | Local features work; emulators allowed in development builds; production blocks server sign-in only for modified apps |
| Analytics | Allow-listed counters and sanitized crash reports; never SMS text, screenshots, account identifiers, references or amounts |
| Trial | First month free; after it ends, existing records stay readable and exportable |
| Brand | Insta Shot is the working name; trademark check in release preparation |
| Dependencies | Exact versions verified against official docs and pinned at repository setup |
| SMS onboarding (2026-12-14) | Optional: the merchant may skip it; other features never require SMS permission or an account |
| Account discovery (2026-12-14) | Incoming transfers to unknown accounts are held outside totals and offered for selection (never auto-monitored); approval keeps the first-message confirmation; ignored accounts' pending transfers are removed; manual addition remains the fallback; historical READ_SMS discovery is approved behind its own consent and build flag, not yet built |
| Account identifiers (2026-12-14, spec 004) | Manual setup on any platform: bank, optional name, the digits shown in the transfer SMS, optional linked cards where the bank rule supports them, color and icon. Each bank rule declares identifier kinds (account or card suffix), lengths, masks and separators; matching uses bank + kind + digits only; ambiguity or a missing identifier goes to review. Never full numbers, IBAN, CVV, PIN, OTP, credentials or balances; no OCR for setup |
| Accounts (2026-12-14) | Several accounts per bank; optional nickname (display only); pause/resume (messages while paused are not recorded or backfilled) |
| App size (2026-12-14) | Target below 50 MB download per device on Google Play (ABI splits via App Bundle); claimed only from a real release measurement |
| Languages (2026-12-12, permanent) | Arabic and English in every user-facing feature; Arabic on first launch; one-tap globe switch in the app header (shows "EN" in Arabic, "عربي" in English); choice stored locally on the device; translations bundled in the app (offline) through i18next with typed per-feature resources and CI key-parity checks; layout direction switched in JavaScript without a native restart; financial data (SMS text, names, references, account suffixes) never translated; parsing, ledger, totals, keys and capture independent of language |

## Authentication

Users sign in with Google; there are no Insta Shot passwords, so password brute force and credential stuffing are removed by design.

**Providers**

- **Android:** Google sign-in through Credential Manager (Sign in with Google).
- **iOS:** Google sign-in **and** Sign in with Apple. App Store guideline 4.8 requires an equivalent privacy-focused login when an app offers a third-party login like Google. To verify against the current guideline text before submission.

**Token design**

1. The app obtains a Google (or Apple) **ID token** on the device.
2. The app sends it once to `POST /auth/exchange` with a device public key and an app-integrity token.
3. The backend verifies signature, `aud`, `iss`, `exp` and `nonce`, then issues its own tokens.
4. **Access token:** JWT, 10 minutes, kept in memory only.
5. **Refresh token:** opaque, 30 days, stored in Android Keystore or iOS Keychain (`ThisDeviceOnly`), single use with rotation.
6. Every refresh request is signed with the device private key, which never leaves the secure hardware.

**What the account is for**

- Identity, subscription entitlement, trial eligibility, device list and remote sign-out.
- The account holds **no transaction data**. Financial records stay on the phone.

**Offline behaviour**

- Bank SMS import and viewing data keep working offline.
- Capture and processing never stop because a session expired offline; only server features (account, devices, rule updates, subscription) need a valid session. Subscription enforcement and its offline grace period are decided with billing.

## Auth security threat model

Every attack below has a named control and a test; a control without a test does not count as done.

| Threat | Control | Test |
| --- | --- | --- |
| Brute force / credential stuffing | No passwords; Google and Apple handle account login and their own 2FA | N/A by design |
| Flooding `/auth/exchange` or `/auth/refresh` | Rate limits per IP, per device and per account (e.g. 10/min, 100/day), exponential backoff, temporary block after repeated failures | Load test returns HTTP 429 after limit |
| Forged or stolen Google ID token | Verify signature with Google keys, `aud` = our client IDs, `iss`, `exp`, one-time `nonce` | Tampered, expired and wrong-audience tokens rejected |
| Replay of an old token or request | Nonce stored and burned on use; signed refresh requests with timestamp ±5 min | Replayed request rejected |
| Stolen refresh token | Single-use rotation; reuse of an old token revokes the whole device session (reuse detection) | Reusing a rotated token logs the device out |
| Token copied to another phone | Refresh bound to a hardware-backed device key | Request signed by another key rejected |
| Modified or fake app calling the API | Play Integrity API (Android) and App Attest (iOS) on exchange and periodically | Emulator / repackaged build denied |
| Man-in-the-middle | TLS only, HSTS on the API, certificate pinning with backup pins | Proxy with custom CA cannot read traffic |
| Lost or shared phone | App lock with biometrics/PIN on by default; remote sign-out of a device from account settings | Revoked device cannot refresh |
| Trial abuse with many Google accounts | Trial tied to store account via intro offer, plus device attestation signal | Second account on same device gets no new trial |
| Data leak through logs or analytics | No tokens, SMS text, amounts or names in logs; crash reports scrubbed | Log scan test in CI |
| Server compromise | Server stores no financial data; secrets in a managed secret store; least-privilege DB user | Security review before launch |

**Security baseline**

- Follow OWASP MASVS (mobile) and OWASP ASVS level 2 (API) as the checklist.
- Dependency scanning and secret scanning in CI.
- External penetration test before public launch.

## Minimal backend

The backend handles identity, devices, trial and subscription state, signed bank rule packs and approved operational analytics; it never stores financial records or Excel sheets.

**Responsibilities**

- Verify Google and Apple ID tokens; issue, rotate and revoke sessions
- Store users, devices, sessions, trial and subscription state
- Rate limiting, app attestation checks, audit log of auth events
- Serve signed bank rule packs and per-bank production switches
- Receive allow-listed, anonymous operational counters
- Receive store subscription notifications (when billing is built)

**Hosting options (checked December 2026)**

| Option | Approx. monthly cost | Notes |
| --- | --- | --- |
| Hetzner Cloud shared-vCPU VPS (CX class) running the API in Docker | About €5–6; Hetzner raised prices twice in 2026, confirm in the console | Cheapest compute; we handle OS updates; EU regions ([review](https://betterstack.com/community/guides/web-servers/hetzner-cloud-review/)) |
| Neon Postgres, Free then Launch | $0 to start; Launch is usage-based at about $0.106 per compute hour, no monthly minimum | Managed backups, scale to zero ([Neon pricing](https://neon.com/pricing)) |
| Postgres on the same VPS | No extra cost | Cheapest; we own backups and upgrades |
| Managed app platforms | Higher per service | Less operations work, more cost |

Decision: **Fastify API (Node.js LTS, TypeScript) on one Hetzner VPS in Docker, PostgreSQL on Neon in the nearest EU region.** Expected early cost is roughly €6–15 a month. Move Postgres onto the VPS only if Neon cost grows; add a second VPS behind a load balancer when traffic needs it. The parser and shared types come from the same TypeScript packages as the app.

**Endpoints**

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/auth/nonce` | One-time nonce for the sign-in request |
| POST | `/auth/exchange` | Provider ID token + device key + attestation → session |
| POST | `/auth/refresh` | Signed refresh, rotates tokens |
| POST | `/auth/logout` | Revoke current device |
| GET | `/me` | Profile, trial and entitlement state |
| GET | `/me/devices` | List signed-in devices |
| DELETE | `/me/devices/{id}` | Remote sign-out |
| DELETE | `/me` | Delete account (required by both stores) |
| GET | `/rules/banks` | Signed bank rule packs with version |

Also: `GET /me/entitlement` (trial and subscription state) and `POST /analytics/events` (allow-listed counter names only; anything else is rejected).

## Bank SMS on Android

Android import uses a manifest SMS receiver, which works with the app closed and after reboot, but needs a Google Play SMS permission exception that may be refused.

**Permissions**

- `RECEIVE_SMS`: new messages (required)
- `READ_SMS`: catch-up scan after reboot or any delivery gap, plus optional history import at setup (required for durable recovery)
- `POST_NOTIFICATIONS`: "500 EGP received" alerts (optional)

**Flow**

1. Manifest `BroadcastReceiver` for `SMS_RECEIVED_ACTION`, marked Direct Boot aware. It is exempt from the Android 8 implicit-broadcast limits.
2. Rebuild multipart messages; capture sender, body, timestamp, SIM slot.
3. Drop immediately if the sender is not in the bank sender list. Non-bank text is never stored.
4. Seal the message with the ingest public key and write it to the inbox journal.
5. Start an expedited WorkManager worker that runs the parser bundle and commits the transaction within seconds. Sweeps on unlock, on schedule and on app open process anything left (see Encrypted storage and background processing).

**Behaviour by state**

| State | Result |
| --- | --- |
| App closed / swiped away | Works |
| Screen locked | Works |
| After reboot | Works, no boot receiver needed |
| User pressed Force stop | Stops until the app is opened again |
| Aggressive OEM battery manager (Xiaomi, Oppo, Realme, Infinix, Tecno) | May block; setup screen guides user to Autostart / battery settings. Must be device-tested |

**Google Play**

- Apply under the "SMS-based money management" exception with the Permissions Declaration Form and a demo video.
- Submit on the internal testing track early, before other features are finished.
- The SMS module sits behind a build flag so the app can ship without it if refused.
- Do **not** use NotificationListenerService to read SMS notifications: Play policy forbids deriving SMS data through other APIs.

**Fallback if refused**

- User shares a bank SMS to Insta Shot from the messages app (Android share sheet). Manual, but allowed.

## Bank SMS on iOS

iOS import relies on a Shortcuts personal automation that passes each bank message to an Insta Shot App Intent; it needs real-device validation before it is promised to users.

**Setup (one time, guided by an in-app video)**

1. User installs the Insta Shot shortcut from an iCloud link.
2. User creates a personal automation: trigger **Message**, filter **Message Contains** a bank phrase, **Run Immediately** on, notify off.
3. The automation passes the message content and sender to the `ImportBankMessage` App Intent.

**App Intent rules**

- `openAppWhenRun = false`, so it runs in the background without unlocking.
- Rejects any message that does not match a known bank sender or phrase; nothing else is saved.
- Seals the message with the ingest public key into the App Group inbox (`completeUnlessOpen`, so files can be created while locked).
- Runs the parser bundle in JavaScriptCore and commits to SQLCipher within the intent when keys are usable; does not start the React Native runtime.
- Anything not committed is processed by the next sweep (background task or app open).

**Must be validated on real iPhones (iOS 17, 18, 26)**

- [ ] Full message body reaches the intent, including long and multipart SMS
- [ ] Alphanumeric senders (NBE, CIB, BanqueMisr) can trigger the automation
- [ ] One automation with a shared phrase (e.g. EGP) covers all three banks
- [ ] Works with the app killed
- [ ] Works with the phone locked
- [ ] Behaviour after reboot, before first unlock
- [ ] Messages filtered to Unknown Senders or Transactions still trigger
- [ ] No confirmation prompt appears with Run Immediately on

**Fallback**

- Missed messages cannot be recovered automatically on iOS; gap detection and its limits are in "iOS: recovery of missed messages" below.

## Parsing, accounts and duplicates

One TypeScript parser reads versioned bank rule packs, so adding a bank means adding rules and test messages, not code.

**Rule pack (per bank, JSON, signed)**

- Sender IDs (e.g. `NBE`, `CIB`, `BanqueMisr`)
- Templates per message type, Arabic and English
- Field patterns: amount, currency, account/card last digits, date, time, reference, balance
- Version number and a set of anonymized sample messages used as tests

**Classification of each message**

| Message type | Action | Original text kept? |
| --- | --- | --- |
| Incoming customer transfer (InstaPay or bank transfer credit) | Save as transaction, counted in totals | Yes, encrypted |
| Reversal of a recorded incoming transfer | Link to the original and mark it reversed | Yes, encrypted |
| Incoming message that cannot be classified with confidence | Review queue, excluded from totals until resolved | Yes, encrypted |
| Outgoing transfer, ATM withdrawal, cash deposit, card purchase, bank fee, purchase refund | Ignore | No |
| Balance notification | Ignore; never used to infer transactions | No |
| OTP, promotional, any other message | Ignore | No |

**Parsing rules**

- Accept Arabic-Indic digits (١٥٠٠) and separators (٬ ٫) as well as 1,500.00.
- Store amounts as integer piasters, never floating point.
- Use the SMS timestamp in Africa/Cairo, including daylight saving time.
- A field not found stays empty with a reason; nothing is invented.

**Account matching**

- The user registers accounts: bank, alias, masked identifiers (account last 4, card last 4, IPA, wallet phone), tracked yes/no.
- Exact match on bank + identifier to one tracked account → saved to that account.
- Match to an excluded account → ignored (kept only as a hidden counter).
- No match, or more than one match → **Unassigned** list for the user to decide. Never guessed.

**Duplicate prevention**

- Duplicate prevention, reversal linking and the review queue are specified in Transaction processing reliability.

## Data model

Data is split in two: the server knows who the user is, the phone knows the money.

**Server (identity only)**

| Entity | Key fields |
| --- | --- |
| `User` | id, provider (google/apple), provider\_sub, email, created\_at, deleted\_at |
| `Device` | id, user\_id, platform, public\_key, attestation\_status, last\_seen\_at, revoked\_at |
| `Session` | id, device\_id, refresh\_hash, rotated\_from, expires\_at, revoked\_at |
| `Entitlement` | user\_id, trial\_started\_at, trial\_ends\_at, plan, status |
| `AuthEvent` | id, user\_id?, device\_id?, type, ip\_hash, created\_at (no tokens) |

**Phone (SQLite + SQLCipher, key in Keystore/Keychain)**

| Entity | Key fields |
| --- | --- |
| `Bank` | id, name, sender\_ids, rule\_pack\_version, enabled. BankFingerprint: account\_id, sender\_id, template\_id, skeleton\_hash, service\_centre?, confirmed\_at |
| `Account` | id, bank\_id, alias, tracked, auto\_import\_enabled |
| `AccountIdentifier` | id, account\_id, kind (account\_last4, card\_last4, ipa, wallet\_phone), value |
| `IngestItem` | id, source (sms\_android, sms\_ios, share, paste), sender, raw\_body (encrypted), received\_at, delivery\_key (unique), state (sealed, processing, committed, ignored, review), lease\_until, attempts, error |
| `SmsEvidence` | id, ingest\_item\_id, bank\_id, message\_type, parsed\_fields\_json, confidence, dedup\_hash |
| `Transaction` | id (UUID), amount\_piasters, currency, account\_id?, occurred\_at, reference?, status (confirmed, review, unassigned, reversed), reversal\_of?, trust (bank\_sms, user\_verified, screenshot), risk\_signals, created\_at, edited\_at |
| `TransactionEdit` | id, transaction\_id, field, old\_value, new\_value, edited\_at |

**Retention**

- `raw_body` is kept so a message can be re-parsed after a rule fix; the user can turn this off.
- Ignored message types and excluded-account messages keep no body; only a count per type is kept.

## Encrypted storage and background processing (V1)

In V1 every bank message is captured, encrypted and turned into a transaction automatically in the background, also while the phone is locked; the one gap is the time after a reboot before the first unlock.

**How the phone decrypts while locked**

Decrypting does not need an unlocked screen; it needs the private key to be usable. In V1 the ingest private key and the database key are set to "available after first unlock": once the user has unlocked the phone once since it was turned on, background code can use them while the screen is locked. They are not tied to biometrics (Strict mode is deferred).

Before the first unlock after a reboot, no key can be used. A message can then only be sealed with the public key, which is always available, and it waits until the first unlock. So the sealed inbox is a safety journal and the before-first-unlock fallback, not an extra step that delays processing.

**Keys**

| Key | Purpose | Android | iOS | Usable |
| --- | --- | --- | --- | --- |
| Database key (random 256-bit) | Encrypts the SQLCipher database | Wrapped by a non-exportable Keystore AES-256-GCM key with no user-authentication flag | Keychain item `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`, written by our Swift module | After first unlock, screen locked or not |
| Ingest private key | Opens sealed inbox records | Keystore RSA-2048 (OAEP), non-exportable, no user-authentication flag | Secure Enclave P-256, after-first-unlock, this device only | After first unlock |
| Ingest public key | Seals records at capture | Copy in app storage and in device-encrypted storage | Copy in the App Group container | Always, also before first unlock |

Keys are written by our own native modules, not `expo-secure-store`, because its after-first-unlock-this-device-only option is deprecated and we need that exact class.

**Lifecycle of one message**

1. **Arrive:** the Android receiver or the iOS App Intent gets sender and body. Messages from non-bank senders are dropped in memory and never written.
2. **Seal and journal:** a fresh AES-256-GCM key encrypts the record and the ingest public key wraps that key. One file, named by its delivery key, is written and synced to the inbox: Android credential-encrypted app storage (device-encrypted storage before first unlock); iOS App Group folder with `completeUnlessOpen`. From here the message is durable.
3. **Process at once when keys are usable:** the parser bundle runs in the background host (see Shared parser runtime), opens the record and classifies it.
4. **Commit:** supported incoming transfers, linked reversals and review items are written with their encrypted original text in one database transaction. Ignored types are counted only; their text is never written to the database.
5. **Clean:** after the commit (or after classification as ignored), the inbox file is deleted.
6. **Sweeps:** any record left behind is processed on first unlock (Android `ACTION_USER_UNLOCKED`), by the periodic background task, and on every app open.

**What is kept and what is deleted**

- **Original SMS in the phone's messages app:** never modified or deleted. Insta Shot has no write access: on Android it does not request `WRITE_SMS` and is not the default SMS app; on iOS apps cannot access Messages.
- **Encrypted copy inside Insta Shot:** kept only for incoming transfers, their reversals and review items, in the `IngestItem` table of the encrypted database, for the life of the transaction.
- **Ignored messages** (outgoing, ATM, deposits, purchases, fees, refunds, balance, OTP, promotional): sealed for seconds in the inbox, then deleted after classification; only a count per type remains.
- **Inbox:** an internal processing queue only. Deleting an inbox file removes a temporary copy, never the database record.
- Stored copies are removed only when the user deletes that data, deletes the account, or uninstalls the app.

**Behaviour by device state**

| State | Android | iOS |
| --- | --- | --- |
| Unlocked, or locked after first unlock | Captured and processed within seconds | Captured and processed within seconds inside the App Intent (device test) |
| After reboot, before first unlock | Direct Boot aware receiver seals the message into device-encrypted storage (device test); processed on first unlock. Catch-up scan with `READ_SMS` as second net | Depends on whether iOS runs the automation in this state (device test). If it runs: sealed and processed after unlock. If not: see iOS recovery below |
| App lock on, app not opened | No effect on capture or processing | No effect |
| App force-stopped (Android) or swiped away (iOS) | Receiver stops until the app is opened again (Android rule) | App Intent launch by Shortcuts must be device-tested; periodic background task stops until reopen |
| User opens the app | Biometric or PIN prompt before any data shows | Face ID / Touch ID or passcode prompt |

**Biometric app lock (V1, on by default)**

- Prompts on cold start and after 60 seconds in background; the app switcher shows a privacy screen.
- Device has a screen lock but no biometric sensor, or nothing enrolled: the device PIN, pattern or password prompt is used.
- Device has no screen lock at all: an Insta Shot PIN (6 digits), stored as a salted slow hash keyed by a Keystore/Keychain key, with growing delays; after 10 failures the user must sign in with Google or Apple again.
- The lock gates the user interface only. Strict mode (keys behind biometrics) is deferred to a later phase.

**iOS: recovery of missed messages**

Automatic recovery of an SMS that the automation did not deliver is not possible on iOS; V1 warns the user instead and never creates a transaction it did not read.

- **No API:** Apple has no supported public API to hand past SMS to a third-party app. The newer Shortcuts message search actions open the Messages app; they do not return message text to apps.
- **When it can happen:** only if the automation does not run, most likely after a reboot before first unlock, including a phone that ran out of battery and receives a backlog of SMS at boot.
- **Reboot notice:** on the first app open after a reboot, the app shows the time window in which messages may have been missed and suggests checking the bank app. No amount is inferred.
- **Automation health notice:** if automatic import is enabled and no bank message has arrived for a set number of days, the app asks the user to check the automation.
- **Unavoidable limit:** a message iOS never handed to Insta Shot cannot be imported automatically. The user can paste it; this is the only manual path and is needed only for these gaps.
- Balance-based detection is not used: merchants use the same account for other activity, so balance changes cannot identify customer transfers.

**Storage hygiene**

- Database and inbox are excluded from Android Auto Backup and iCloud backup, because keys cannot be restored on another device. Backups use the password-encrypted export.
- The database is owned by the native Ledger module (see Shared parser runtime) over a single SQLCipher build, in WAL mode with a busy timeout, so concurrent writers wait instead of failing.
- No SMS text, amounts or keys in logs or crash reports.

## Delivery and processing guarantees

Insta Shot guarantees processing only for messages it has persisted; every message falls into one of three outcomes, and each has a defined recovery.

| Outcome | Meaning | Android | iOS |
| --- | --- | --- | --- |
| 1. Persisted in the encrypted queue | Sealed inbox file written and synced | Always processed: immediate worker, unlock sweep, scheduled sweep, app open | Always processed: App Intent, background task, app open |
| 2. Delivered but not persisted | The OS ran our code, but the process died, storage was full or sealing failed before the write | Recovered by the catch-up scan of bank SMS since the last checkpoint (`READ_SMS`) | Lost. Counted as a capture failure (no content). Sealing is the first operation and takes milliseconds to keep this window small |
| 3. Never delivered | The OS did not run our code: force-stop, OEM block, permission revoked, automation off or not triggered | Recovered by the catch-up scan on the next run, because the SMS is still in the phone's inbox | Not recoverable. Reboot and health notices warn the user; nothing is inferred |

The catch-up scan reads only bank sender threads since the last checkpoint and feeds the same idempotent pipeline, so it cannot create duplicates.

**Before and after the first unlock following a restart**

| Phase | Android | iOS |
| --- | --- | --- |
| Restart, before first unlock | Credential storage and Keystore keys are unusable. The Direct Boot aware receiver seals bank messages into device-encrypted storage with the public key (device test). No parsing | Keychain items and the database are unusable. If Shortcuts runs the automation (device test), the App Intent seals into the App Group with `completeUnlessOpen`. No parsing |
| First unlock | `ACTION_USER_UNLOCKED` starts a worker that processes sealed records; the catch-up scan covers anything the receiver missed | The next App Intent run, background task or app open processes sealed records |
| After first unlock, locked or unlocked | Processed within seconds | Processed within seconds inside the App Intent |

## Shared parser runtime

One TypeScript parser runs in three hosts without an active React Native session; the parser only computes, and each host does the input and storage work.

- **Package** `@instashot/parser-core`: pure TypeScript with no React Native, Node, network, `Intl` or locale-dependent date APIs. Input: message JSON and rule pack. Output: classification JSON. Deterministic.
- **Build:** compiled to one ES2020 bundle plus Hermes bytecode, shipped inside the app. The bundle hash and rule pack version are stored with every transaction.

| Host | Engine | Started by |
| --- | --- | --- |
| App screens | Hermes inside React Native | User opens the app |
| Android background | Standalone Hermes runtime created from C++ in our native module; no React Native bridge or UI | Expedited WorkManager worker |
| iOS background | Standalone Hermes runtime in the App Intent | Shortcuts automation |

- **Why Hermes everywhere:** it is already in the app binary and gives the same language behaviour in all three hosts.
- **Fallback** if standalone Hermes proves unstable: JavaScriptCore on iOS (system framework) and an embedded QuickJS on Android. Not `androidx.javascriptengine`: its sandbox depends on the WebView version on each device, which is risky on old Android 8 phones.
- **Guard:** the golden message corpus runs on every engine in CI; a release is blocked on any difference.
- **Database:** JavaScript never runs SQL in the background. A native Ledger module (Kotlin and Swift over SQLCipher) owns the schema, migrations and a fixed commit operation; the app screens read through the same module. One SQLCipher build is linked, so `expo-sqlite` is not used.
- **Version safety:** if the app was updated but not opened and a migration is pending, the Ledger module runs it before committing; if it cannot, the record stays sealed.

## Transaction processing reliability

Every step is idempotent, so retries, crashes, duplicate deliveries and parallel workers end in one record, and totals count transactions, never evidence.

**Identity keys**

| Key | Built from | Prevents |
| --- | --- | --- |
| Delivery key | Android: sender + bank send time from the SMS (`date_sent`) + body hash. iOS: sender + body hash + capture time | The same delivery processed twice (receiver plus catch-up scan, retries, two workers) |
| Bank reference key | Bank + transfer reference in the text | One transfer recorded twice from two messages, or later from SMS and screenshot |
| Content key | Sender + normalized body hash | Used only when there is no reference |

**Rules**

1. `IngestItem.delivery_key` is unique; a second delivery is a no-op.
2. `(bank, reference)` is unique; a second message for the same transfer becomes extra evidence on the same transaction and adds nothing to totals.
3. No reference and the same content key within 10 minutes: the second record goes to the review queue as a possible duplicate, excluded from totals until the user decides. Different text or time: separate transactions, so legitimate transfers with identical amounts are kept.
4. Each commit is one SQLite transaction (`BEGIN IMMEDIATE`, insert-on-conflict-do-nothing) covering ingest state, transaction and evidence link.
5. Workers claim a record with a lease (`state = processing`, `lease_until`); expired leases are reclaimed, and the unique keys make a double claim harmless.
6. If deleting the inbox file fails after commit, the next sweep finds the committed delivery key and only deletes the file.
7. Totals = sum of `confirmed` transactions that are not reversed. Evidence rows (SMS now, screenshots later) are never summed.

**Reversals**

- Linked automatically only when the reversal message carries the original reference: the original is marked reversed and leaves the totals; both records stay.
- Without a reliable identifier the reversal goes to the review queue; the original is untouched until the user links them.

**Review queue**

- Holds low-confidence incoming messages, unknown formats from bank senders, possible duplicates, unlinked reversals and unassigned accounts.
- Excluded from reconciliation totals until resolved; shown with its own count and amount.

## Message fingerprinting and anomaly detection

Every bank SMS is checked against approved templates and the merchant's confirmed fingerprint; a clean check allows automatic recording, any anomaly sends it to review, and no check proves that a message came from the bank.

**Approved templates**

- Shipped and updated only as signed rule packs; each template defines sender IDs, structure skeleton, required fields, reference format and language.
- Never learned from received messages. The first message from a bank is never trusted automatically.

**Merchant fingerprint (setup)**

1. The user picks the bank and the account to track.
2. The user selects one credit message they checked independently in the bank app or statement. Android: chosen from the SMS list. iOS: the first message captured after setup is held for this confirmation.
3. The message must match an approved template; otherwise it cannot be used.
4. Stored fingerprint: sender ID, template ID, structure skeleton hash, destination identifier and, on Android, the SMS service-centre number.
5. Until a fingerprint is confirmed, every message from that bank goes to review.

**Anomaly signals**

| Signal | Check | Result |
| --- | --- | --- |
| Unexpected sender | Sender not in the template's IDs, or different from the fingerprint | Review |
| Unexpected structure | Skeleton matches no approved template | Review |
| Invalid reference | Reference fails the bank's format | Review |
| Conflicting reference | Same reference with a different amount, date or account | Both to review |
| Unexpected destination | Identifier not registered | Unassigned review; excluded account is ignored |
| Suspicious duplicate | Same content key within 10 minutes and no reference | Review |
| Screenshot conflict | Screenshot and SMS share a reference but differ in amount, date or names | Review |
| Service-centre change (Android) | Different service-centre number for that sender | Review |
| Links or extra phone numbers | Not part of the approved template | Review |

**Outcome**

- **Auto-recorded** (`confirmed`, trust "bank SMS"): bank enabled, template matched, amount and credit type parsed, destination is a tracked account, no signal raised.
- **Bank-verified:** only when the user marks the record verified after checking the bank app or statement.
- Signals are stored with the record so the review screen can show why it was held.

## Platform compatibility

Android 8.0 (API 26) and iOS 17.0 are both inside what Expo SDK 58 supports, and each needed capability works on them, with the Android 8 fallbacks listed below.

**Build targets**

| Item | Value | Why |
| --- | --- | --- |
| Expo SDK | 58 (React Native 0.88) | Current SDK; supports Android 7+ and iOS 16.4+ ([Expo versions](https://docs.expo.dev/versions/latest/)) |
| Android `minSdkVersion` | 26 | Our product minimum, above Expo's 24 |
| Android `targetSdkVersion` | 36 | Google Play requires API 36 for new apps and updates from 31 Aug 2026 ([Play target API](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en)) |
| iOS deployment target | 17.0 | Message automations with Run Immediately need iOS 17 |
| Xcode / iOS SDK | Xcode 26.4+ on EAS Build | App Store uploads must be built with the iOS 26 SDK since 28 Apr 2026 ([Expo blog](https://expo.dev/blog/app-store-connect-minimum-sdk-26)) |

**Capability check**

| Capability | Android 8 (API 26) | iOS 17 |
| --- | --- | --- |
| SMS receiver with app closed | Yes (exempt broadcast) | N/A |
| App Intent from Shortcuts, background | N/A | Yes (App Intents need iOS 16+) |
| Hardware-backed keys | Usually yes; not guaranteed on devices upgraded from older Android without a fingerprint sensor. Checked at runtime | Yes, Secure Enclave |
| Public-key sealing | RSA-OAEP 2048 + AES-GCM (X25519 in Keystore needs API 31, so not used) | ECIES P-256 + AES-GCM |
| Biometric prompt | Fingerprint via AndroidX Biometric; unified BiometricPrompt on API 28+ | Face ID / Touch ID |
| Background processing | WorkManager; expedited jobs before API 31 run as a short foreground service with a notification | BGTaskScheduler, opportunistic timing |
| Notification permission | Granted at install below API 33; runtime prompt on 33+ | Runtime prompt |
| Google sign-in | Credential Manager via Google Play services | Google Sign-In SDK |
| Sign in with Apple | Not offered | Yes |
| App integrity | Play Integrity API | App Attest (iOS 14+) |
| SQLCipher database | `Native Ledger module over SQLCipher for Android` | Native Ledger module over SQLCipher for iOS |

**Android 8 security assumptions, verified**

- **Hardware-backed keys:** the Android 8 compatibility rules require secure-hardware key storage on devices with a secure lock screen, but exempt devices upgraded from an earlier Android version unless they have a fingerprint sensor ([CDD 9.11](https://android.googlesource.com/platform/compatibility/cdd/+/refs/heads/oreo-m8-release/9_security-model/9_11_keys-and-credentials.md)). The app checks `KeyInfo.isInsideSecureHardware()` (API 26 to 30) or `getSecurityLevel()` (API 31+) at setup.
- **If keys are software-only:** encryption still works with keys protected by the OS sandbox, but a rooted or compromised phone could extract them. Decision: allowed. Setup shows a clear security notice and records the level for support. If Android Keystore is unavailable or fails a self-test (encrypt and decrypt round trip), automatic import cannot be enabled on that device.
- **No screen lock:** Android credential-encrypted storage is then protected by a default passcode only; the app asks the user to set a screen lock and uses the Insta Shot PIN until they do.
- **No biometric sensor or nothing enrolled:** `expo-local-authentication` reports this through `hasHardwareAsync`, `isEnrolledAsync` and `getEnrolledLevelAsync`; the app falls back to device credential, then Insta Shot PIN.
- **Biometric strength:** Android 8 devices are fingerprint-only; the app accepts Class 3 (strong) and Class 2 biometrics for the UI lock only, since no key is bound to biometrics in V1.
- **OEM background limits** are stronger on old builds; covered by the device matrix and the sweeps.

**Expo SDK 58 check**

- SDK 58 uses React Native 0.88, supports Android 7+ and iOS 16.4+, compiles with SDK 37 and targets API 36 ([Expo versions](https://docs.expo.dev/versions/latest/)).
- `expo-background-task` uses WorkManager (15-minute minimum) and BGTaskScheduler (system decides timing), so it serves as a sweep, not the primary path ([background-task](https://docs.expo.dev/versions/latest/sdk/background-task/)).
- `expo-local-authentication` reports missing hardware and enrolment, and falls back to the device passcode by default ([local-authentication](https://docs.expo.dev/versions/latest/sdk/local-authentication/)).
- Capture, Ledger and parser-host code are local Expo modules (Expo Modules API), with config plugins for the App Group, App Intent and Direct Boot manifest entries.

## Screenshot processing

Users process 200+ InstaPay screenshots in one batch through a resumable on-device queue; each result is evidence labelled "screenshot", never a bank-verified transfer.

- **Picking:** Android Photo Picker (no broad media permission; several rounds if the device's picker limit is below the batch size); iOS PHPicker with no limit.
- **Queue:** each image is copied to app cache, hashed (SHA-256 and perceptual hash) and recorded as a job in the Ledger; 2 to 4 run at once; the queue resumes after a crash; cache copies are deleted after success. No permanent screenshot copy is kept.
- **OCR:** through the provider-independent `OcrEngine` interface defined in OCR_CONTRACT.md; the mock engine is used for development and tests until the real engine is delivered. No screenshot or extracted value leaves the device.
- **Duplicates:** same SHA-256 is skipped; near-identical image goes to review; same reference links to the existing transaction.
- **Fields:** a missing field stays empty with a reason; low-confidence fields are highlighted; every edit is logged.
- **Totals:** screenshot-only and bank-SMS transfers are shown as separate totals and never summed twice; an SMS and a screenshot are matched automatically only by reference, otherwise suggested to the user.

## Excel workbooks

The Ledger is the source of truth; real .xlsx files are generated from it and can be reopened and appended without duplicates.

- **Sheets:** named views (filters plus a transaction list) saved in the app, with preview, count and total.
- **Export:** .xlsx with a protected hidden `txn_id` column, a hidden `_instashot` sheet (workbook ID, app version, export time) and a formula totals row; shared through the system share sheet.
- **Import and reopen:** rows with a known `txn_id` match their transaction; unknown rows are matched by bank and reference, then suggested by date, amount and account; remaining rows become manual entries after review; edits to protected fields appear as conflicts.
- **Append:** a transaction appears at most once per sheet (`txn_id` unique per sheet).
- **Safety:** cell text starting with `=`, `+`, `-` or `@` is escaped to block formula injection.
- **Library:** a TypeScript .xlsx library that runs on Hermes; chosen and license-checked in the Excel feature.

## Backup and restore

Backups are password-protected files the user keeps; Insta Shot never uploads them.

- Format `.instashot`: Ledger export plus metadata, encrypted with AES-256-GCM under a key derived from the user password with Argon2id.
- Saved where the user chooses (Files, Google Drive, WhatsApp to self); weekly reminder, configurable.
- Restore on any signed-in device: integrity check, then merge by IDs without duplicates; works Android to iOS and back.
- A lost backup password cannot be recovered; the app says so before the first backup.

## Privacy and regulatory requirements

These are release-preparation items; development follows them from the start.

- **Egypt Personal Data Protection Law No. 151 of 2020** and its executive regulations: lawyer review of processing, consent, any registration or licensing duty, and transfer of identity data to EU hosting.
- **Privacy policy** in Arabic and English: on-device SMS and screenshot processing, what the server holds, analytics, retention, deletion.
- **Google Play:** SMS permissions declaration with demo video, prominent disclosure before the permission prompt, Data safety form, account deletion link.
- **App Store:** privacy labels, Sign in with Apple, in-app account deletion, review notes with demo account and Shortcuts setup video.
- **Consent screens:** SMS processing, notifications, analytics.
- **Trademark:** search for "Insta Shot" in Egypt and in both stores.

## Release risk register

Each risk is checked at every beta build; an open risk that breaks the primary requirement blocks that platform's release.

| ID | Risk | Effect on the primary requirement | Mitigation | Status |
| --- | --- | --- | --- | --- |
| R1 | Google Play refuses the SMS permission | No automatic import in the Play build | Declare early on the internal track; app ships with manual share flow | Open |
| R2 | iOS automation does not run while locked or before first unlock on some versions | Missed transfers on iOS | Device matrix on every iOS version; reboot and health notices | Open |
| R3 | Android force-stop | Capture stops until the app is opened | Catch-up scan on next open; notice | Accepted limit |
| R4 | OEM battery managers | Delayed processing | Autostart guidance, sweeps, catch-up scan | Open |
| R5 | Standalone Hermes unstable in a background host | Processing waits for app open | JavaScriptCore or QuickJS fallback; durable inbox | Open |
| R6 | Bank changes its SMS format | Messages held in review | Signed remote rule packs | Open |
| R7 | Spoofed bank SMS | False incoming records | Fingerprint, anomaly signals, trust labels | Reduced, not removed |
| R8 | Users abandon iOS Shortcuts setup | Feature unused on iOS | Guided video, health check, activation metric | Open |
| R9 | iOS message delivered but not persisted | One lost message | Seal first; capture-failure counter | Accepted limit |
| R10 | Trademark or legal finding | Release delay | Review during beta | Open |
| R11 | OCR engine delivered late, or only as a remote service | Screenshot import cannot ship with real OCR; a remote-only engine cannot be used without an approved amendment | Mock engine keeps all other work moving; delivery decision reviewed against the constitution when the engine arrives | Open |

## OCR integration

The app depends only on the provider-independent `OcrEngine` contract in OCR_CONTRACT.md; its standardized input and output, mock engine, validation and conformance tests are defined there.

- **Built now:** the contract, the mock engine, the complete screenshot workflow (picking, batch queue, validation, review, deduplication) and Excel integration.
- **Decided after the OCR developer delivers:** on-device versus remote processing, hosting and infrastructure, any image transmission, privacy exceptions, provider authentication, and final performance and cost targets.
- **Not authorized:** remote transmission of screenshots or extracted financial data. Any exception requires an explicit review and an approved constitution amendment.
- The OCR delivery decision does not block any other feature.

## Acceptance criteria and tests

V1 is releasable when every criterion passes in CI or on the device matrix; per-bank criteria gate each bank's production switch.

**Primary scenario (mandatory, Android and iOS)**

- [ ] Bank and account configured once; app closed; phone locked and untouched for 8 hours
- [ ] At least 10 real incoming transfer SMS arrive in that time, including two with the same amount
- [ ] No unlock, app open, notification tap or confirmation during the test
- [ ] On opening: every delivered supported transfer appears exactly once and the total is exact
- [ ] Repeated on every device in the matrix and every supported OS major version; any failure is recorded in the Release risk register

**Bilingual (every feature)**

- [ ] Every user-facing string, accessibility label, error, empty state and dialog exists in Arabic and English (CI key parity and hardcoded-string lint pass)
- [ ] First launch shows Arabic, right-to-left
- [ ] One tap on the globe switches language and layout direction both ways, without losing the current screen or input
- [ ] The language choice survives an app restart
- [ ] Amounts, dates and times use the active language's format; account suffixes, references and names are shown exactly as received
- [ ] Switching language changes no ledger record, total, key or capture behaviour

**Per-bank production criteria**

- [ ] 100% of that bank's redacted real corpus parsed correctly
- [ ] Zero automatic records from its negative set (debits, ATM, deposits, purchases, fees, refunds, balance, OTP, ads, spoof samples)
- [ ] Fingerprint setup passes on Android and iOS
- [ ] Primary scenario passes with that bank

**Auth**

- [ ] Google sign-in works on Android and iOS; Apple sign-in works on iOS
- [ ] Expired, tampered, wrong-audience and replayed ID tokens are rejected (unit + API tests)
- [ ] Rate limits return 429 at the configured thresholds (load test)
- [ ] Reused refresh token revokes the device session (API test)
- [ ] Request from a repackaged app or emulator fails attestation (device test)
- [ ] Remote sign-out blocks that device within one refresh cycle
- [ ] Account deletion removes the server record and signs out all devices
- [ ] No token, SMS text or amount appears in any log (CI log scan)

**Bank SMS**

- [ ] Parser passes 100% of the golden test messages for NBE, Banque Misr and CIB
- [ ] OTP and ad messages are never stored (tests per bank)
- [ ] Outgoing, ATM, cash deposit, card purchase, fee, purchase refund and balance messages are ignored and their text is not retained
- [ ] The same SMS delivered twice creates one transaction
- [ ] Unknown account goes to Unassigned; excluded account is ignored
- [ ] Arabic-Indic digits and both currency formats parse to the same piasters value
- [ ] Android: import works with app closed, phone locked and after reboot on the device matrix
- [ ] iOS: every item in the validation checklist above is recorded as pass or fail

**Encrypted storage and locked state**

- [ ] Message received with phone locked is sealed in the inbox and appears after processing (Android and iOS)
- [ ] Inbox file cannot be decrypted with the public key alone (unit test)
- [ ] Crash between parse and commit leaves the inbox file in place; rerun creates exactly one transaction
- [ ] Android: messages received before first unlock after reboot are imported by the catch-up scan
- [ ] With app lock on, no data screen renders before biometric or PIN success; app switcher shows privacy screen
- [ ] With app lock on and app unopened, background processing still updates totals (Standard mode)
- [ ] Database file opened without the key fails (SQLCipher test)
- [ ] Database and inbox are absent from Android Auto Backup and iCloud backup
- [ ] All of the above pass on Android 8.0 (API 26) and iOS 17.0 devices

**Processing, recovery and device fallbacks**

- [ ] Message received while locked (after first unlock) becomes a transaction within 10 seconds, with the app not opened (Android and iOS)
- [ ] The encrypted original text is readable inside Insta Shot after its inbox file is deleted
- [ ] The original SMS in the messages app is unchanged after import (Android and iOS)
- [ ] Android: a message received after reboot, before first unlock, is sealed and committed on first unlock
- [ ] No transaction is ever created from a balance change (tested with balance-only messages)
- [ ] Device with software-only keystore shows the warning once and still imports
- [ ] Device with no biometrics falls back to device credential; device with no screen lock uses the Insta Shot PIN with delays and sign-in after 10 failures

**Idempotency and totals**

- [ ] Same SMS delivered by receiver and catch-up scan creates one transaction
- [ ] Process killed at each step (after seal, after parse, after commit, before file delete) ends in exactly one transaction on rerun
- [ ] Two workers processing the same record at once create one transaction
- [ ] Two real transfers with the same amount and different references are both counted
- [ ] Same reference in two messages adds one transaction and two evidence links
- [ ] Reversal with the original reference removes the original from totals; without it, goes to review
- [ ] Review-queue items never appear in reconciliation totals
- [ ] Parser corpus gives identical output on Hermes in React Native, standalone Hermes on Android and on iOS

**Device matrix (minimum)**

- Android: Samsung A-series, Xiaomi/Redmi, Oppo or Realme, Infinix or Tecno, one Pixel; Android 8 to 16
- iOS: one iPhone on iOS 17, one on iOS 18, one on the current iOS

**Test data needed first**

- [ ] Synthetic message fixtures for every approved template from the start of the template engine feature
- [ ] Real redacted messages per bank validated during implementation, before that bank is enabled in production

## Architecture review findings

Earlier blockers (backup, export, release scope) are resolved by owner decisions; what remains is listed below and under Remaining blockers.

**Missing requirements**

- **Data export and backup:** resolved; both are in V1 scope.
- **Privacy texts:** tracked under Privacy and regulatory requirements.
- **Notifications and multiple devices:** resolved by owner decisions.
- **Rule pack signing:** Ed25519 key kept offline, version pinning and rollback protection; built in the template engine feature.

**Inconsistencies fixed in this version**

- The 30-day session rule could stop imports offline; capture and processing now never depend on the session.
- `expo-sqlite` and background native writers would have linked two SQLCipher copies; the native Ledger module now owns the database.
- Outgoing transfers were saved earlier; V1 now ignores them and keeps no text.

**Complexity worth keeping, and what was cut**

- Kept: public-key sealing (the only way to capture before first unlock), the Ledger module, and the shared parser (one parser, one test corpus).
- Cut: balance-based detection, Strict mode, outgoing tracking.

**Privacy and security**

- Spoofed bank sender names can create fake incoming records; labelled "bank SMS", with service-centre checks on Android.
- Any shortcut on iOS can call the App Intent with invented text; same label and review rules apply.
- Ignored messages, OTP included, exist only as sealed files for seconds and never reach the database.

**Platform limits that stay**

- iOS cannot recover messages it never handed to the app.
- Google Play may refuse the SMS permission; the plan B is a manual share flow and the app ships without the SMS module.
- OEM battery managers on cheap Android phones can delay background work; sweeps and the catch-up scan cover it.

**Production risks**

- iOS Shortcuts setup is the largest onboarding risk; measure how many users finish it.
- Standalone Hermes inside a worker and an App Intent is uncommon; needs an early engineering task with tests on real devices.
- Bank SMS formats change without notice; remote signed rule packs and a review queue absorb this.

**Scalability**

- Server load is small: sign-in, refresh and rule downloads only. A single managed Postgres and two API instances are enough for early growth.
- Local data: at 200 transfers a day, about 73,000 rows a year, well under 100 MB; indexed by date and account with paged lists.

**Business and brand**

- The name "Insta Shot" sits close to InstaPay and Instagram; a trademark check is needed before store submission.

## Remaining blockers

None of these blocks the start of development; each blocks only the item named in its row.

| # | Blocker | Blocks | Action | Owner |
| --- | --- | --- | --- | --- |
| 1 | Google Play SMS permission approval | Automatic import in the public Android release | Submit the declaration on the internal test track as soon as Android capture works | Owner |
| 2 | iOS automation behaviour while locked and before first unlock | Confirming the primary requirement on iOS | Device matrix tests during the iOS capture feature; results in the risk register | Team |
| 3 | OCR engine delivery and delivery-mode decision | Real OCR integration (F15) only | OCR developer delivers an engine that passes the OCR_CONTRACT.md conformance suite; owner then decides delivery mode, reviewing any off-device processing against the constitution | Owner and OCR developer |
| 4 | Real messages per bank | That bank's production switch only | Collect redacted messages during implementation | Owner |
| 5 | Developer accounts | Store test tracks and release | Apple Developer Program and Google Play Console; an organization account needs a D-U-N-S number, and new personal Play accounts must run a closed test before production (check current rules) | Owner |
| 6 | Legal review and trademark | Public release | Engage counsel during the closed beta | Owner |
