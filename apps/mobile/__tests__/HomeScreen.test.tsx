import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { HomeSummary } from '@instashot/ledger';
import type { CaptureStatus } from '@instashot/sms-capture';

import { HomeScreen, type HomeScreenProps } from '../src/home/HomeScreen';
import { type Language, setLanguage } from '../src/i18n';
import { stripIsolates } from '../src/i18n/direction';
import { fakeFs } from '../test/fakeFileSystem';
import { ownerSetSummary } from '../test/nativeMocks';

const status: CaptureStatus = {
  permission: 'denied', keysReady: true, securityLevel: 'hardware', pendingInbox: 0, bankEnabled: true, demoBuild: false,
};
const empty: HomeSummary = { todayTotalPiasters: 0, todayCount: 0, latest: [], review: { count: 0, knownAmountPiasters: 0, items: [] } };
const reviewSummary: HomeSummary = {
  ...empty,
  review: {
    count: 2,
    knownAmountPiasters: 30000,
    items: [
      { id: 'r1', amountPiasters: 30000, occurredAt: 0, counterpartyName: null, destinationId: '1234', destinationKind: 'account_suffix', trust: 'bank_sms', status: 'review', signals: ['fingerprint_unconfirmed'], confirmable: true },
      { id: 'r2', amountPiasters: null, occurredAt: 0, counterpartyName: null, destinationId: null, destinationKind: null, trust: 'bank_sms', status: 'review', signals: ['multiple_messages'], confirmable: false },
    ],
  },
};

async function renderHome(language: Language, overrides: Partial<HomeScreenProps> = {}) {
  await act(async () => setLanguage(language));
  const props: HomeScreenProps = {
    summary: empty, discovered: [], status, state: 'not_configured', error: false, refreshing: false,
    onRefresh: jest.fn(), onRetry: jest.fn(), onEnableCapture: jest.fn(), onSkipCapture: jest.fn(), onOpenSettings: jest.fn(),
    onAddManually: jest.fn(), onManageAccounts: jest.fn(), onApproveDiscovered: jest.fn(), onIgnoreDiscovered: jest.fn(),
    onConfirmFirstMessage: jest.fn(), ...overrides,
  };
  await render(<HomeScreen {...props} />);
  return props;
}

const alignOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).textAlign;

beforeEach(() => fakeFs.reset());

describe('HomeScreen in Arabic (RTL)', () => {
  it('shows the real empty state', async () => {
    const props = await renderHome('ar');
    expect(screen.getByText('إجمالي التحويلات الواردة اليوم')).toBeTruthy();
    expect(screen.getByTestId('today-total-amount')).toHaveTextContent('٠ ج.م');
    expect(screen.getByTestId('empty-transfers')).toBeTruthy();
    expect(screen.getByTestId('capture-not_configured')).toBeTruthy();
    expect(screen.getByLabelText('إجمالي التحويلات الواردة اليوم ٠ ج.م، عدد التحويلات ٠')).toBeTruthy();
    expect(alignOf('today-total-amount')).toBe('start');
    await fireEvent.press(screen.getByText('تفعيل التسجيل التلقائي'));
    expect(props.onEnableCapture).toHaveBeenCalled();
  });

  it('shows one transfer of 300 with the account suffix exactly as received', async () => {
    await renderHome('ar', { summary: ownerSetSummary, state: 'active', status: { ...status, permission: 'granted' } });
    expect(screen.getByTestId('today-total-amount')).toHaveTextContent('٣٠٠ ج.م');
    expect(screen.getAllByTestId('transfer-row')).toHaveLength(1);
    const row = stripIsolates(screen.getByTestId('transfer-row').props.accessibilityLabel as string);
    expect(row).toContain('٣٠٠ ج.م');
    expect(row).toContain('٨ ديسمبر ٢٠:٣٤');
    expect(row).toContain('من أحمد محمد علي حسن');
    expect(row).toContain('حساب •••• 1234'); // Latin digits preserved, not converted
    expect(screen.getByText('رسالة بنكية')).toBeTruthy();
  });

  it('shows review items outside the total, confirm only where allowed', async () => {
    const props = await renderHome('ar', { summary: reviewSummary, state: 'awaiting_first_message', status: { ...status, permission: 'granted' } });
    expect(screen.getByTestId('today-total-amount')).toHaveTextContent('٠ ج.م');
    expect(screen.getByText('بانتظار المراجعة (٢)')).toBeTruthy();
    expect(screen.getByText('المبلغ غير مؤكد')).toBeTruthy();
    expect(screen.getByText('الرسالة تحتوي على أكثر من عملية.')).toBeTruthy();
    const confirm = screen.getAllByText('تحققت منها في تطبيق البنك');
    expect(confirm).toHaveLength(1);
    await fireEvent.press(confirm[0]!);
    expect(props.onConfirmFirstMessage).toHaveBeenCalledWith('r1');
  });

  it('shows errors and the blocked-permission action', async () => {
    const props = await renderHome('ar', { state: 'permission_blocked', error: true, confirmFailed: true, summary: reviewSummary });
    await fireEvent.press(screen.getByText('فتح الإعدادات'));
    expect(props.onOpenSettings).toHaveBeenCalled();
    expect(screen.getByText('لا يمكن فتح السجل المشفر الآن. افتح قفل الهاتف ثم حاول مرة أخرى.')).toBeTruthy();
    expect(screen.getByText('تعذر تأكيد الرسالة. حاول مرة أخرى.')).toBeTruthy();
  });
});

describe('HomeScreen in English (LTR)', () => {
  it('shows the empty state in English, left aligned', async () => {
    await renderHome('en');
    expect(screen.getByText("Today's incoming transfers")).toBeTruthy();
    expect(screen.getByTestId('today-total-amount')).toHaveTextContent('EGP 0');
    expect(screen.getByText('Track incoming transfers to your selected accounts using bank messages.')).toBeTruthy();
    expect(screen.getByText('Enable automatic recording')).toBeTruthy();
    expect(screen.getByText('Skip for now')).toBeTruthy();
    expect(alignOf('today-total-amount')).toBe('start');
    expect(screen.queryByText(/[؀-ۿ]/)).toBeNull(); // no Arabic interface text
  });

  it('keeps an Arabic payer name exactly as received inside the English line', async () => {
    await renderHome('en', { summary: ownerSetSummary, state: 'active', status: { ...status, permission: 'granted' } });
    expect(screen.getByTestId('today-total-amount')).toHaveTextContent('EGP 300');
    const fromLine = screen.getByText(/^From /);
    expect(fromLine.props.children).toBe('From ⁨أحمد محمد علي حسن⁩');
    expect(stripIsolates(screen.getByTestId('transfer-row').props.accessibilityLabel as string)).toContain('8 Dec 20:34');
    expect(screen.getByText('Bank SMS')).toBeTruthy();
  });

  it('shows review reasons in English', async () => {
    await renderHome('en', { summary: reviewSummary, state: 'awaiting_first_message', status: { ...status, permission: 'granted' } });
    expect(screen.getByText('Waiting for review (2)')).toBeTruthy();
    expect(screen.getByText('Not counted in the total: EGP 300')).toBeTruthy();
    expect(screen.getByText('I checked it in my bank app')).toBeTruthy();
    expect(screen.getByText('Amount not confirmed')).toBeTruthy();
  });
});
