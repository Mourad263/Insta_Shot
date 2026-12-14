import type ar from '../ar/setup';
import type { Translation } from '../types';

export default {
  title: 'Add a bank account',
  bank: 'Bank',
  chooseBank: 'Choose the bank',
  name: 'Account name',
  namePlaceholder: 'For example: Shop account',
  defaultName: '{{bank}} {{digits}}',
  accountDigits: 'Digits shown in the transfer message',
  accountDigitsHint: 'Enter the account digits shown in incoming transfer messages ({{lengths}} digits).',
  help: 'Where can I find these digits?',
  helpBody: 'Open an incoming transfer message from your bank. The highlighted digits in the example are what you enter here. This is an illustration, not a real message.',
  cards: 'Cards linked to this account',
  cardDigitsHint: 'The last {{lengths}} digits of the card as shown in the message.',
  addCard: 'Add another card',
  removeCard: 'Remove card',
  appearance: 'Account color',
  save: 'Save account',
  cancel: 'Cancel',
  invalid: 'These digits are not valid for this bank. Enter {{lengths}} digits as shown in the message.',
  needIdentifier: 'Enter the account digits shown in the transfer message.',
  duplicate: 'These digits are already registered for another account at the same bank.',
  saveFailed: 'The account could not be saved. Try again.',
  digitsInputA11y: '{{label}} digits',
  or: 'or',
} satisfies Translation<typeof ar>;
