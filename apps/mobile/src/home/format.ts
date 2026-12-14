// Display formatting for the active language. Formatting never changes stored values: amounts stay
// integer piasters in the ledger; only their display is localized. Bank-provided identifiers
// (account suffixes, references) are not passed through these functions — they are shown as received.
import type { Language } from '../i18n';
import { resources } from '../i18n/locales';

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';

export function toArabicIndicDigits(text: string): string {
  return text.replace(/[0-9]/g, (d) => ARABIC_INDIC[Number(d)] ?? d);
}

/** Accept Arabic-Indic and extended Arabic-Indic digits from user input (constitution XI). */
export function toAsciiDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** Localized digits for numbers that are ours to format (amounts, counts, dates, times). */
export function localizeDigits(text: string, language: Language): string {
  return language === 'ar' ? toArabicIndicDigits(text) : text;
}

/** Integer piasters → display amount. Never uses floating point for the value itself. */
export function formatPiasters(piasters: number, language: Language): string {
  const negative = piasters < 0;
  const abs = Math.abs(Math.trunc(piasters));
  const pounds = Math.floor(abs / 100).toString();
  const fraction = (abs % 100).toString().padStart(2, '0');
  const grouped = pounds.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const number = fraction === '00' ? grouped : `${grouped}.${fraction}`;
  const sign = negative ? '-' : '';
  const currency = resources[language].common.currency;
  if (language === 'ar') {
    return `${sign}${toArabicIndicDigits(number).replace(/,/g, '٬').replace(/\./g, '٫')} ${currency}`;
  }
  return `${currency} ${sign}${number}`;
}

interface CairoParts {
  day: number;
  month: number;
  hour: string;
  minute: string;
}

/** Calendar parts in Africa/Cairo (the master document's time zone for SMS timestamps). */
function cairoParts(epochMillis: number): CairoParts {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(epochMillis));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
  return { day: Number(get('day')), month: Number(get('month')), hour: get('hour').padStart(2, '0'), minute: get('minute').padStart(2, '0') };
}

export function formatCairoTime(epochMillis: number, language: Language): string {
  const { hour, minute } = cairoParts(epochMillis);
  return localizeDigits(`${hour}:${minute}`, language);
}

/** "٨ ديسمبر ٢٠:٣٤" / "8 Dec 20:34" — month names come from the translation resources. */
export function formatCairoDateTime(epochMillis: number, language: Language): string {
  const { day, month, hour, minute } = cairoParts(epochMillis);
  const monthName = resources[language].common[`month_${month}` as keyof (typeof resources)['ar']['common']];
  return localizeDigits(`${day} ${monthName} ${hour}:${minute}`, language);
}

export function formatCount(count: number, language: Language): string {
  return localizeDigits(String(count), language);
}
