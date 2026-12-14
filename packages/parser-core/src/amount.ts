import { toAsciiDigits } from './normalize.ts';

const GROUPED = /^(\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/;
const PLAIN = /^(\d+)(?:\.(\d{1,2}))?$/;
const MAX_INTEGER_DIGITS = 12; // 999,999,999,999 EGP keeps piasters within Number.MAX_SAFE_INTEGER

/**
 * Parse an amount as written in a bank SMS to integer piasters.
 * Accepts "300", "300.5", "1,500.00", Arabic-Indic digits and Arabic separators (٬ ٫).
 * Returns null for anything ambiguous, zero or negative: the caller records the field as missing.
 */
export function parseAmountToPiasters(raw: string): number | null {
  const text = toAsciiDigits(raw).replace(/٬/g, ',').replace(/٫/g, '.').trim();
  const match = GROUPED.exec(text) ?? PLAIN.exec(text);
  if (!match) return null;
  const integerPart = (match[1] ?? '').replace(/,/g, '');
  if (integerPart.length === 0 || integerPart.length > MAX_INTEGER_DIGITS) return null;
  const fraction = match[2] ?? '';
  const piasters = Number(integerPart) * 100 + (fraction === '' ? 0 : Number(fraction.padEnd(2, '0')));
  if (!Number.isSafeInteger(piasters) || piasters <= 0) return null;
  return piasters;
}
