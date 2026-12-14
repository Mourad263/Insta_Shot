import type ar from '../ar/disclosure';
import type { Translation } from '../types';

export default {
  title: 'Reading bank messages',
  body: 'Insta Shot reads incoming SMS from supported banks only, to record transfers you receive automatically. Processing happens and data is stored encrypted on your phone only; nothing is sent to any server. Messages from any other sender are ignored immediately and never stored, and no message in your messages app is changed or deleted.',
  accept: 'Agree and continue',
  decline: 'Not now',
} satisfies Translation<typeof ar>;
