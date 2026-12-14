import type ar from '../ar/review';
import type { Translation } from '../types';

export default {
  title: 'Waiting for review ({{count}})',
  knownAmount: 'Not counted in the total: {{amount}}',
  noAmount: 'Amount not confirmed',
  confirmFirstMessage: 'I checked it in my bank app',
  confirmFailed: 'The message could not be confirmed. Try again.',
  reason_fingerprint_unconfirmed: 'First message for this account: check it in your bank app, then confirm.',
  reason_unexpected_structure: 'Unknown message format.',
  reason_multiple_messages: 'The message contains more than one transaction.',
  reason_invalid_reference: 'Invalid reference number.',
  reason_unregistered_destination: 'The account in the message is not registered.',
  reason_bank_not_enabled: 'The bank is not enabled for automatic recording.',
  reason_conflicting_reference: 'Same reference with a different amount or account.',
  reason_unknown: 'Unknown reason.',
} satisfies Translation<typeof ar>;
