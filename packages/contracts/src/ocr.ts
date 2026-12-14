// OcrEngine contract v1 — a direct transcription of docs/OCR_CONTRACT.md (the source of truth).
// Provider-independent: the delivered engine (on-device code or an adapter) implements OcrEngine.
// No engine, provider, hosting or network code belongs here. The mock engine and conformance suite
// are built in F11; the real adapter in F15.

export type OcrLocaleHint = 'ar' | 'en' | 'auto';

export interface OcrInput {
  /** JPEG or PNG copy in app cache, normalized: EXIF applied, ≤ 4096 px long side, ≤ 10 MB. */
  imagePath: string;
  /** SHA-256 hex of the normalized image bytes; same image → same requestId. */
  requestId: string;
  localeHint: OcrLocaleHint;
  imageWidth: number;
  imageHeight: number;
}

export type OcrErrorCode =
  | 'INVALID_INPUT'
  | 'UNSUPPORTED_FORMAT'
  | 'TOO_LARGE'
  | 'UNREADABLE'
  | 'TRANSIENT'
  | 'TIMEOUT'
  | 'INTERNAL';

export interface OcrError {
  code: OcrErrorCode;
  retryable: boolean;
  /** Non-sensitive text only. */
  message: string;
}

export interface OcrField<V extends string = string> {
  value: V | null;
  raw: string | null;
  /** 0..1; the app, not the engine, decides what needs review. */
  confidence: number;
}

export interface OcrAmountField extends OcrField {
  /** Decimal string such as "1500.00", digits normalized from Arabic-Indic; never floating point. */
  value: string | null;
  currency: 'EGP';
}

export type OcrTransferStatus = 'success' | 'pending' | 'failed' | 'unknown';

export interface OcrFields {
  amount: OcrAmountField;
  reference: OcrField;
  /** YYYY-MM-DD */
  date: OcrField;
  /** HH:mm:ss */
  time: OcrField;
  status: OcrField<OcrTransferStatus>;
  sender_name: OcrField;
  sender_account: OcrField;
  recipient_name: OcrField;
  recipient_account: OcrField;
  bank: OcrField;
}

export interface OcrLine {
  text: string;
  bbox: [x: number, y: number, w: number, h: number];
  confidence: number;
}

export type OcrWarning = 'low_resolution' | 'cropped' | 'edited_suspected' | (string & {});

export interface OcrResult {
  request_id: string;
  engine_id: string;
  engine_version: string;
  outcome: 'ok' | 'unreadable' | 'failed';
  error: OcrError | null;
  document_type: 'instapay_receipt' | 'other' | 'unknown';
  fields: OcrFields;
  lines: OcrLine[];
  warnings: OcrWarning[];
}

export interface OcrEngine {
  readonly id: string;
  readonly version: string;
  /** Never rejects for OCR outcomes; failures are reported through OcrResult.error. */
  recognize(input: OcrInput): Promise<OcrResult>;
}

/** Retry policy from the contract's "Errors and retries" table. */
export const OCR_RETRY_POLICY: Record<OcrErrorCode, { retryable: boolean; maxAttempts: number }> = {
  INVALID_INPUT: { retryable: false, maxAttempts: 1 },
  UNSUPPORTED_FORMAT: { retryable: false, maxAttempts: 1 },
  TOO_LARGE: { retryable: false, maxAttempts: 1 },
  UNREADABLE: { retryable: false, maxAttempts: 1 },
  TRANSIENT: { retryable: true, maxAttempts: 5 },
  TIMEOUT: { retryable: true, maxAttempts: 5 },
  INTERNAL: { retryable: true, maxAttempts: 2 },
};
