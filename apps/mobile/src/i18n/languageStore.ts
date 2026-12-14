import { readSettingsFile, writeSettingsFile } from '../settings/settingsFile';
import type { Language } from './locales';

/** Arabic on first launch, and whenever the stored value is missing or unreadable (constitution XI). */
export const DEFAULT_LANGUAGE: Language = 'ar';

const FILE = 'language.json';
const VERSION = 1;

function isLanguage(value: unknown): value is Language {
  return value === 'ar' || value === 'en';
}

/** Read before the first render so the first frame already has the stored language and direction. */
export function readStoredLanguage(): Language {
  const parsed = readSettingsFile(FILE);
  if (typeof parsed !== 'object' || parsed === null) return DEFAULT_LANGUAGE;
  const { version, language } = parsed as { version?: unknown; language?: unknown };
  return version === VERSION && isLanguage(language) ? language : DEFAULT_LANGUAGE;
}

/** Returns false if the preference could not be written; the in-memory language still applies. */
export function writeStoredLanguage(language: Language): boolean {
  return writeSettingsFile(FILE, { version: VERSION, language });
}
