import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { type Language, setLanguage } from '../src/i18n';
import { fakeFs } from '../test/fakeFileSystem';
import { grantedStatus, makeNativeMocks } from '../test/nativeMocks';

// Regression for the device bug: Arabic text was left-aligned because DirText used physical
// textAlign 'right', which React Native swaps under RTL layout. Text must use 'start', which
// follows the Yoga direction set on the app root (rtl for Arabic, ltr for English).

let mocks = makeNativeMocks({ accounts: [], status: grantedStatus });
jest.mock('@instashot/ledger', () => ({ Ledger: new Proxy({}, { get: (_t, k) => (mocks.Ledger as Record<string | symbol, unknown>)[k] }) }));
jest.mock('@instashot/sms-capture', () => ({ SmsCapture: new Proxy({}, { get: (_t, k) => (mocks.SmsCapture as Record<string | symbol, unknown>)[k] }) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const App = require('../App').default as typeof import('../App').default;

const empty = { todayTotalPiasters: 0, todayCount: 0, latest: [], review: { count: 0, knownAmountPiasters: 0, items: [] } };

const styleOf = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) ?? {};
const rootDirection = () => styleOf(screen.getByTestId('app-root')).direction;
const alignOfText = (text: string | RegExp) => styleOf(screen.getByText(text)).textAlign;

/** No rendered text may use physical left/right: React Native flips them under RTL. */
function expectNoPhysicalAlignment() {
  for (const node of screen.getAllByText(/.+/)) {
    expect(['left', 'right']).not.toContain(styleOf(node).textAlign);
  }
}

async function renderAppIn(language: Language) {
  await act(async () => setLanguage(language));
  await render(<App />);
  await act(async () => {});
}

beforeEach(() => {
  fakeFs.reset();
  mocks = makeNativeMocks({ accounts: [], status: grantedStatus, summary: empty });
});

describe('text alignment follows the language direction', () => {
  it('Arabic Home: RTL root and start-aligned blocks from the device screenshot', async () => {
    await renderAppIn('ar');
    expect(rootDirection()).toBe('rtl');
    for (const text of [
      'إجمالي التحويلات الواردة اليوم',
      '٠ ج.م',
      'عدد التحويلات: ٠',
      'في انتظار أول تحويل وارد',
      'سنكتشف حسابك تلقائيًا عند وصول رسالة تحويل من أحد البنوك المدعومة.',
      'آخر التحويلات الواردة',
      /^لا توجد تحويلات بعد/,
    ]) {
      expect(alignOfText(text)).toBe('start');
    }
    expectNoPhysicalAlignment();
  });

  it('English Home: LTR root and start-aligned blocks', async () => {
    await renderAppIn('en');
    expect(rootDirection()).toBe('ltr');
    for (const text of [
      "Today's incoming transfers",
      'EGP 0',
      'Transfers: 0',
      'Waiting for the first incoming transfer',
      'We will find your account automatically when a transfer message arrives from a supported bank.',
      'Latest incoming transfers',
      /^No transfers yet/,
    ]) {
      expect(alignOfText(text)).toBe('start');
    }
    expectNoPhysicalAlignment();
  });

  it('account setup stays start-aligned in both languages, switching instantly', async () => {
    await renderAppIn('ar');
    await fireEvent.press(screen.getByText('إضافة حساب يدويًا'));
    await fireEvent.press(screen.getByText('إضافة يدويًا'));
    expect(alignOfText('إضافة حساب بنكي')).toBe('start');
    expect(alignOfText(/^أدخل أرقام الحساب الظاهرة/)).toBe('start');
    expectNoPhysicalAlignment();

    await fireEvent.press(screen.getByTestId('language-switch'));
    expect(rootDirection()).toBe('ltr');
    expect(screen.getByTestId('account-setup')).toBeTruthy();
    expect(alignOfText('Add a bank account')).toBe('start');
    expectNoPhysicalAlignment();
  });

  it('permission disclosure (separate modal root) carries the direction and start alignment', async () => {
    mocks = makeNativeMocks({ accounts: [], status: { ...grantedStatus, permission: 'denied' }, summary: empty });
    await renderAppIn('ar');
    await fireEvent.press(screen.getByText('تفعيل التسجيل التلقائي'));
    const sheetRoot = screen.getByTestId('sms-disclosure').parent;
    expect(styleOf(sheetRoot as never).direction).toBe('rtl');
    expect(alignOfText('قراءة رسائل البنك')).toBe('start');
    expectNoPhysicalAlignment();

    await act(async () => setLanguage('en'));
    expect(styleOf(screen.getByTestId('sms-disclosure').parent as never).direction).toBe('ltr');
    expect(alignOfText('Reading bank messages')).toBe('start');
  });

  it('keeps currency, digits and identifiers intact in both directions', async () => {
    await renderAppIn('ar');
    expect(screen.getByText('٠ ج.م')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('language-switch'));
    expect(screen.getByText('EGP 0')).toBeTruthy();
  });
});
