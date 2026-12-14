// Type-level and value checks that the TypeScript contract matches docs/OCR_CONTRACT.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { OCR_RETRY_POLICY, type OcrEngine, type OcrResult } from '../src/ocr.ts';

const doc = readFileSync(new URL('../../../docs/OCR_CONTRACT.md', import.meta.url), 'utf8');

test('every error code in the contract document has a retry rule', () => {
  for (const code of ['INVALID_INPUT', 'UNSUPPORTED_FORMAT', 'TOO_LARGE', 'UNREADABLE', 'TRANSIENT', 'TIMEOUT', 'INTERNAL']) {
    assert.ok(doc.includes(code), code);
    assert.ok(code in OCR_RETRY_POLICY, code);
  }
  assert.equal(OCR_RETRY_POLICY.TRANSIENT.maxAttempts, 5);
  assert.equal(OCR_RETRY_POLICY.INTERNAL.maxAttempts, 2);
  assert.equal(OCR_RETRY_POLICY.UNREADABLE.retryable, false);
});

test('a minimal engine with a missing-field result type-checks and never invents values', async () => {
  const empty = { value: null, raw: null, confidence: 0 };
  const engine: OcrEngine = {
    id: 'contract-test',
    version: '0.0.0',
    async recognize(input): Promise<OcrResult> {
      return {
        request_id: input.requestId, engine_id: 'contract-test', engine_version: '0.0.0', outcome: 'unreadable',
        error: { code: 'UNREADABLE', retryable: false, message: 'not a receipt' }, document_type: 'unknown',
        fields: {
          amount: { ...empty, currency: 'EGP' }, reference: empty, date: empty, time: empty, status: empty,
          sender_name: empty, sender_account: empty, recipient_name: empty, recipient_account: empty, bank: empty,
        },
        lines: [], warnings: [],
      };
    },
  };
  const r = await engine.recognize({ imagePath: 'x.png', requestId: 'abc', localeHint: 'auto', imageWidth: 1, imageHeight: 1 });
  assert.equal(r.request_id, 'abc');
  assert.equal(r.fields.amount.value, null);
});
