// Shared mocks for the local native modules, used by App-level tests. Every write-capable function
// is a jest.fn so tests can prove that switching language never calls it.
import type { AccountInfo, DiscoveredAccount, HomeSummary, Identifier } from '@instashot/ledger';
import type { CaptureStatus } from '@instashot/sms-capture';
import { jest } from '@jest/globals';

export const ownerSetSummary: HomeSummary = {
  todayTotalPiasters: 30000,
  todayCount: 1,
  latest: [
    {
      id: 't1',
      amountPiasters: 30000,
      occurredAt: Date.UTC(2026, 11, 8, 18, 34),
      counterpartyName: 'أحمد محمد علي حسن',
      destinationId: '1234',
      destinationKind: 'account_suffix',
      trust: 'bank_sms',
      status: 'confirmed',
      signals: [],
    },
  ],
  review: { count: 0, knownAmountPiasters: 0, items: [] },
};

export const grantedStatus: CaptureStatus = {
  permission: 'granted',
  keysReady: true,
  securityLevel: 'hardware',
  pendingInbox: 0,
  bankEnabled: true,
  demoBuild: false,
};

export const confirmedAccount: AccountInfo = {
  id: 'a1',
  bankId: 'banque_misr',
  identifiers: [{ kind: 'account_suffix', value: '1234' }],
  tracked: true,
  fingerprintConfirmed: true,
  nickname: null,
  paused: false,
  color: null,
  icon: null,
};

export function makeNativeMocks(
  options: { accounts?: AccountInfo[]; summary?: HomeSummary; status?: CaptureStatus; discovered?: DiscoveredAccount[] } = {},
) {
  return {
    Ledger: {
      getHomeSummary: jest.fn(async () => options.summary ?? ownerSetSummary),
      listAccounts: jest.fn(async () => options.accounts ?? [confirmedAccount]),
      createAccount: jest.fn(async (_input: { bankId: string; identifiers: Identifier[]; nickname: string | null; color: string | null; icon: string | null }) => 'a-new'),
      addIdentifier: jest.fn(async (_accountId: string, _identifier: Identifier) => undefined),
      removeIdentifier: jest.fn(async (_accountId: string, _identifier: Identifier) => undefined),
      setAccountAppearance: jest.fn(async (_accountId: string, _color: string | null, _icon: string | null) => undefined),
      confirmFirstMessage: jest.fn(async () => true),
      getDiscoveredAccounts: jest.fn(async () => options.discovered ?? []),
      approveDiscoveredAccount: jest.fn(async (_account: DiscoveredAccount) => 'a-new'),
      ignoreDiscoveredAccount: jest.fn(async (_account: DiscoveredAccount) => undefined),
      setAccountNickname: jest.fn(async (_id: string, _nickname: string | null) => undefined),
      setAccountPaused: jest.fn(async (_id: string, _paused: boolean) => undefined),
      setAccountTracked: jest.fn(async (_id: string, _tracked: boolean) => undefined),
      onChanged: jest.fn(() => ({ remove: jest.fn() })),
    },
    SmsCapture: {
      getStatus: jest.fn(async () => options.status ?? grantedStatus),
      requestSweep: jest.fn(async () => true),
    },
  };
}
