import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseAmountToPiasters } from './amount.ts';

test('parses plain, decimal and grouped amounts to piasters', () => {
  assert.equal(parseAmountToPiasters('300'), 30000);
  assert.equal(parseAmountToPiasters('42'), 4200);
  assert.equal(parseAmountToPiasters('300.5'), 30050);
  assert.equal(parseAmountToPiasters('300.05'), 30005);
  assert.equal(parseAmountToPiasters('1,500.00'), 150000);
  assert.equal(parseAmountToPiasters('1,234,567.89'), 123456789);
});

test('Arabic-Indic digits and separators equal the Latin value', () => {
  assert.equal(parseAmountToPiasters('١٬٥٠٠٫٥٠'), parseAmountToPiasters('1,500.50'));
  assert.equal(parseAmountToPiasters('٣٠٠'), 30000);
});

function toArabicIndic(s: string): string {
  return s
    .replace(/[0-9]/g, (d) => String.fromCharCode(0x0660 + Number(d)))
    .replace(/,/g, '٬')
    .replace(/\./g, '٫');
}

function group(n: number): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

test('generated amounts: plain, grouped and Arabic-Indic forms always agree', () => {
  for (let pounds = 1; pounds < 2_000_000; pounds = pounds * 7 + 3) {
    for (const piasters of [0, 5, 50, 99]) {
      const fraction = String(piasters).padStart(2, '0');
      const plain = `${pounds}.${fraction}`;
      const grouped = `${group(pounds)}.${fraction}`;
      const expected = pounds * 100 + piasters;
      assert.equal(parseAmountToPiasters(plain), expected, plain);
      assert.equal(parseAmountToPiasters(grouped), expected, grouped);
      assert.equal(parseAmountToPiasters(toArabicIndic(grouped)), expected, grouped);
    }
  }
});

test('rejects ambiguous, zero, negative and oversized amounts', () => {
  for (const bad of ['', '0', '0.00', '-5', '1,50', '1.234', '12,34,567', '1..2', 'abc', '3 00', '1234567890123']) {
    assert.equal(parseAmountToPiasters(bad), null, bad);
  }
});
