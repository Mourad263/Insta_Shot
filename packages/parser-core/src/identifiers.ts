import { toAsciiDigits } from './normalize.ts';
import type { IdentifierKind, RulePack } from './types.ts';

/**
 * Normalize a destination identifier using the bank's own rule: Arabic-Indic/Persian digits to
 * ASCII, leading mask characters and the bank's allowed separators removed, then the length must be
 * one the bank declares for that kind. Returns the digits as a string (leading zeros kept) or null.
 * Shared by message parsing and manual account setup so both accept exactly the same values.
 */
export function normalizeIdentifier(pack: RulePack, kind: IdentifierKind, raw: string): string | null {
  const rule = pack.identifiers[kind];
  if (!rule) return null;
  let value = toAsciiDigits(raw).trim();
  while (value.length > 0 && pack.maskChars.includes(value[0] ?? '')) value = value.slice(1);
  for (const separator of rule.separators) value = value.split(separator).join('');
  if (!/^[0-9]+$/.test(value)) return null;
  return rule.lengths.includes(value.length) ? value : null;
}

export function supportedIdentifierKinds(pack: RulePack): IdentifierKind[] {
  return (['account_suffix', 'card_suffix'] as const).filter((kind) => pack.identifiers[kind] !== undefined);
}
