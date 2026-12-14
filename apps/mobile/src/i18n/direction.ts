// Bidirectional text helpers. Financial data from the bank (payer names, account suffixes,
// references, SMS text) is shown exactly as received; these isolates only keep it from reordering
// the surrounding translated sentence (constitution XI).

const FSI = '⁨'; // First Strong Isolate: direction taken from the value itself
const LRI = '⁦'; // Left-to-Right Isolate: digits / Latin identifiers
const PDI = '⁩'; // Pop Directional Isolate

/** Isolate a value of unknown script (names). The value itself is not changed. */
export function isolate(value: string): string {
  return `${FSI}${value}${PDI}`;
}

/** Isolate a left-to-right value (account suffixes, references, Latin identifiers). */
export function isolateLtr(value: string): string {
  return `${LRI}${value}${PDI}`;
}

/** Remove the isolate marks (used by tests and accessibility comparisons). */
export function stripIsolates(text: string): string {
  return text.replace(/[⁦-⁩]/g, '');
}

/**
 * Text alignment for app text: the start edge of the active layout direction (right in Arabic RTL,
 * left in English LTR). React Native resolves 'start' against the Yoga `direction` set on the app
 * root. Physical 'left'/'right' must not be used: under RTL, React Native swaps them
 * (RN 0.88 TextAttributeProps: "right" → Gravity.LEFT when RTL), which left-aligned Arabic text.
 */
export const START_ALIGN = 'start' as const;
