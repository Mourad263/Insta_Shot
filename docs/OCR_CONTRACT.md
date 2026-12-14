# OCR integration contract v1 (provider-independent)

The app talks to OCR only through the `OcrEngine` interface defined here, so the screenshot workflow, batch processing, review, deduplication and Excel integration are built and tested now with a mock engine; how the real engine is delivered stays undecided until the OCR developer finishes the component.

## Status and decision boundaries

| Item | Status |
| --- | --- |
| `OcrEngine` interface, input and output schema, error model | Decided (this document) |
| Mock engine for development and tests | Decided (this document) |
| Screenshot workflow, batch queue, validation, review, deduplication, Excel hand-off | Decided (MASTER_PROJECT_DOCUMENT.md) |
| On-device versus remote processing | Deferred until the OCR component is delivered |
| OCR hosting and infrastructure | Deferred |
| Any transmission of images or extracted values off the device | Not authorized |
| Privacy exceptions | Deferred; require explicit review and an approved constitution amendment |
| Provider-specific authentication | Deferred |
| Final performance and cost requirements | Deferred; provisional targets below are for planning only |

The OCR delivery decision does not block any other feature.

## App interface

```
interface OcrEngine {
  readonly id: string;              // e.g. "mock", later the delivered engine's id
  readonly version: string;         // semver of the engine or adapter
  recognize(input: OcrInput): Promise<OcrResult>;   // never rejects for OCR outcomes; see errors
}

interface OcrInput {
  imagePath: string;                // JPEG or PNG copy in app cache
  requestId: string;                // SHA-256 hex of the image bytes
  localeHint: 'ar' | 'en' | 'auto';
  imageWidth: number;
  imageHeight: number;
}
```

- The app selects the engine through one factory; screens and workflows never reference a specific provider.
- Any delivered engine is wrapped in an adapter that maps its output to `OcrResult` and its failures to the error codes below.

## Standardized input rules

- The app normalizes images before calling the engine: JPEG or PNG, EXIF orientation applied, at most 4096 px on the long side, at most 10 MB.
- `requestId` is the SHA-256 of the normalized bytes; the same image always produces the same `requestId`.

## Output schema (`OcrResult`)

```
{
  "request_id": "string",
  "engine_id": "string",
  "engine_version": "semver string",
  "outcome": "ok | unreadable | failed",
  "error": null | { "code": "INVALID_INPUT | UNSUPPORTED_FORMAT | TOO_LARGE | UNREADABLE | TRANSIENT | TIMEOUT | INTERNAL", "retryable": true | false, "message": "non-sensitive text" },
  "document_type": "instapay_receipt | other | unknown",
  "fields": {
    "amount":            { "value": "1500.00" | null, "currency": "EGP", "raw": "string" | null, "confidence": 0.0 },
    "reference":         { "value": "string" | null, "raw": "string" | null, "confidence": 0.0 },
    "date":              { "value": "YYYY-MM-DD" | null, "raw": ..., "confidence": ... },
    "time":              { "value": "HH:mm:ss" | null, "raw": ..., "confidence": ... },
    "status":            { "value": "success | pending | failed | unknown", "raw": ..., "confidence": ... },
    "sender_name":       { ... }, "sender_account":    { ... },
    "recipient_name":    { ... }, "recipient_account": { ... },
    "bank":              { ... }
  },
  "lines": [ { "text": "string", "bbox": [x, y, w, h], "confidence": 0.0 } ],
  "warnings": [ "low_resolution" | "cropped" | "edited_suspected" | ... ]
}
```

- Every field may be `null` with its `raw` text; a value is never guessed.
- Amounts are decimal strings, digits normalized from Arabic-Indic; no floating point.
- Account values are returned exactly as shown (often masked).
- `confidence` is between 0 and 1; the app, not the engine, decides what needs review.

## Errors and retries

| Code | Retryable | App behaviour |
| --- | --- | --- |
| `INVALID_INPUT`, `UNSUPPORTED_FORMAT`, `TOO_LARGE` | No | Mark failed with reason |
| `UNREADABLE` | No | Mark unreadable; user can retry with another image |
| `TRANSIENT`, `TIMEOUT` | Yes | Retry with exponential backoff, maximum 5 attempts |
| `INTERNAL` | Yes, once | Retry once, then mark failed |

- Same `requestId` returns an equivalent result (idempotent).
- The app runs 2 to 4 recognitions at once, set per device class.

## App-side validation (applies to every engine)

- Amount must parse to a positive value in piasters; otherwise the field is treated as missing.
- Date and time must be valid and not in the future beyond clock tolerance.
- Reference must match the known InstaPay or bank reference formats; otherwise flagged.
- Fields below the review confidence threshold, `warnings` such as `edited_suspected`, and `status` other than `success` send the result to the review queue.
- Duplicate checks (image hash, perceptual hash, reference) run on the app side, independent of the engine.

## Mock engine

`MockOcrEngine` is deterministic, runs on the device with no network access, and is used for development, automated tests and demos until the real engine arrives.

| Scenario | Trigger | Result |
| --- | --- | --- |
| Complete receipt | Fixture image mapped to a full expected result | `ok`, all fields with high confidence |
| Missing fields | Fixture with blank areas | `ok`, those fields `null` with reason |
| Low confidence | Fixture flagged low quality | `ok`, low confidence on chosen fields |
| Edited or suspicious | Fixture flagged edited | `ok` with `edited_suspected` warning |
| Pending or failed transfer | Fixture with that status | `ok`, `status` pending or failed |
| Unreadable | Non-receipt image | `unreadable` |
| Transient failure | Configured failure count | `TRANSIENT` then success |
| Timeout | Configured delay | `TIMEOUT` |
| Slow engine | Configured latency | `ok` after delay (batch timing tests) |

- Fixtures live in `packages/contracts` as image hash → expected `OcrResult` pairs.
- Unknown images return a configurable default scenario.
- The same fixtures form the conformance suite for any delivered engine.

## Conformance for the delivered engine

- Passes every schema, error and idempotency test in the conformance suite.
- Accuracy on the labelled InstaPay set (Arabic and English, light and dark, cropped, WhatsApp-compressed, failed and pending): amount 99% or more exact, reference 98% or more, date 98% or more.
- Fabricated values on fields absent from the image: zero.
- Contract changes need a new version or a backward-compatible addition.

## Provisional targets (for planning only, final values decided with delivery)

| Metric | Provisional target |
| --- | --- |
| Time per image (p95) | Under 2 s |
| 200-image batch | Under 6 min on the reference low-end Android |
| App size added, if the engine runs on the device | Under 40 MB |

## Questions for the OCR developer (answers feed the deferred decisions)

- [ ] What form will the delivered component take, and what does it need to run?
- [ ] If it runs on the device: model size, runtime, and time per image on a low-end Android 8 phone
- [ ] If it needs a server: why, and whether an on-device option is possible
- [ ] Expected delivery date for a first build that passes the conformance suite
