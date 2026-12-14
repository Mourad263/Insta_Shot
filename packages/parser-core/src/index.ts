import { classify } from './classify.ts';
import { decide } from './decide.ts';
import type { ParseFailure, ParseRequest, ParseResult } from './types.ts';

export const PARSER_VERSION = '0.1.0';

export { classify, findRulePack } from './classify.ts';
export { decide } from './decide.ts';
export { parseAmountToPiasters } from './amount.ts';
export { normalizeIdentifier, supportedIdentifierKinds } from './identifiers.ts';
export { normalizeBody, toAsciiDigits } from './normalize.ts';
export { validateRulePack } from './rulepack.ts';
export type * from './types.ts';

/** Classify and decide one message. Deterministic; no I/O, clock, locale or network. */
export function parse(request: ParseRequest): ParseResult {
  const classification = classify(request.message, request.rulePacks);
  const { decision, signals } = decide(classification, request.message.sender, request.context);
  return { ok: true, parserVersion: PARSER_VERSION, ...classification, signals, decision };
}

function isRequest(value: unknown): value is ParseRequest {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Partial<ParseRequest>;
  return (
    typeof r.message?.sender === 'string' &&
    typeof r.message.body === 'string' &&
    typeof r.message.receivedAt === 'number' &&
    Array.isArray(r.rulePacks) &&
    Array.isArray(r.context?.enabledBankIds) &&
    Array.isArray(r.context.accounts) &&
    Array.isArray(r.context.fingerprints)
  );
}

/** JSON-in / JSON-out entry used by every host. Never throws. */
export function parseJson(input: string): string {
  let request: unknown;
  try {
    request = JSON.parse(input);
  } catch {
    return JSON.stringify({ ok: false, error: 'invalid_input' } satisfies ParseFailure);
  }
  if (!isRequest(request)) return JSON.stringify({ ok: false, error: 'invalid_input' } satisfies ParseFailure);
  try {
    return JSON.stringify(parse(request));
  } catch {
    return JSON.stringify({ ok: false, error: 'internal' } satisfies ParseFailure);
  }
}
