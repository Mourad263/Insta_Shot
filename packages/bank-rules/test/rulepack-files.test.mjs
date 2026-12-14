// Guards on the rule-pack files themselves (content rules, not parsing).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const pack = JSON.parse(readFileSync(new URL('../rulepacks/banque-misr.json', import.meta.url), 'utf8'));
const fixtures = JSON.parse(readFileSync(new URL('../fixtures/banque-misr.synthetic.json', import.meta.url), 'utf8'));

test('production rule pack never contains the demo sender', () => {
  assert.ok(!pack.senderIds.includes(fixtures.demoSender));
  assert.deepEqual(pack.senderIds, ['BanqueMisr']);
});

test('Banque Misr is not production-enabled until its real corpus passes', () => {
  assert.equal(pack.productionEnabled, false);
  assert.equal(pack.synthetic, true);
});

test('owner-approved incoming fixture text is kept exactly', () => {
  const incoming = fixtures.fixtures.find((f) => f.id === 'incoming_300');
  assert.equal(
    incoming.body,
    'تم إضافة تحويل لحظي لحسابكم رقم xxx1234 بمبلغ 300 جم من أحمد محمد علي حسن رقم مرجعي 90000000001 يوم 08-12-2026 الساعه 20:34 للمزيد اتصل علي 19888',
  );
});

test('demo set is ordered, unique and contains exactly one recordable incoming transfer', () => {
  const demo = fixtures.fixtures.filter((f) => f.demoSet !== undefined).sort((a, b) => a.demoSet - b.demoSet);
  assert.deepEqual(demo.map((f) => f.demoSet), [1, 2, 3, 4, 5]);
  const confirmed = demo.filter((f) => f.expected.status === 'confirmed');
  assert.equal(confirmed.length, 1);
  assert.equal(confirmed[0].expected.fields.amountPiasters, 30000);
});
