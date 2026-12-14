/* eslint-disable import/no-named-as-default-member -- the shared i18next instance is used on purpose (react-i18next binds to it) */
import i18next from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';

import { DEFAULT_LANGUAGE, readStoredLanguage, writeStoredLanguage } from './languageStore';
import { type Language, NAMESPACES, resources } from './locales';
import './types';

export { DEFAULT_LANGUAGE } from './languageStore';
export type { Language, Namespace } from './locales';
export { isolate, isolateLtr, START_ALIGN } from './direction';

export type Direction = 'rtl' | 'ltr';

export function directionOf(language: Language): Direction {
  return language === 'ar' ? 'rtl' : 'ltr';
}

/**
 * Synchronous initialization with bundled resources (offline). Called once in index.ts before the
 * root component registers, with the stored language, so there is no first-frame flash.
 * Safe to call again (tests simulate restarts by re-importing modules).
 */
export function initI18n(language: Language = readStoredLanguage()) {
  if (i18next.isInitialized) {
    void i18next.changeLanguage(language);
    return i18next;
  }
  void i18next.use(initReactI18next).init({
    resources,
    lng: language,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: ['ar', 'en'],
    ns: NAMESPACES,
    defaultNS: 'common',
    initAsync: false,
    interpolation: { escapeValue: false }, // React escapes; values must not be HTML-encoded.
    returnNull: false,
    react: { useSuspense: false },
  });
  return i18next;
}

export function currentLanguage(): Language {
  return i18next.language === 'en' ? 'en' : 'ar';
}

/** Applies immediately (no restart; React state is kept) and persists locally. */
export function setLanguage(language: Language): void {
  void i18next.changeLanguage(language);
  writeStoredLanguage(language);
}

export function toggleLanguage(): Language {
  const next: Language = currentLanguage() === 'ar' ? 'en' : 'ar';
  setLanguage(next);
  return next;
}

export interface LanguageInfo {
  language: Language;
  direction: Direction;
  isRTL: boolean;
}

/** Re-renders on language change. */
export function useLanguage(): LanguageInfo {
  const { i18n } = useTranslation();
  const language: Language = i18n.language === 'en' ? 'en' : 'ar';
  const direction = directionOf(language);
  return { language, direction, isRTL: direction === 'rtl' };
}

export { useTranslation };
