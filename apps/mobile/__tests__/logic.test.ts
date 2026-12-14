import { describe, expect, it } from '@jest/globals';
import type { AccountInfo, DiscoveredAccount } from '@instashot/ledger';
import type { CaptureStatus } from '@instashot/sms-capture';

import { captureState, type CaptureInputs } from '../src/home/captureState';
import { formatCairoDateTime, formatCairoTime, formatCount, formatPiasters, toArabicIndicDigits, toAsciiDigits } from '../src/home/format';
import { isolate, isolateLtr, stripIsolates } from '../src/i18n/direction';
import { LANGUAGES, NAMESPACES, resources } from '../src/i18n/locales';
import { rulePackFor } from '../src/accounts/banks';
import { collectIdentifiers } from '../src/setup/AccountSetupScreen';

const placeholders = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

describe('translation resources', () => {
  it('has the same namespaces and keys in Arabic and English, all non-empty', () => {
    expect(LANGUAGES.sort()).toEqual(['ar', 'en']);
    for (const ns of NAMESPACES) {
      const ar = resources.ar[ns] as Record<string, string>;
      const en = resources.en[ns] as Record<string, string>;
      expect(Object.keys(en).sort()).toEqual(Object.keys(ar).sort());
      for (const key of Object.keys(ar)) {
        expect(ar[key]!.trim()).not.toBe('');
        expect(en[key]!.trim()).not.toBe('');
        expect(placeholders(en[key]!)).toEqual(placeholders(ar[key]!));
      }
    }
  });

  it('labels the language button with the language a tap switches to', () => {
    expect(resources.ar.common.switchLanguageLabel).toBe('EN');
    expect(resources.en.common.switchLanguageLabel).toBe('عربي');
  });
});

describe('financial formatting', () => {
  it('formats piasters per language without changing the value', () => {
    expect(formatPiasters(30000, 'ar')).toBe('٣٠٠ ج.م');
    expect(formatPiasters(30000, 'en')).toBe('EGP 300');
    expect(formatPiasters(150050, 'ar')).toBe('١٬٥٠٠٫٥٠ ج.م');
    expect(formatPiasters(150050, 'en')).toBe('EGP 1,500.50');
    expect(formatPiasters(0, 'ar')).toBe('٠ ج.م');
    expect(formatPiasters(123456789, 'en')).toBe('EGP 1,234,567.89');
  });

  it('both renderings of an amount read back to the same piasters', () => {
    const back = (s: string) => Number((toAsciiDigits(s).match(/[0-9][0-9,٬.٫]*/)?.[0] ?? '').replace(/[,٬]/g, '').replace('٫', '.')) * 100;
    for (const p of [1, 4200, 30000, 150050, 99999999]) {
      expect(Math.round(back(formatPiasters(p, 'ar')))).toBe(p);
      expect(Math.round(back(formatPiasters(p, 'en')))).toBe(p);
    }
  });

  it('formats Cairo time and date with localized digits and month names', () => {
    const at = Date.UTC(2026, 11, 8, 18, 34); // 20:34 in Cairo (UTC+2 in December)
    expect(formatCairoTime(at, 'en')).toBe('20:34');
    expect(formatCairoTime(at, 'ar')).toBe('٢٠:٣٤');
    expect(formatCairoDateTime(at, 'en')).toBe('8 Dec 20:34');
    expect(formatCairoDateTime(at, 'ar')).toBe('٨ ديسمبر ٢٠:٣٤');
    // Crossing midnight in Cairo, not UTC.
    expect(formatCairoDateTime(Date.UTC(2026, 11, 8, 22, 30), 'en')).toBe('9 Dec 00:30');
  });

  it('localizes counts and converts digits both ways', () => {
    expect(formatCount(12, 'ar')).toBe('١٢');
    expect(formatCount(12, 'en')).toBe('12');
    expect(toArabicIndicDigits('20:34')).toBe('٢٠:٣٤');
    expect(toAsciiDigits('١٢٣٤')).toBe('1234');
    expect(toAsciiDigits('۱۲۳۴')).toBe('1234');
  });
});

describe('mixed-language content', () => {
  it('isolates bank values without changing them', () => {
    expect(stripIsolates(isolate('أحمد محمد علي حسن'))).toBe('أحمد محمد علي حسن');
    expect(stripIsolates(isolateLtr('1234'))).toBe('1234');
    expect(isolate('x').startsWith('⁨')).toBe(true);
    expect(isolateLtr('1234')).toBe('⁦1234⁩');
  });
});

describe('account setup identifiers (bank rules)', () => {
  const bm = rulePackFor('banque_misr')!;
  const synthetic = { ...bm, bankId: 'synthetic_bank', identifiers: { account_suffix: { lengths: [6], separators: ['-'] }, card_suffix: { lengths: [3, 4], separators: [] } } };

  it('uses the Banque Misr rule: 4-digit account suffix, leading zeros kept, Arabic-Indic and Persian digits', () => {
    expect(collectIdentifiers(bm, '1234', [])).toEqual([{ kind: 'account_suffix', value: '1234' }]);
    expect(collectIdentifiers(bm, '0042', [])).toEqual([{ kind: 'account_suffix', value: '0042' }]);
    expect(collectIdentifiers(bm, ' ١٢٣٤ ', [])).toEqual([{ kind: 'account_suffix', value: '1234' }]);
    expect(collectIdentifiers(bm, '۱۲۳۴', [])).toEqual([{ kind: 'account_suffix', value: '1234' }]);
  });

  it('rejects unsupported lengths, types and characters; requires one identifier', () => {
    expect(collectIdentifiers(bm, '123', [])).toBe('invalid');
    expect(collectIdentifiers(bm, '12345', [])).toBe('invalid');
    expect(collectIdentifiers(bm, '12a4', [])).toBe('invalid');
    expect(collectIdentifiers(bm, '1234', ['1332'])).toBe('invalid'); // Banque Misr has no card identifier
    expect(collectIdentifiers(bm, '', [])).toBe('needIdentifier');
  });

  it('supports cards and declared separators only where a (synthetic) bank rule allows, without duplicates', () => {
    expect(collectIdentifiers(synthetic, '6001-01', ['1332', '123', '1332'])).toEqual([
      { kind: 'account_suffix', value: '600101' },
      { kind: 'card_suffix', value: '1332' },
      { kind: 'card_suffix', value: '123' },
    ]);
    expect(collectIdentifiers(synthetic, '', ['12'])).toBe('invalid');
  });
});

describe('capture state', () => {
  const status: CaptureStatus = {
    permission: 'granted', keysReady: true, securityLevel: 'hardware', pendingInbox: 0, bankEnabled: true, demoBuild: false,
  };
  const account: AccountInfo = { id: 'a', bankId: 'banque_misr', identifiers: [{ kind: 'account_suffix', value: '1234' }], tracked: true, fingerprintConfirmed: true, nickname: null, paused: false, color: null, icon: null };
  const discovered: DiscoveredAccount = { bankId: 'banque_misr', identifier: { kind: 'account_suffix', value: '1234' }, pendingCount: 1, knownAmountPiasters: 30000, latestAt: 0 };
  const base: CaptureInputs = { platform: 'android', status, accounts: [account], discovered: [], permissionOutcome: 'not_requested', skipped: false };
  const state = (over: Partial<CaptureInputs>) => captureState({ ...base, ...over });

  it('reports active only when an active, confirmed account exists', () => {
    expect(state({})).toBe('active');
  });

  it('makes SMS optional: not configured, skipped, denied and blocked are distinct', () => {
    const denied = { ...status, permission: 'denied' as const };
    expect(state({ status: denied, accounts: [] })).toBe('not_configured');
    expect(state({ status: denied, skipped: true })).toBe('skipped');
    expect(state({ status: denied, permissionOutcome: 'denied' })).toBe('permission_denied');
    expect(state({ status: denied, permissionOutcome: 'blocked' })).toBe('permission_blocked');
  });

  it('waits for the first transfer, shows discoveries, and reports paused monitoring', () => {
    expect(state({ accounts: [] })).toBe('waiting_first_transfer');
    expect(state({ accounts: [], discovered: [discovered] })).toBe('discovered');
    expect(state({ accounts: [{ ...account, paused: true }] })).toBe('paused');
    // An ignored account is not monitoring.
    expect(state({ accounts: [{ ...account, tracked: false }] })).toBe('waiting_first_transfer');
  });

  it('keeps the existing first-message and bank-enablement states', () => {
    expect(state({ status: { ...status, bankEnabled: false } })).toBe('bank_not_enabled');
    expect(state({ accounts: [{ ...account, fingerprintConfirmed: false }] })).toBe('awaiting_first_message');
  });

  it('reports unavailable capture and iOS automation honestly', () => {
    expect(state({ status: { ...status, keysReady: false } })).toBe('unavailable');
    expect(state({ platform: 'ios' })).toBe('ios_automation');
  });
});
