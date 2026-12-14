# Data model: Android SMS-to-ledger first milestone

Local SQLCipher database `ledger.db`, owned by the `ledger` module. Schema version 1 via
`PRAGMA user_version`. Times are epoch milliseconds (UTC); "today" is computed in Africa/Cairo.

## Tables

### `account`
| Column | Type | Rules |
| --- | --- | --- |
| id | TEXT PK | UUID |
| bank_id | TEXT | `banque_misr` in this milestone |
| alias | TEXT NULL | |
| tracked | INTEGER | 1 tracked, 0 excluded |
| created_at | INTEGER | |

### `account_identifier`
| Column | Type | Rules |
| --- | --- | --- |
| id | TEXT PK | |
| account_id | TEXT FK → account | |
| kind | TEXT | `account_last4` (others in F09) |
| value | TEXT | exactly 4 ASCII digits |
| | | UNIQUE (kind, value, account_id) |

### `fingerprint`
| Column | Type | Rules |
| --- | --- | --- |
| bank_id, account_id | TEXT | PRIMARY KEY (bank_id, account_id) |
| sender_id | TEXT | |
| template_id | TEXT | |
| confirmed_at | INTEGER | set only by the merchant's confirmation |

### `ingest_item`
| Column | Type | Rules |
| --- | --- | --- |
| id | TEXT PK | UUID |
| delivery_key | TEXT | UNIQUE — a second delivery is a no-op |
| source | TEXT | `sms_android` |
| sender | TEXT | bank sender ID |
| raw_body | TEXT NULL | kept only for transactions and review; NULL for ignored |
| received_at | INTEGER | SMS timestamp |
| state | TEXT | `committed`, `ignored`, `review` |
| parser_bundle_hash | TEXT | SHA-256 of the bundle that classified it |
| rule_pack_version | TEXT | |

### `txn`
| Column | Type | Rules |
| --- | --- | --- |
| id | TEXT PK | UUID |
| bank_id | TEXT | |
| account_id | TEXT NULL | NULL when unassigned or unknown |
| amount_piasters | INTEGER NULL | NULL when not reliably parsed (never guessed) |
| currency | TEXT | `EGP` |
| occurred_at | INTEGER | SMS timestamp |
| reference | TEXT NULL | partial UNIQUE (bank_id, reference) WHERE reference IS NOT NULL |
| status | TEXT | `confirmed`, `review`, `unassigned` (`reversed` in F10) |
| trust | TEXT | `bank_sms`, `user_verified` |
| signals | TEXT | JSON array of review reasons |
| counterparty_name | TEXT NULL | |
| account_last4 | TEXT NULL | as printed in the SMS |
| created_at, edited_at | INTEGER | |

### `sms_evidence`
| Column | Type | Rules |
| --- | --- | --- |
| id | TEXT PK | |
| ingest_item_id | TEXT FK | UNIQUE |
| txn_id | TEXT FK | |
| message_type | TEXT | |
| template_id | TEXT NULL | |
| parsed_fields_json | TEXT | |

### `ignored_counter`
| Column | Type | Rules |
| --- | --- | --- |
| kind | TEXT PK | `outgoing_transfer`, `card_purchase`, `other`, `excluded_account` |
| count | INTEGER | incremented once per new delivery key |

## State transitions

```
sealed inbox file ──worker──► parse ──► commit (one transaction)
                                         ├─ incoming + gate passed   → txn confirmed, ingest committed
                                         ├─ incoming + gate failed   → txn review/unassigned, ingest review
                                         ├─ same (bank, reference)   → evidence on existing txn, ingest committed
                                         └─ excluded type            → ingest ignored (no body), counter +1
                         └─► delete inbox file (only after the commit returns)

txn review (only signal: fingerprint_unconfirmed) ──merchant confirms──► confirmed, trust user_verified,
                                                                        fingerprint row inserted
```

## Totals

`today_total = SUM(amount_piasters) WHERE status = 'confirmed' AND occurred_at in Cairo today`.
Review sum is shown separately and counts only known amounts.
