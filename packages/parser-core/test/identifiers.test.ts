// Identifier model: bank-declared kinds, lengths, masks and separators; typed matching.
// The generic cases use a SYNTHETIC rule pack that never ships; Banque Misr keeps its own rule.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { normalizeIdentifier, parse, supportedIdentifierKinds } from '../src/index.ts';
import type { ParseContext, RulePack } from '../src/types.ts';

const bm: RulePack = JSON.parse(readFileSync(new URL('../../bank-rules/rulepacks/banque-misr.json', import.meta.url), 'utf8'));

const synthetic: RulePack = {
  ...bm,
  bankId: 'synthetic_bank',
  senderIds: ['SynthBank'],
  maskChars: 'xX*',
  identifiers: {
    account_suffix: { lengths: [4, 6], separators: ['-'] },
    card_suffix: { lengths: [3, 4], separators: [] },
  },
  creditTemplates: [
    { id: 'synth.card.credit', language: 'ar', pattern: '^تم إضافة مبلغ (?<amount>[0-9][0-9.,]*) (?<currency>جم) لبطاقتكم (?<card>[*xX]{2,}[0-9]+) رقم مرجعي (?<reference>[0-9]+)$' },
    { id: 'synth.account.credit', language: 'ar', pattern: '^تم إضافة مبلغ (?<amount>[0-9][0-9.,]*) (?<currency>جم) لحسابكم (?<account>[0-9-]+) رقم مرجعي (?<reference>[0-9]+)$' },
  ],
};

const bmBody = (account: string) =>
  `تم إضافة تحويل لحظي لحسابكم رقم ${account} بمبلغ 300 جم من أحمد محمد علي حسن رقم مرجعي 90000000001 يوم 08-12-2026 الساعه 20:34 للمزيد اتصل علي 19888`;

const ctx = (accounts: ParseContext['accounts'], enabled = ['banque_misr', 'synthetic_bank']): ParseContext => ({
  enabledBankIds: enabled,
  accounts,
  fingerprints: accounts.map((a) => ({ bankId: a.bankId, accountId: a.id, senderId: a.bankId === 'banque_misr' ? 'BanqueMisr' : 'SynthBank', templateId: '' })),
});

const run = (sender: string, body: string, context: ParseContext) =>
  parse({ message: { sender, body, receivedAt: 0 }, rulePacks: [bm, synthetic], context });

test('Banque Misr declares only a 4-digit account suffix', () => {
  assert.deepEqual(supportedIdentifierKinds(bm), ['account_suffix']);
  assert.equal(normalizeIdentifier(bm, 'account_suffix', 'xxx1234'), '1234');
  assert.equal(normalizeIdentifier(bm, 'card_suffix', '1234'), null);
  assert.equal(normalizeIdentifier(bm, 'account_suffix', '123'), null);
  assert.equal(normalizeIdentifier(bm, 'account_suffix', '12345'), null);
  assert.equal(normalizeIdentifier(bm, 'account_suffix', '28-38'), null); // no separators for this bank
});

test('keeps leading zeros and accepts Arabic-Indic and Persian digits', () => {
  assert.equal(normalizeIdentifier(bm, 'account_suffix', '0042'), '0042');
  assert.equal(normalizeIdentifier(bm, 'account_suffix', '٠٠٤٢'), '0042');
  assert.equal(normalizeIdentifier(bm, 'account_suffix', '۱۲۳۴'), '1234');
  assert.equal(normalizeIdentifier(bm, 'account_suffix', 'xx١٢٣٤'), '1234');
});

test('synthetic bank: separators only where declared, lengths per kind', () => {
  assert.equal(normalizeIdentifier(synthetic, 'account_suffix', '6001-01'), '600101');
  assert.equal(normalizeIdentifier(synthetic, 'card_suffix', '**1332'), '1332');
  assert.equal(normalizeIdentifier(synthetic, 'card_suffix', '***123'), '123');
  assert.equal(normalizeIdentifier(synthetic, 'card_suffix', '13-32'), null);
  assert.equal(normalizeIdentifier(synthetic, 'card_suffix', '12'), null);
  assert.equal(normalizeIdentifier(synthetic, 'account_suffix', '12 34'), null);
});

test('existing Banque Misr account match still auto-records', () => {
  const r = run('BanqueMisr', bmBody('xxx1234'), ctx([{ id: 'a', bankId: 'banque_misr', tracked: true, identifiers: [{ kind: 'account_suffix', value: '1234' }] }]));
  assert.equal(r.fields.destinationId, '1234');
  assert.equal(r.fields.destinationKind, 'account_suffix');
  // Fingerprint template id is empty in this context, so it stays held for first-message review.
  assert.deepEqual(r.signals, ['fingerprint_unconfirmed']);
  assert.equal(r.decision.accountId, 'a');
});

test('card digits never match account digits, even when equal', () => {
  const body = 'تم إضافة مبلغ 150 جم لبطاقتكم **1332 رقم مرجعي 90000000002';
  const accountOnly = [{ id: 'acc', bankId: 'synthetic_bank', tracked: true, identifiers: [{ kind: 'account_suffix' as const, value: '1332' }] }];
  const r1 = run('SynthBank', body, ctx(accountOnly));
  assert.equal(r1.decision.status, 'unassigned');
  assert.equal(r1.decision.accountId, null);

  const withCard = [{ id: 'acc', bankId: 'synthetic_bank', tracked: true, identifiers: [{ kind: 'account_suffix' as const, value: '9999' }, { kind: 'card_suffix' as const, value: '1332' }] }];
  const r2 = run('SynthBank', body, ctx(withCard));
  assert.equal(r2.fields.destinationKind, 'card_suffix');
  assert.equal(r2.decision.accountId, 'acc');
});

test('several cards on one account each match it', () => {
  const account = [{ id: 'acc', bankId: 'synthetic_bank', tracked: true, identifiers: [{ kind: 'card_suffix' as const, value: '1332' }, { kind: 'card_suffix' as const, value: '123' }] }];
  assert.equal(run('SynthBank', 'تم إضافة مبلغ 150 جم لبطاقتكم **1332 رقم مرجعي 90000000003', ctx(account)).decision.accountId, 'acc');
  assert.equal(run('SynthBank', 'تم إضافة مبلغ 150 جم لبطاقتكم ***123 رقم مرجعي 90000000004', ctx(account)).decision.accountId, 'acc');
});

test('same digits at another bank do not match; two matching accounts → never guessed', () => {
  const other = [{ id: 'o', bankId: 'synthetic_bank', tracked: true, identifiers: [{ kind: 'account_suffix' as const, value: '1234' }] }];
  assert.equal(run('BanqueMisr', bmBody('xxx1234'), ctx(other)).decision.status, 'unassigned');
  const twins = [
    { id: 'a1', bankId: 'banque_misr', tracked: true, identifiers: [{ kind: 'account_suffix' as const, value: '1234' }] },
    { id: 'a2', bankId: 'banque_misr', tracked: true, identifiers: [{ kind: 'account_suffix' as const, value: '1234' }] },
  ];
  const r = run('BanqueMisr', bmBody('xxx1234'), ctx(twins));
  assert.equal(r.decision.status, 'unassigned');
  assert.equal(r.decision.accountId, null);
});

test('unsupported identifier length or missing destination goes to review, never to the only account', () => {
  const only = [{ id: 'a', bankId: 'synthetic_bank', tracked: true, identifiers: [{ kind: 'card_suffix' as const, value: '1332' }] }];
  const r = run('SynthBank', 'تم إضافة مبلغ 150 جم لبطاقتكم **12345 رقم مرجعي 90000000005', ctx(only));
  assert.equal(r.messageType, 'incoming_transfer');
  assert.equal(r.fields.destinationId, null);
  assert.equal(r.missing.destinationId, 'unsupported_identifier');
  assert.equal(r.decision.status, 'review');
  assert.equal(r.decision.accountId, null);
  assert.ok(r.signals.includes('missing_destination'));
});

test('rule packs must declare valid identifier rules', async () => {
  const { validateRulePack } = await import('../src/rulepack.ts');
  assert.deepEqual(validateRulePack(synthetic), []);
  assert.ok(validateRulePack({ ...bm, identifiers: {} }).includes('identifiers'));
  assert.ok(validateRulePack({ ...bm, identifiers: { iban: { lengths: [4], separators: [] } } }).includes('identifiers'));
  assert.ok(validateRulePack({ ...bm, identifiers: { account_suffix: { lengths: [4], separators: ['1'] } } }).includes('identifiers'));
});
