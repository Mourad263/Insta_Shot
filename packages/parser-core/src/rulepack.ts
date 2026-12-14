import type { RulePack } from './types.ts';

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

function compiles(source: string): boolean {
  try {
    new RegExp(source, 'u');
    return true;
  } catch {
    return false;
  }
}

/**
 * Structural validation of a rule pack. Returns a list of problems (empty = valid).
 * Signature verification and rollback protection belong to F05 and are not done here.
 */
export function validateRulePack(value: unknown): string[] {
  const problems: string[] = [];
  if (typeof value !== 'object' || value === null) return ['not_an_object'];
  const pack = value as Partial<RulePack>;
  if (pack.schemaVersion !== 1) problems.push('schemaVersion');
  if (typeof pack.bankId !== 'string' || pack.bankId.length === 0) problems.push('bankId');
  if (typeof pack.version !== 'string' || pack.version.length === 0) problems.push('version');
  if (typeof pack.synthetic !== 'boolean') problems.push('synthetic');
  if (typeof pack.productionEnabled !== 'boolean') problems.push('productionEnabled');
  if (!isStringArray(pack.senderIds) || pack.senderIds.length === 0) problems.push('senderIds');
  for (const key of ['creditMarkers', 'messageStarts'] as const) {
    const list = pack[key];
    if (!isStringArray(list) || list.length === 0 || !list.every(compiles)) problems.push(key);
  }
  if (typeof pack.referencePattern !== 'string' || !compiles(pack.referencePattern)) {
    problems.push('referencePattern');
  }
  if (typeof pack.maskChars !== 'string') problems.push('maskChars');
  const identifierRules = Object.entries(pack.identifiers ?? {});
  const validRule = (r: unknown) => {
    const rule = r as { lengths?: unknown; separators?: unknown };
    return (
      Array.isArray(rule.lengths) &&
      rule.lengths.length > 0 &&
      rule.lengths.every((n) => Number.isInteger(n) && n >= 2 && n <= 16) &&
      isStringArray(rule.separators) &&
      rule.separators.every((s) => s.length === 1 && !/[0-9]/.test(s))
    );
  };
  if (
    identifierRules.length === 0 ||
    !identifierRules.every(([k, r]) => (k === 'account_suffix' || k === 'card_suffix') && validRule(r))
  ) {
    problems.push('identifiers');
  }
  if (!Array.isArray(pack.creditTemplates) || pack.creditTemplates.length === 0) {
    problems.push('creditTemplates');
  } else {
    pack.creditTemplates.forEach((t, i) => {
      const ok =
        typeof t.id === 'string' &&
        (t.language === 'ar' || t.language === 'en') &&
        typeof t.pattern === 'string' &&
        t.pattern.startsWith('^') &&
        t.pattern.endsWith('$') &&
        compiles(t.pattern) &&
        t.pattern.includes('(?<amount>');
      if (!ok) problems.push(`creditTemplates[${i}]`);
    });
  }
  if (!Array.isArray(pack.exclusionTemplates)) {
    problems.push('exclusionTemplates');
  } else {
    pack.exclusionTemplates.forEach((t, i) => {
      const ok =
        typeof t.id === 'string' &&
        (t.kind === 'outgoing_transfer' || t.kind === 'card_purchase') &&
        typeof t.prefix === 'string' &&
        t.prefix.startsWith('^') &&
        compiles(t.prefix);
      if (!ok) problems.push(`exclusionTemplates[${i}]`);
    });
  }
  return problems;
}
