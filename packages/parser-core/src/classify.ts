import { parseAmountToPiasters } from './amount.ts';
import { normalizeIdentifier } from './identifiers.ts';
import { normalizeBody } from './normalize.ts';
import type { Classification, IncomingMessage, ParsedFields, RulePack, Signal } from './types.ts';

const EMPTY_FIELDS: ParsedFields = {
  amountPiasters: null,
  currency: null,
  destinationId: null,
  destinationKind: null,
  reference: null,
  counterpartyName: null,
  textDate: null,
  textTime: null,
};

const CURRENCY_EGP = /^(?:جم|جنيه|ج\.م|EGP)$/u;

export function findRulePack(sender: string, rulePacks: RulePack[]): RulePack | null {
  const wanted = sender.trim().toLowerCase();
  return rulePacks.find((p) => p.senderIds.some((id) => id.toLowerCase() === wanted)) ?? null;
}

function countMatches(text: string, sources: string[]): number {
  let total = 0;
  for (const source of sources) {
    total += text.match(new RegExp(source, 'gu'))?.length ?? 0;
  }
  return total;
}

/** "08-12-2026" (day-month-year as Banque Misr writes it) → "2026-12-08", or null if invalid. */
function toIsoDate(raw: string | undefined): string | null {
  const m = raw ? /^(\d{2})-(\d{2})-(\d{4})$/.exec(raw) : null;
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function toTime(raw: string | undefined): string | null {
  const m = raw ? /^(\d{2}):(\d{2})$/.exec(raw) : null;
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return raw ?? null;
}

function base(pack: RulePack | null, messageType: Classification['messageType']): Classification {
  return {
    bankId: pack?.bankId ?? null,
    rulePackVersion: pack?.version ?? null,
    messageType,
    templateId: null,
    fields: { ...EMPTY_FIELDS },
    missing: {},
    signals: [],
  };
}

/**
 * Classify one message against the rule packs. Never guesses: a value that is not found exactly
 * where an approved template expects it stays null with a reason in `missing`.
 */
export function classify(message: IncomingMessage, rulePacks: RulePack[]): Classification {
  const pack = findRulePack(message.sender, rulePacks);
  if (!pack) return base(null, 'not_bank');

  const text = normalizeBody(message.body);
  const looksIncoming = countMatches(text, pack.creditMarkers) > 0;
  const starts = countMatches(text, pack.messageStarts);

  if (looksIncoming && starts > 1) {
    return unknownIncoming(pack, ['multiple_messages']);
  }

  if (looksIncoming) {
    for (const template of pack.creditTemplates) {
      const groups = new RegExp(template.pattern, 'u').exec(text)?.groups;
      if (!groups) continue;
      return incoming(pack, template.id, groups);
    }
    return unknownIncoming(pack, ['unexpected_structure']);
  }

  for (const template of pack.exclusionTemplates) {
    if (new RegExp(template.prefix, 'u').test(text)) {
      return { ...base(pack, template.kind), templateId: template.id };
    }
  }
  return base(pack, 'other');
}

function unknownIncoming(pack: RulePack, signals: Signal[]): Classification {
  return {
    ...base(pack, 'unknown_incoming'),
    missing: { amountPiasters: signals[0] ?? 'unexpected_structure' },
    signals,
  };
}

function incoming(pack: RulePack, templateId: string, groups: Record<string, string | undefined>): Classification {
  const result: Classification = { ...base(pack, 'incoming_transfer'), templateId };
  const fields = result.fields;
  const missing = result.missing;
  const signals: Signal[] = [];

  fields.amountPiasters = groups.amount !== undefined ? parseAmountToPiasters(groups.amount) : null;
  if (fields.amountPiasters === null) missing.amountPiasters = 'unparseable_amount';

  fields.currency = groups.currency !== undefined && CURRENCY_EGP.test(groups.currency) ? 'EGP' : null;
  if (fields.currency === null) missing.currency = 'unknown_currency';

  // The destination comes only from the template's named group and the bank's identifier rule:
  // `account` → account_suffix, `card` → card_suffix. Never from references or phone numbers.
  const kind = groups.account !== undefined ? 'account_suffix' : groups.card !== undefined ? 'card_suffix' : null;
  const raw = groups.account ?? groups.card;
  const destination = kind !== null && raw !== undefined ? normalizeIdentifier(pack, kind, raw) : null;
  fields.destinationId = destination;
  fields.destinationKind = destination !== null ? kind : null;
  if (destination === null) missing.destinationId = kind === null ? 'not_in_message' : 'unsupported_identifier';

  const reference = groups.reference;
  if (reference !== undefined && new RegExp(pack.referencePattern, 'u').test(reference)) {
    fields.reference = reference;
  } else {
    missing.reference = 'invalid_reference';
    signals.push('invalid_reference');
  }

  const name = groups.name?.trim();
  fields.counterpartyName = name && name.length > 0 ? name : null;
  if (fields.counterpartyName === null) missing.counterpartyName = 'not_in_message';

  fields.textDate = toIsoDate(groups.date);
  if (fields.textDate === null) missing.textDate = 'invalid_date';
  fields.textTime = toTime(groups.time);
  if (fields.textTime === null) missing.textTime = 'invalid_time';

  // An approved template that matched but whose amount or currency did not parse is not reliable.
  if (fields.amountPiasters === null || fields.currency === null) signals.push('unexpected_structure');

  result.signals = signals;
  return result;
}
