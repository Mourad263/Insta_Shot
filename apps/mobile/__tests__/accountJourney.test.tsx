import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PermissionsAndroid } from 'react-native';

import type { AccountInfo, DiscoveredAccount } from '@instashot/ledger';

import { setLanguage } from '../src/i18n';
import { readSmsOnboardingSkipped } from '../src/settings/smsOnboarding';
import { fakeFs } from '../test/fakeFileSystem';
import { confirmedAccount, grantedStatus, makeNativeMocks } from '../test/nativeMocks';

let mocks = makeNativeMocks();
jest.mock('@instashot/ledger', () => ({ Ledger: new Proxy({}, { get: (_t, k) => (mocks.Ledger as Record<string | symbol, unknown>)[k] }) }));
jest.mock('@instashot/sms-capture', () => ({ SmsCapture: new Proxy({}, { get: (_t, k) => (mocks.SmsCapture as Record<string | symbol, unknown>)[k] }) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const App = require('../App').default as typeof import('../App').default;

const empty = { todayTotalPiasters: 0, todayCount: 0, latest: [], review: { count: 0, knownAmountPiasters: 0, items: [] } };
const deniedStatus = { ...grantedStatus, permission: 'denied' as const };
const found = (value: string, bankId = 'banque_misr'): DiscoveredAccount => ({ bankId, identifier: { kind: 'account_suffix', value }, pendingCount: 2, knownAmountPiasters: 60000, latestAt: 0 });

async function renderApp() {
  await render(<App />);
  await act(async () => {});
}

beforeEach(async () => {
  fakeFs.reset();
  await act(async () => setLanguage('ar'));
});

describe('optional SMS onboarding', () => {
  it('offers enable and skip; skipping is remembered across restarts and nothing is requested', async () => {
    mocks = makeNativeMocks({ accounts: [], status: deniedStatus, summary: empty });
    const request = jest.spyOn(PermissionsAndroid, 'request');
    await renderApp();
    expect(screen.getByTestId('capture-not_configured')).toBeTruthy();
    expect(screen.getByText('سجّل تحويلاتك تلقائيًا')).toBeTruthy();
    expect(screen.getByText('تُعالج رسائلك على هاتفك ولا تُرفع إلى خوادمنا.')).toBeTruthy();

    await fireEvent.press(screen.getByText('تخطي الآن'));
    expect(screen.getByTestId('capture-skipped')).toBeTruthy();
    expect(readSmsOnboardingSkipped()).toBe(true);
    expect(request).not.toHaveBeenCalled();
    // The rest of Home stays usable.
    expect(screen.getByTestId('today-total')).toBeTruthy();
    request.mockRestore();
  });

  it('shows denied and permanently denied states with the right actions', async () => {
    mocks = makeNativeMocks({ accounts: [], status: deniedStatus, summary: empty });
    const request = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValueOnce(PermissionsAndroid.RESULTS.DENIED);
    await renderApp();
    await fireEvent.press(screen.getByText('تفعيل التسجيل التلقائي'));
    await fireEvent.press(screen.getByText('موافق، متابعة'));
    expect(screen.getByTestId('capture-permission_denied')).toBeTruthy();
    expect(screen.getByText('حاول مرة أخرى')).toBeTruthy();

    request.mockResolvedValueOnce(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN);
    await fireEvent.press(screen.getByText('حاول مرة أخرى'));
    await fireEvent.press(screen.getByText('موافق، متابعة'));
    expect(screen.getByTestId('capture-permission_blocked')).toBeTruthy();
    expect(screen.getByText('فتح الإعدادات')).toBeTruthy();
    request.mockRestore();
  });

  it('waits for the first transfer with a manual fallback when permission is granted', async () => {
    mocks = makeNativeMocks({ accounts: [], status: grantedStatus, summary: empty });
    await renderApp();
    expect(screen.getByTestId('capture-waiting_first_transfer')).toBeTruthy();
    expect(screen.getByText('إضافة حساب يدويًا')).toBeTruthy();
  });
});

describe('automatic discovery and selection', () => {
  it('lists discovered accounts unselected and approves only the chosen ones', async () => {
    mocks = makeNativeMocks({ accounts: [], status: grantedStatus, summary: empty, discovered: [found('1234'), found('5678')] });
    await renderApp();
    expect(screen.getByTestId('capture-discovered')).toBeTruthy();
    const confirm = screen.getByText('متابعة الحسابات المختارة');
    // Nothing is selected by default: confirming does nothing.
    await fireEvent.press(confirm);
    expect(mocks.Ledger.approveDiscoveredAccount).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('discovered-banque_misr:account_suffix:1234'));
    await fireEvent.press(screen.getByText('متابعة الحسابات المختارة'));
    expect(mocks.Ledger.approveDiscoveredAccount).toHaveBeenCalledTimes(1);
    expect(mocks.Ledger.approveDiscoveredAccount).toHaveBeenCalledWith(found('1234'));
  });

  it('can select several accounts of the same bank, or ignore one', async () => {
    mocks = makeNativeMocks({ accounts: [], status: grantedStatus, summary: empty, discovered: [found('1234'), found('5678')] });
    await renderApp();
    await fireEvent.press(screen.getByTestId('discovered-banque_misr:account_suffix:1234'));
    await fireEvent.press(screen.getByTestId('discovered-banque_misr:account_suffix:5678'));
    await fireEvent.press(screen.getByText('متابعة الحسابات المختارة'));
    expect(mocks.Ledger.approveDiscoveredAccount.mock.calls).toEqual([[found('1234')], [found('5678')]]);

    await fireEvent.press(screen.getAllByText('تجاهل الحساب')[1]!);
    expect(mocks.Ledger.ignoreDiscoveredAccount).toHaveBeenCalledWith(found('5678'));
  });

  it('shows the suffix exactly as received', async () => {
    mocks = makeNativeMocks({ accounts: [], status: grantedStatus, summary: empty, discovered: [found('0042')] });
    await renderApp();
    expect(screen.getByText('الحساب •••• ⁦0042⁩')).toBeTruthy();
  });
});

describe('account management', () => {
  const paused: AccountInfo = { ...confirmedAccount, id: 'p1', identifiers: [{ kind: 'account_suffix', value: '5678' }], paused: true };
  const ignored: AccountInfo = { ...confirmedAccount, id: 'i1', identifiers: [{ kind: 'account_suffix', value: '9999' }], tracked: false };

  async function openAccounts(accounts: AccountInfo[]) {
    mocks = makeNativeMocks({ accounts, status: grantedStatus, summary: empty });
    await renderApp();
    await fireEvent.press(screen.getByText('إدارة الحسابات'));
    expect(screen.getByTestId('accounts-screen')).toBeTruthy();
  }

  it('renames, pauses, resumes and re-tracks accounts', async () => {
    await openAccounts([confirmedAccount, paused, ignored]);
    expect(screen.getByText('متابَع')).toBeTruthy();
    expect(screen.getByText('متوقف مؤقتًا')).toBeTruthy();
    expect(screen.getByText('متجاهَل')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('nickname-a1'), '  حساب المحل ');
    await fireEvent.press(screen.getAllByText('حفظ الاسم')[0]!);
    expect(mocks.Ledger.setAccountNickname).toHaveBeenCalledWith('a1', 'حساب المحل');

    await fireEvent.press(screen.getByText('إيقاف مؤقت'));
    expect(mocks.Ledger.setAccountPaused).toHaveBeenCalledWith('a1', true);
    await fireEvent.press(screen.getByText('استئناف المتابعة'));
    expect(mocks.Ledger.setAccountPaused).toHaveBeenCalledWith('p1', false);
    await fireEvent.press(screen.getByText('متابعة الحساب'));
    expect(mocks.Ledger.setAccountTracked).toHaveBeenCalledWith('i1', true);
  });

  it('explains an identifier conflict when resuming, in both languages', async () => {
    await openAccounts([paused]);
    mocks.Ledger.setAccountPaused.mockRejectedValueOnce(new Error('duplicate_identifier'));
    await fireEvent.press(screen.getByText('استئناف المتابعة'));
    expect(screen.getByText('هذه الأرقام مسجلة لحساب آخر في نفس البنك. احذفها من الحساب الآخر أو أوقف متابعته أولًا.')).toBeTruthy();
    await act(async () => setLanguage('en'));
    expect(screen.getByText('These digits belong to another account at the same bank. Remove them from that account or pause it first.')).toBeTruthy();
  });

  it('clears a nickname when saved empty', async () => {
    await openAccounts([{ ...confirmedAccount, nickname: 'حساب الفرع الأول' }]);
    expect(screen.getByText('حساب الفرع الأول')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('nickname-a1'), '   ');
    await fireEvent.press(screen.getByText('حفظ الاسم'));
    expect(mocks.Ledger.setAccountNickname).toHaveBeenCalledWith('a1', null);
  });

  it('adds an account manually and navigates back with the header and Android back', async () => {
    await openAccounts([confirmedAccount]);
    await fireEvent.press(screen.getByText('إضافة حساب'));
    expect(screen.getByText('إزاي تحب تضيف حسابك؟')).toBeTruthy();
    await fireEvent.press(screen.getByText('إضافة يدويًا'));
    await fireEvent.changeText(screen.getByTestId('account-digits'), '١٢٣٤');
    await fireEvent.press(screen.getByText('حفظ الحساب'));
    // Empty name → sensible default; digits normalized by the bank rule.
    expect(mocks.Ledger.createAccount).toHaveBeenCalledWith({
      bankId: 'banque_misr',
      identifiers: [{ kind: 'account_suffix', value: '1234' }],
      nickname: 'بنك مصر 1234',
      color: 'green',
      icon: 'store',
    });
    expect(screen.getByTestId('accounts-screen')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('header-back'));
    expect(screen.getByTestId('home')).toBeTruthy();
  });

  it('shows the accounts screen in English after switching language, keeping the screen', async () => {
    await openAccounts([confirmedAccount]);
    await fireEvent.press(screen.getByTestId('language-switch'));
    expect(screen.getByText('Your accounts')).toBeTruthy();
    expect(screen.getByText('Banque Misr')).toBeTruthy();
    expect(screen.getByTestId('accounts-screen')).toBeTruthy();
  });
});

describe('bank account setup (spec 004)', () => {
  async function openSetup() {
    mocks = makeNativeMocks({ accounts: [], status: grantedStatus, summary: empty });
    await renderApp();
    await fireEvent.press(screen.getByText('إضافة حساب يدويًا'));
    await fireEvent.press(screen.getByText('إضافة يدويًا'));
    expect(screen.getByTestId('account-setup')).toBeTruthy();
  }

  async function openAccountsWith(accounts: AccountInfo[]) {
    mocks = makeNativeMocks({ accounts, status: grantedStatus, summary: empty });
    await renderApp();
    await fireEvent.press(screen.getByText('إدارة الحسابات'));
  }

  it('saves name, digits, color and icon without SMS permission, screenshot or transfer', async () => {
    await openSetup();
    expect(screen.queryByTestId('cards-section')).toBeNull(); // the Banque Misr template carries no card digits
    await fireEvent.changeText(screen.getByTestId('account-name'), 'حساب الفرع الأول');
    await fireEvent.changeText(screen.getByTestId('account-digits'), '0042');
    await fireEvent.press(screen.getByTestId('color-blue'));
    await fireEvent.press(screen.getByTestId('icon-branch'));
    await fireEvent.press(screen.getByText('حفظ الحساب'));
    expect(mocks.Ledger.createAccount).toHaveBeenCalledWith({
      bankId: 'banque_misr',
      identifiers: [{ kind: 'account_suffix', value: '0042' }],
      nickname: 'حساب الفرع الأول',
      color: 'blue',
      icon: 'branch',
    });
  });

  it('shows the synthetic example with only the identifier highlighted', async () => {
    await openSetup();
    expect(screen.queryByTestId('help-example')).toBeNull();
    await fireEvent.press(screen.getByText('أين أجد هذه الأرقام؟'));
    expect(screen.getByTestId('help-example')).toHaveTextContent(/تم إضافة تحويل لحظي لحسابكم رقم xxx.*1234.*بمبلغ 300 جم/);
    expect(screen.getByText('⁦1234⁩')).toBeTruthy();
  });

  it('explains missing and invalid digits and duplicate identifiers', async () => {
    await openSetup();
    await fireEvent.press(screen.getByText('حفظ الحساب'));
    expect(screen.getByText('أدخل أرقام الحساب الظاهرة في رسالة التحويل.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('account-digits'), '123');
    await fireEvent.press(screen.getByText('حفظ الحساب'));
    expect(screen.getByText('الأرقام غير صحيحة لهذا البنك. اكتب ٤ أرقام كما تظهر في الرسالة.')).toBeTruthy();
    expect(mocks.Ledger.createAccount).not.toHaveBeenCalled();
    mocks.Ledger.createAccount.mockRejectedValueOnce(new Error('duplicate_identifier'));
    await fireEvent.changeText(screen.getByTestId('account-digits'), '1234');
    await fireEvent.press(screen.getByText('حفظ الحساب'));
    expect(screen.getByText('هذه الأرقام مسجلة بالفعل لحساب آخر في نفس البنك.')).toBeTruthy();
  });

  it('manages identifiers and appearance', async () => {
    const twoIds: AccountInfo = {
      ...confirmedAccount,
      identifiers: [{ kind: 'account_suffix', value: '0042' }, { kind: 'account_suffix', value: '1234' }],
      color: 'red',
      icon: 'online',
    };
    await openAccountsWith([twoIds]);
    expect(screen.getByText('الحساب •••• ⁦0042⁩')).toBeTruthy();
    await fireEvent.press(screen.getAllByText('حذف')[0]!);
    expect(mocks.Ledger.removeIdentifier).toHaveBeenCalledWith('a1', { kind: 'account_suffix', value: '0042' });
    await fireEvent.press(screen.getByTestId('color-purple'));
    await fireEvent.press(screen.getByText('حفظ اللون والأيقونة'));
    expect(mocks.Ledger.setAccountAppearance).toHaveBeenCalledWith('a1', 'purple', 'online');
  });

  it('does not allow removing the only identifier', async () => {
    await openAccountsWith([confirmedAccount]);
    expect(screen.getByText('يلزم رقم واحد على الأقل لمطابقة التحويلات.')).toBeTruthy();
    await fireEvent.press(screen.getByText('حذف'));
    expect(mocks.Ledger.removeIdentifier).not.toHaveBeenCalled();
  });

  it('renders the setup form in English with the same values after switching', async () => {
    await openSetup();
    await fireEvent.changeText(screen.getByTestId('account-digits'), '١٢٣٤');
    await fireEvent.press(screen.getByTestId('language-switch'));
    expect(screen.getByText('Digits shown in the transfer message')).toBeTruthy();
    expect(screen.getByText('Banque Misr')).toBeTruthy();
    expect(screen.getByTestId('account-digits').props.value).toBe('١٢٣٤');
  });
});
