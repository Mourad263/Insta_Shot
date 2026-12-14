# Contract: parser host input and output

The parser bundle defines one global function, called by every host (Node tests, standalone Hermes
in the Android worker):

```
globalThis.__instashotParse(inputJson: string): string   // returns outputJson, never throws
```

## Input

```json
{
  "message": { "sender": "BanqueMisr", "body": "…", "receivedAt": 1765218840000 },
  "rulePacks": [ { "…": "see packages/bank-rules/rulepacks/banque-misr.json" } ],
  "context": {
    "enabledBankIds": ["banque_misr"],
    "accounts": [ { "id": "uuid", "bankId": "banque_misr", "tracked": true,
                    "identifiers": [ { "kind": "account_last4", "value": "1234" } ] } ],
    "fingerprints": [ { "bankId": "banque_misr", "accountId": "uuid",
                        "senderId": "BanqueMisr", "templateId": "bm.instapay.credit.ar.v1" } ]
  }
}
```

## Output

```json
{
  "ok": true,
  "parserVersion": "0.1.0",
  "rulePackVersion": "2026.12.11-synthetic.1",
  "bankId": "banque_misr" | null,
  "messageType": "incoming_transfer" | "outgoing_transfer" | "card_purchase" | "other" | "unknown_incoming" | "not_bank",
  "templateId": "bm.instapay.credit.ar.v1" | null,
  "fields": {
    "amountPiasters": 30000 | null, "currency": "EGP" | null,
    "accountLast4": "1234" | null, "reference": "90000000001" | null,
    "counterpartyName": "…" | null, "textDate": "2026-12-08" | null, "textTime": "20:34" | null
  },
  "missing": { "amountPiasters": "unexpected_structure" },
  "signals": [ "unexpected_structure", "multiple_messages", "invalid_reference",
               "unregistered_destination", "fingerprint_unconfirmed", "bank_not_enabled" ],
  "decision": {
    "action": "record" | "ignore" | "drop",
    "status": "confirmed" | "review" | "unassigned" | null,
    "accountId": "uuid" | null,
    "ignoredKind": "outgoing_transfer" | "card_purchase" | "other" | "excluded_account" | null
  }
}
```

- `drop`: sender is not a bank sender; the host writes nothing.
- `ignore`: excluded type; the host stores the ingest row without text and increments the counter.
- `record`: the host commits a transaction with `status`; `confirmed` only when `signals` is empty.
- On an internal error the output is `{"ok": false, "error": "<code>"}` and the host keeps the
  sealed record for the next sweep.
