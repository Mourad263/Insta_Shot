import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { fakeFs } from '../test/fakeFileSystem';

type I18nModule = typeof import('../src/i18n');

/**
 * Simulates an app restart: a fresh module registry gives a new i18next instance, and initI18n()
 * reads the stored preference exactly as index.ts does at startup. The in-memory file store (the
 * device's storage) survives because it is shared via jest.mock in test/setup.ts.
 */
function restartApp(): { i18n: I18nModule; i18next: typeof import('i18next').default } {
  let loaded!: { i18n: I18nModule; i18next: typeof import('i18next').default };
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const i18n = require('../src/i18n') as I18nModule;
    i18n.initI18n();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('i18next');
    loaded = { i18n, i18next: mod.default ?? mod };
  });
  return loaded;
}

beforeEach(() => fakeFs.reset());

describe('language persistence', () => {
  it('opens in Arabic on first launch, whatever the device language', () => {
    const { i18n, i18next } = restartApp();
    expect(i18n.currentLanguage()).toBe('ar');
    expect(i18next.t('common:appName')).toBe('إنستا شوت');
  });

  it('keeps English after a restart', () => {
    restartApp().i18n.setLanguage('en');
    const { i18n, i18next } = restartApp();
    expect(i18n.currentLanguage()).toBe('en');
    expect(i18next.t('common:appName')).toBe('Insta Shot');
  });

  it('keeps Arabic after switching back and restarting', () => {
    const first = restartApp().i18n;
    first.setLanguage('en');
    first.setLanguage('ar');
    expect(restartApp().i18n.currentLanguage()).toBe('ar');
  });

  it('falls back to Arabic for corrupted, unknown or unreadable stored values', () => {
    for (const content of ['not json', '{"version":1,"language":"fr"}', '{"version":2,"language":"en"}', 'null', '']) {
      fakeFs.setStoredLanguageFile(content);
      expect(restartApp().i18n.currentLanguage()).toBe('ar');
    }
    fakeFs.setStoredLanguageFile('{"version":1,"language":"en"}');
    fakeFs.failures.read = true;
    expect(restartApp().i18n.currentLanguage()).toBe('ar');
  });

  it('still switches when the preference cannot be written', () => {
    fakeFs.failures.write = true;
    const { i18n } = restartApp();
    expect(() => i18n.setLanguage('en')).not.toThrow();
    expect(i18n.currentLanguage()).toBe('en');
    expect(fakeFs.storedLanguageFile()).toBeUndefined();
  });

  it('works offline: initialization is synchronous with bundled resources', () => {
    const { i18next } = restartApp();
    expect(i18next.isInitialized).toBe(true);
    expect(i18next.hasResourceBundle('en', 'home')).toBe(true);
    expect(i18next.hasResourceBundle('ar', 'disclosure')).toBe(true);
  });
});
