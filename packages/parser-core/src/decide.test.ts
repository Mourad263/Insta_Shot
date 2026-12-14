import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from './index.ts';
import type { ParseContext, RulePack } from './types.ts';

const pack: RulePack = JSON.parse(
  readFileSync(new URL('../../bank-rules/rulepacks/banque-misr.json', import.meta.url), 'utf8'),
);
const body =
  'تم إضافة تحويل لحظي لحسابكم رقم xxx1234 بمبلغ 300 جم من أحمد محمد علي حسن رقم مرجعي 90000000001 يوم 08-12-2026 الساعه 20:34 للمزيد اتصل علي 19888';
const account = {
  id: 'a1',
  bankId: 'banque_misr',
  tracked: true,
  identifiers: [{ kind: 'account_suffix' as const, value: '1234' }],
};
const fingerprint = {
  bankId: 'banque_misr',
  accountId: 'a1',
  senderId: 'BanqueMisr',
  templateId: 'bm.instapay.credit.ar.v1',
};
const full: ParseContext = { enabledBankIds: ['banque_misr'], accounts: [account], fingerprints: [fingerprint] };

function run(context: ParseContext, sender = 'BanqueMisr', text = body) {
  return parse({ message: { sender, body: text, receivedAt: 0 }, rulePacks: [pack], context });
}

test('all gate conditions met → confirmed with no signals', () => {
  const r = run(full);
  assert.equal(r.decision.action, 'record');
  assert.equal(r.decision.status, 'confirmed');
  assert.equal(r.decision.accountId, 'a1');
  assert.deepEqual(r.signals, []);
});

test('sender match is case-insensitive', () => {
  assert.equal(run(full, 'BANQUEMISR').decision.status, 'confirmed');
});

test('bank not enabled → review with bank_not_enabled', () => {
  const r = run({ ...full, enabledBankIds: [] });
  assert.equal(r.decision.status, 'review');
  assert.deepEqual(r.signals, ['bank_not_enabled']);
});

test('no account registered → unassigned', () => {
  const r = run({ ...full, accounts: [], fingerprints: [] });
  assert.equal(r.decision.status, 'unassigned');
  assert.deepEqual(r.signals, ['unregistered_destination']);
});

test('two accounts with the same last 4 → unassigned, never guessed', () => {
  const r = run({ ...full, accounts: [account, { ...account, id: 'a2' }] });
  assert.equal(r.decision.status, 'unassigned');
  assert.equal(r.decision.accountId, null);
});

test('same suffix at another bank never matches: unassigned, so it can be discovered', () => {
  const otherBank = { ...account, id: 'b1', bankId: 'other_bank' };
  const r = run({ ...full, accounts: [otherBank], fingerprints: [] });
  assert.equal(r.decision.status, 'unassigned');
  assert.equal(r.decision.accountId, null);
});

test('paused or ignored account (tracked=false in context) → ignored, never unassigned or rediscovered', () => {
  const r = run({ ...full, accounts: [{ ...account, tracked: false }] });
  assert.equal(r.decision.action, 'ignore');
});

test('excluded account → ignored, nothing recorded', () => {
  const r = run({ ...full, accounts: [{ ...account, tracked: false }] });
  assert.equal(r.decision.action, 'ignore');
  assert.equal(r.decision.ignoredKind, 'excluded_account');
});

test('fingerprint missing, or confirmed for another sender → review fingerprint_unconfirmed', () => {
  assert.deepEqual(run({ ...full, fingerprints: [] }).signals, ['fingerprint_unconfirmed']);
  const r = run({ ...full, fingerprints: [{ ...fingerprint, senderId: '15550001001' }] });
  assert.equal(r.decision.status, 'review');
  assert.deepEqual(r.signals, ['fingerprint_unconfirmed']);
});

test('invalid reference format → review, reference left empty with a reason', () => {
  const r = run(full, 'BanqueMisr', body.replace('90000000001', '123'));
  assert.equal(r.decision.status, 'review');
  assert.deepEqual(r.signals, ['invalid_reference']);
  assert.equal(r.fields.reference, null);
  assert.equal(r.missing.reference, 'invalid_reference');
});

test('unknown incoming structure in a disabled bank carries both signals', () => {
  const r = run({ ...full, enabledBankIds: [] }, 'BanqueMisr', `${body} نص إضافي`);
  assert.equal(r.decision.status, 'review');
  assert.deepEqual(r.signals, ['unexpected_structure', 'bank_not_enabled']);
});
