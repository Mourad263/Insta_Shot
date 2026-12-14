import type { Classification, Decision, ParseContext, Signal } from './types.ts';

const DROP: Decision = { action: 'drop', status: null, accountId: null, ignoredKind: null };

/**
 * Apply the auto-record gate (constitution III, master document "Outcome"):
 * confirmed only when the bank is enabled, an approved template matched, amount and currency
 * parsed, the destination matches exactly one tracked account, that account's fingerprint is
 * confirmed for this sender and template, and no signal was raised.
 */
export function decide(
  classification: Classification,
  sender: string,
  context: ParseContext,
): { decision: Decision; signals: Signal[] } {
  const signals = [...classification.signals];
  const bankId = classification.bankId;

  switch (classification.messageType) {
    case 'not_bank':
      return { decision: DROP, signals };
    case 'outgoing_transfer':
    case 'card_purchase':
    case 'other':
      return {
        decision: { action: 'ignore', status: null, accountId: null, ignoredKind: classification.messageType },
        signals,
      };
    case 'unknown_incoming':
      if (bankId !== null && !context.enabledBankIds.includes(bankId)) signals.push('bank_not_enabled');
      return { decision: { action: 'record', status: 'review', accountId: null, ignoredKind: null }, signals };
    case 'incoming_transfer':
      break;
  }

  if (bankId === null) return { decision: DROP, signals };
  if (!context.enabledBankIds.includes(bankId)) signals.push('bank_not_enabled');

  const { destinationId, destinationKind } = classification.fields;
  if (destinationId === null || destinationKind === null) {
    // No reliable destination: never guess an account (not even the only one for this bank).
    signals.push('missing_destination');
    return { decision: { action: 'record', status: 'review', accountId: null, ignoredKind: null }, signals };
  }
  // Same bank, same identifier kind and same normalized digits. Account digits never match card digits.
  const matches = context.accounts.filter(
    (a) => a.bankId === bankId && a.identifiers.some((id) => id.kind === destinationKind && id.value === destinationId),
  );

  const account = matches.length === 1 ? matches[0] : undefined;
  if (account === undefined) {
    signals.push('unregistered_destination');
    return { decision: { action: 'record', status: 'unassigned', accountId: null, ignoredKind: null }, signals };
  }
  if (!account.tracked) {
    return {
      decision: { action: 'ignore', status: null, accountId: null, ignoredKind: 'excluded_account' },
      signals,
    };
  }

  const senderLower = sender.trim().toLowerCase();
  const fingerprinted = context.fingerprints.some(
    (f) =>
      f.bankId === bankId &&
      f.accountId === account.id &&
      f.templateId === classification.templateId &&
      f.senderId.toLowerCase() === senderLower,
  );
  if (!fingerprinted) signals.push('fingerprint_unconfirmed');

  return {
    decision: {
      action: 'record',
      status: signals.length === 0 ? 'confirmed' : 'review',
      accountId: account.id,
      ignoredKind: null,
    },
    signals,
  };
}
