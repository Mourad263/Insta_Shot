import { requireNativeModule } from 'expo';

export type Trust = 'bank_sms' | 'user_verified';

/** A destination identifier as configured or seen in a bank message: digits only, as a string. */
export type IdentifierKind = 'account_suffix' | 'card_suffix';
export interface Identifier {
  kind: IdentifierKind;
  value: string;
}

export interface LedgerTxn {
  id: string;
  amountPiasters: number | null;
  occurredAt: number;
  counterpartyName: string | null;
  destinationId: string | null;
  destinationKind: IdentifierKind | null;
  trust: Trust;
  status: 'confirmed' | 'review' | 'unassigned';
  signals: string[];
}

export interface ReviewItem extends LedgerTxn {
  confirmable: boolean;
}

export interface HomeSummary {
  todayTotalPiasters: number;
  todayCount: number;
  latest: LedgerTxn[];
  review: { count: number; knownAmountPiasters: number; items: ReviewItem[] };
}

export interface AccountInfo {
  id: string;
  bankId: string;
  identifiers: Identifier[];
  /** false = the merchant chose to ignore this account. */
  tracked: boolean;
  fingerprintConfirmed: boolean;
  nickname: string | null;
  paused: boolean;
  /** Display preferences only; never used for matching or totals. */
  color: string | null;
  icon: string | null;
}

/** An unknown destination seen in incoming transfers, waiting for the merchant's choice. */
export interface DiscoveredAccount {
  bankId: string;
  identifier: Identifier;
  pendingCount: number;
  knownAmountPiasters: number;
  latestAt: number;
}

interface NativeLedger {
  getHomeSummary(): Promise<HomeSummary>;
  listAccounts(): Promise<AccountInfo[]>;
  createAccount(bankId: string, identifiers: Identifier[], nickname: string | null, color: string | null, icon: string | null): Promise<string>;
  addIdentifier(accountId: string, kind: IdentifierKind, value: string): Promise<void>;
  removeIdentifier(accountId: string, kind: IdentifierKind, value: string): Promise<void>;
  setAccountAppearance(accountId: string, color: string | null, icon: string | null): Promise<void>;
  confirmFirstMessage(txnId: string): Promise<boolean>;
  getDiscoveredAccounts(): Promise<DiscoveredAccount[]>;
  approveDiscoveredAccount(bankId: string, kind: IdentifierKind, value: string): Promise<string>;
  ignoreDiscoveredAccount(bankId: string, kind: IdentifierKind, value: string): Promise<void>;
  setAccountNickname(accountId: string, nickname: string | null): Promise<void>;
  setAccountPaused(accountId: string, paused: boolean): Promise<void>;
  setAccountTracked(accountId: string, tracked: boolean): Promise<void>;
  addListener(eventName: 'onLedgerChanged', listener: () => void): { remove(): void };
}

const native = requireNativeModule<NativeLedger>('InstaShotLedger');

export const Ledger = {
  getHomeSummary: () => native.getHomeSummary(),
  listAccounts: () => native.listAccounts(),
  createAccount: (input: { bankId: string; identifiers: Identifier[]; nickname: string | null; color: string | null; icon: string | null }) =>
    native.createAccount(input.bankId, input.identifiers, input.nickname, input.color, input.icon),
  addIdentifier: (accountId: string, id: Identifier) => native.addIdentifier(accountId, id.kind, id.value),
  removeIdentifier: (accountId: string, id: Identifier) => native.removeIdentifier(accountId, id.kind, id.value),
  setAccountAppearance: (accountId: string, color: string | null, icon: string | null) => native.setAccountAppearance(accountId, color, icon),
  confirmFirstMessage: (txnId: string) => native.confirmFirstMessage(txnId),
  getDiscoveredAccounts: () => native.getDiscoveredAccounts(),
  approveDiscoveredAccount: (a: DiscoveredAccount) => native.approveDiscoveredAccount(a.bankId, a.identifier.kind, a.identifier.value),
  ignoreDiscoveredAccount: (a: DiscoveredAccount) => native.ignoreDiscoveredAccount(a.bankId, a.identifier.kind, a.identifier.value),
  setAccountNickname: (accountId: string, nickname: string | null) => native.setAccountNickname(accountId, nickname),
  setAccountPaused: (accountId: string, paused: boolean) => native.setAccountPaused(accountId, paused),
  setAccountTracked: (accountId: string, tracked: boolean) => native.setAccountTracked(accountId, tracked),
  onChanged: (listener: () => void) => native.addListener('onLedgerChanged', listener),
};
