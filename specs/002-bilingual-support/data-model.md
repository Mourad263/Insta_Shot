# Data model: Permanent bilingual support

## Language preference

| Field | Type | Rules |
| --- | --- | --- |
| language | `'ar' \| 'en'` | Absent, unreadable or unknown → `'ar'` |
| version | `1` | Schema version of the file |

Stored as `{"version":1,"language":"en"}` in `<document directory>/insta-shot-settings/language.json`.
Written synchronously on each switch. Not financial data; excluded from Android backup
(`allowBackup: false`). Never sent off the device.

State transitions: `ar ⇄ en` on one tap; the in-memory language changes first, then the file is
written; a failed write keeps the in-memory change and is retried on the next switch.

## Translation resources

Namespaces: `common`, `home`, `capture`, `review`, `setup`, `disclosure`. Each namespace exists as
`locales/ar/<ns>.ts` (source of truth for the key set) and `locales/en/<ns>.ts` (typed to the same
shape). Values are non-empty strings; `{{placeholders}}` must match across languages.

The ledger, parser and capture data models are unchanged.
