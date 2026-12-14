import type ar from '../ar/common';
import type { Translation } from '../types';

export default {
  appName: 'Insta Shot',
  loading: 'Loading…',
  retry: 'Retry',
  ledgerUnavailable: 'The encrypted ledger cannot be opened right now. Unlock the phone and try again.',
  switchLanguageLabel: 'عربي',
  switchLanguageA11y: 'Switch language to Arabic',
  currency: 'EGP',
  month_1: 'Jan',
  month_2: 'Feb',
  month_3: 'Mar',
  month_4: 'Apr',
  month_5: 'May',
  month_6: 'Jun',
  month_7: 'Jul',
  month_8: 'Aug',
  month_9: 'Sep',
  month_10: 'Oct',
  month_11: 'Nov',
  month_12: 'Dec',
} satisfies Translation<typeof ar>;
