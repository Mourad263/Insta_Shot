import banqueMisr from '@instashot/bank-rules/rulepacks/banque-misr.json';
import { type RulePack, validateRulePack } from '@instashot/parser-core';

function isRulePack(value: unknown): value is RulePack {
  return validateRulePack(value).length === 0;
}

/**
 * Banks the app can configure: exactly the shipped rule packs (the authoritative source). Whether a
 * bank records automatically in this build is a separate gate (rule pack productionEnabled).
 */
const SHIPPED_RULE_PACKS: unknown[] = [banqueMisr];
export const BANK_RULE_PACKS: RulePack[] = SHIPPED_RULE_PACKS.filter(isRulePack);

export function rulePackFor(bankId: string): RulePack | undefined {
  return BANK_RULE_PACKS.find((p) => p.bankId === bankId);
}

/** Translation key (accounts namespace) for a bank's display name; unknown ids get a generic label. */
export function bankNameKey(bankId: string): 'bank_banque_misr' | 'bank_unknown' {
  return bankId === 'banque_misr' ? 'bank_banque_misr' : 'bank_unknown';
}

/**
 * Synthetic example of each bank's approved incoming message (bank SMS are Arabic, so it is shown as
 * written in both languages). Only the destination identifier is highlighted. Never real data.
 */
export const SYNTHETIC_EXAMPLES: Record<string, { before: string; highlight: string; after: string }> = {
  banque_misr: {
    before: 'تم إضافة تحويل لحظي لحسابكم رقم xxx',
    highlight: '1234',
    after: ' بمبلغ 300 جم من أحمد محمد ...',
  },
};
