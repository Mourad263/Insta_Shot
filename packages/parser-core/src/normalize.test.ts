import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeBody, toAsciiDigits } from './normalize.ts';

test('maps Arabic-Indic and extended Arabic-Indic digits to ASCII', () => {
  assert.equal(toAsciiDigits('٠١٢٣٤٥٦٧٨٩'), '0123456789');
  assert.equal(toAsciiDigits('۰۱۲۳۴۵۶۷۸۹'), '0123456789');
  assert.equal(toAsciiDigits('abc 12'), 'abc 12');
});

test('normalizes separators, bidi marks, tatweel, diacritics and whitespace', () => {
  assert.equal(normalizeBody('  ١٬٥٠٠٫٥٠‏  جـم\n\nمَرْحَبًا x '), '1,500.50 جم مرحبا x');
});

test('does not fold letters, so names keep their spelling', () => {
  assert.equal(normalizeBody('أحمد إبراهيم'), 'أحمد إبراهيم');
});
