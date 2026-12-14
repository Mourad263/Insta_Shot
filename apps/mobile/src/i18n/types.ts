import type { resources } from './locales';

// Typed translation keys: t('missing_key') is a compile error. Arabic defines the key set.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: (typeof resources)['ar'];
    returnNull: false;
  }
}
