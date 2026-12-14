import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { setLanguage } from '../src/i18n';
import { fakeFs } from '../test/fakeFileSystem';
import { grantedStatus, makeNativeMocks } from '../test/nativeMocks';

let mocks = makeNativeMocks();
jest.mock('@instashot/ledger', () => ({ Ledger: new Proxy({}, { get: (_t, k) => (mocks.Ledger as Record<string | symbol, unknown>)[k] }) }));
jest.mock('@instashot/sms-capture', () => ({ SmsCapture: new Proxy({}, { get: (_t, k) => (mocks.SmsCapture as Record<string | symbol, unknown>)[k] }) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const App = require('../App').default as typeof import('../App').default;

const directionOfRoot = () => StyleSheet.flatten(screen.getByTestId('app-root').props.style).direction;

beforeEach(async () => {
  fakeFs.reset();
  mocks = makeNativeMocks();
  await act(async () => setLanguage('ar'));
  fakeFs.reset(); // start each test as a fresh install
});

async function renderApp() {
  await render(<App />);
  await act(async () => {}); // let the initial data load settle
}

describe('language switch', () => {
  it('starts in Arabic RTL with an EN globe button', async () => {
    await renderApp();
    expect(directionOfRoot()).toBe('rtl');
    expect(screen.getByText('إنستا شوت')).toBeTruthy();
    const button = screen.getByTestId('language-switch');
    expect(screen.getByText('EN')).toBeTruthy();
    expect(button.props.accessibilityLabel).toBe('التبديل إلى اللغة الإنجليزية');
    expect(screen.getByTestId('globe-icon')).toBeTruthy();
  });

  it('switches Arabic → English → Arabic with one tap each', async () => {
    await renderApp();
    await fireEvent.press(screen.getByTestId('language-switch'));
    expect(directionOfRoot()).toBe('ltr');
    expect(screen.getByText('Insta Shot')).toBeTruthy();
    expect(screen.getByText('عربي')).toBeTruthy();
    expect(screen.getByTestId('language-switch').props.accessibilityLabel).toBe('Switch language to Arabic');
    expect(screen.getByText("Today's incoming transfers")).toBeTruthy();

    await fireEvent.press(screen.getByTestId('language-switch'));
    expect(directionOfRoot()).toBe('rtl');
    expect(screen.getByText('EN')).toBeTruthy();
    expect(screen.getByText('إجمالي التحويلات الواردة اليوم')).toBeTruthy();
  });

  it('has at least a 48×48 touch target', async () => {
    await renderApp();
    const style = StyleSheet.flatten(screen.getByTestId('language-switch').props.style);
    expect(style.minWidth).toBeGreaterThanOrEqual(48);
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
  });

  it('keeps the current screen and typed input when switching', async () => {
    mocks = makeNativeMocks({ accounts: [], status: grantedStatus });
    await renderApp();
    await fireEvent.press(screen.getByText('إضافة حساب يدويًا'));
    await fireEvent.press(screen.getByText('إضافة يدويًا'));
    await fireEvent.changeText(screen.getByTestId('account-name'), 'حساب المحل');
    await fireEvent.changeText(screen.getByTestId('account-digits'), '0042');
    await fireEvent.press(screen.getByTestId('language-switch'));
    expect(screen.getByTestId('account-setup')).toBeTruthy();
    expect(screen.getByText('Add a bank account')).toBeTruthy();
    expect(screen.getByTestId('account-name').props.value).toBe('حساب المحل');
    expect(screen.getByTestId('account-digits').props.value).toBe('0042'); // leading zeros kept
    // Validation message follows the active language.
    await fireEvent.changeText(screen.getByTestId('account-digits'), '12');
    await fireEvent.press(screen.getByText('Save account'));
    expect(screen.getByText('These digits are not valid for this bank. Enter 4 digits as shown in the message.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('language-switch'));
    expect(screen.getByText('الأرقام غير صحيحة لهذا البنك. اكتب ٤ أرقام كما تظهر في الرسالة.')).toBeTruthy();
    expect(screen.getByTestId('account-digits').props.value).toBe('12');
  });

  it('keeps the permission disclosure open and translates it', async () => {
    mocks = makeNativeMocks({ status: { ...grantedStatus, permission: 'denied' } });
    await renderApp();
    await fireEvent.press(screen.getByText('تفعيل التسجيل التلقائي'));
    expect(screen.getByText('قراءة رسائل البنك')).toBeTruthy();
    await act(async () => setLanguage('en'));
    expect(screen.getByTestId('sms-disclosure')).toBeTruthy();
    expect(screen.getByText('Reading bank messages')).toBeTruthy();
    expect(screen.getByText('Agree and continue')).toBeTruthy();
  });

  it('persists the choice locally', async () => {
    await renderApp();
    await fireEvent.press(screen.getByTestId('language-switch'));
    expect(JSON.parse(fakeFs.storedLanguageFile() ?? '{}')).toEqual({ version: 1, language: 'en' });
    await fireEvent.press(screen.getByTestId('language-switch'));
    expect(JSON.parse(fakeFs.storedLanguageFile() ?? '{}')).toEqual({ version: 1, language: 'ar' });
  });
});
