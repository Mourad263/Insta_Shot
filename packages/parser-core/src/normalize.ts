// Text normalization shared by every host. Pure string operations only: no Intl, no locale APIs.

const ARABIC_INDIC_ZERO = 0x0660; // ٠..٩
const EXTENDED_ARABIC_INDIC_ZERO = 0x06f0; // ۰..۹ (Persian/Urdu forms)

/** Map Arabic-Indic and extended Arabic-Indic digits to ASCII digits. */
export function toAsciiDigits(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= ARABIC_INDIC_ZERO && code <= ARABIC_INDIC_ZERO + 9) {
      out += String.fromCharCode(48 + code - ARABIC_INDIC_ZERO);
    } else if (code >= EXTENDED_ARABIC_INDIC_ZERO && code <= EXTENDED_ARABIC_INDIC_ZERO + 9) {
      out += String.fromCharCode(48 + code - EXTENDED_ARABIC_INDIC_ZERO);
    } else {
      out += input[i];
    }
  }
  return out;
}

// Bidi controls (LRM, RLM, ALM, embeddings, isolates), BOM and zero-width characters.
const INVISIBLE = /[؜​-‏‪-‮⁦-⁩﻿]/g;
// Tatweel and Arabic diacritics (harakat, superscript alef).
const TATWEEL_AND_DIACRITICS = /[ـً-ْٰ]/g;
const WHITESPACE = /\s+/g;

/**
 * Normalize an SMS body for template matching:
 * - Arabic-Indic digits → ASCII; Arabic thousands (٬) → ',' and decimal (٫) → '.'
 * - remove invisible bidi/zero-width characters, tatweel and diacritics
 * - collapse whitespace (incl. newlines and NBSP) to one space and trim
 * Letters are not folded: templates use character classes for spelling variants, so names and
 * other captured text stay as the bank wrote them.
 */
export function normalizeBody(body: string): string {
  return toAsciiDigits(body)
    .replace(/٬/g, ',')
    .replace(/٫/g, '.')
    .replace(INVISIBLE, '')
    .replace(TATWEEL_AND_DIACRITICS, '')
    .replace(WHITESPACE, ' ')
    .trim();
}
