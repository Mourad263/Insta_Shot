import type ar from '../ar/home';
import type { Translation } from '../types';

export default {
  todayIncomingTotal: "Today's incoming transfers",
  todayTotalA11y: "Today's incoming transfers {{amount}}, transfers: {{count}}",
  transfersCount: 'Transfers: {{count}}',
  latestTransfers: 'Latest incoming transfers',
  emptyTransfers:
    'No transfers yet. They appear here automatically when an incoming transfer SMS arrives from your bank, even with the phone locked.',
  from: 'From {{name}}',
  account: 'Account •••• {{value}}',
  card: 'Card •••• {{value}}',
  whenAndAccount: '{{when}}  ·  {{account}}',
  transferA11y: 'Incoming transfer {{amount}}, {{when}}',
  trustBankSms: 'Bank SMS',
  trustUserVerified: 'Verified by you',
} satisfies Translation<typeof ar>;
