// Types shared by the parser, its hosts and the rule packs. See
// specs/001-android-sms-ledger/contracts/parser-io.md.

export type MessageType =
  | 'incoming_transfer'
  | 'outgoing_transfer'
  | 'card_purchase'
  | 'other'
  | 'unknown_incoming'
  | 'not_bank';

export type IgnoredKind = 'outgoing_transfer' | 'card_purchase' | 'other' | 'excluded_account';

export type Signal =
  | 'unexpected_structure'
  | 'multiple_messages'
  | 'invalid_reference'
  | 'unregistered_destination'
  | 'missing_destination'
  | 'fingerprint_unconfirmed'
  | 'bank_not_enabled';

export interface CreditTemplate {
  id: string;
  language: 'ar' | 'en';
  /** Regex source over the normalized body; must be anchored and use named groups. */
  pattern: string;
}

/** A destination identifier type a bank's incoming templates can carry. */
export type IdentifierKind = 'account_suffix' | 'card_suffix';

/** How one identifier kind looks in a bank's messages. Declared per bank; never assumed globally. */
export interface IdentifierRule {
  lengths: number[];
  /** Characters a bank may put between digits (e.g. "-"); removed during normalization. */
  separators: string[];
}

export interface ExclusionTemplate {
  id: string;
  kind: 'outgoing_transfer' | 'card_purchase';
  /** Regex source matched at the start of the normalized body. */
  prefix: string;
}

export interface RulePack {
  schemaVersion: 1;
  bankId: string;
  version: string;
  synthetic: boolean;
  productionEnabled: boolean;
  senderIds: string[];
  /** Regex sources; any hit marks a message as incoming-looking. */
  creditMarkers: string[];
  /** Regex sources for phrases that start a bank message; more than one hit = joined messages. */
  messageStarts: string[];
  referencePattern: string;
  /** Mask characters that may precede the visible digits (e.g. "xX*"). */
  maskChars: string;
  /**
   * Identifier kinds this bank's approved incoming templates carry. A template's named group
   * `account` maps to account_suffix and `card` to card_suffix.
   */
  identifiers: Partial<Record<IdentifierKind, IdentifierRule>>;
  creditTemplates: CreditTemplate[];
  exclusionTemplates: ExclusionTemplate[];
}

export interface IncomingMessage {
  sender: string;
  body: string;
  receivedAt: number;
}

export interface AccountContext {
  id: string;
  bankId: string;
  tracked: boolean;
  identifiers: { kind: IdentifierKind; value: string }[];
}

export interface FingerprintContext {
  bankId: string;
  accountId: string;
  senderId: string;
  templateId: string;
}

export interface ParseContext {
  enabledBankIds: string[];
  accounts: AccountContext[];
  fingerprints: FingerprintContext[];
}

export interface ParseRequest {
  message: IncomingMessage;
  rulePacks: RulePack[];
  context: ParseContext;
}

export interface ParsedFields {
  amountPiasters: number | null;
  currency: 'EGP' | null;
  /** Normalized destination digits as a string (leading zeros kept), and their kind. */
  destinationId: string | null;
  destinationKind: IdentifierKind | null;
  reference: string | null;
  counterpartyName: string | null;
  textDate: string | null;
  textTime: string | null;
}

export interface Classification {
  bankId: string | null;
  rulePackVersion: string | null;
  messageType: MessageType;
  templateId: string | null;
  fields: ParsedFields;
  missing: Partial<Record<keyof ParsedFields, string>>;
  signals: Signal[];
}

export type Decision =
  | { action: 'drop'; status: null; accountId: null; ignoredKind: null }
  | { action: 'ignore'; status: null; accountId: null; ignoredKind: IgnoredKind }
  | {
      action: 'record';
      status: 'confirmed' | 'review' | 'unassigned';
      accountId: string | null;
      ignoredKind: null;
    };

export interface ParseResult extends Classification {
  ok: true;
  parserVersion: string;
  decision: Decision;
}

export interface ParseFailure {
  ok: false;
  error: 'invalid_input' | 'internal';
}
