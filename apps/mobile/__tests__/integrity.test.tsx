import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { setLanguage } from '../src/i18n';
import { toAsciiDigits } from '../src/home/format';
import { fakeFs } from '../test/fakeFileSystem';
import { makeNativeMocks } from '../test/nativeMocks';

let mocks = makeNativeMocks();
jest.mock('@instashot/ledger', () => ({ Ledger: new Proxy({}, { get: (_t, k) => (mocks.Ledger as Record<string | symbol, unknown>)[k] }) }));
jest.mock('@instashot/sms-capture', () => ({ SmsCapture: new Proxy({}, { get: (_t, k) => (mocks.SmsCapture as Record<string | symbol, unknown>)[k] }) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const App = require('../App').default as typeof import('../App').default;

const displayedPiasters = () => {
  const text = String(screen.getByTestId('today-total-amount').props.children);
  const number = toAsciiDigits(text).match(/[0-9][0-9,٬.٫]*/)?.[0] ?? '';
  return Math.round(Number(number.replace(/[,٬]/g, '').replace('٫', '.')) * 100);
};

beforeEach(async () => {
  fakeFs.reset();
  mocks = makeNativeMocks();
  await act(async () => setLanguage('ar'));
});

describe('financial integrity under language switching', () => {
  it('switching 10 times writes nothing to the ledger or capture and keeps the total', async () => {
    await render(<App />);
    await act(async () => {});
    const sweepsBefore = mocks.SmsCapture.requestSweep.mock.calls.length;
    expect(displayedPiasters()).toBe(30000);

    for (let i = 0; i < 10; i++) {
      await fireEvent.press(screen.getByTestId('language-switch'));
      expect(displayedPiasters()).toBe(30000);
    }

    expect(mocks.Ledger.createAccount).not.toHaveBeenCalled();
    expect(mocks.Ledger.addIdentifier).not.toHaveBeenCalled();
    expect(mocks.Ledger.removeIdentifier).not.toHaveBeenCalled();
    expect(mocks.Ledger.setAccountAppearance).not.toHaveBeenCalled();
    expect(mocks.Ledger.confirmFirstMessage).not.toHaveBeenCalled();
    expect(mocks.SmsCapture.requestSweep.mock.calls.length).toBe(sweepsBefore);
    // Language changes re-render only; they do not reload or re-query the ledger.
    expect(mocks.Ledger.getHomeSummary.mock.calls.length).toBe(1);
  });

  it('the language store holds only the language, never financial data', async () => {
    await render(<App />);
    await act(async () => {});
    await fireEvent.press(screen.getByTestId('language-switch'));
    const stored = [...fakeFs.files.values()].join('\n');
    expect(stored).toBe('{"version":1,"language":"en"}');
  });
});
