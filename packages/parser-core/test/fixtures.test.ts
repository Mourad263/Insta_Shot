// Golden and negative corpus for Banque Misr (synthetic). Runs on Node (V8); the same fixtures
// run on standalone Hermes in the Android instrumented parity test.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from '../src/index.ts';
import type { ParseContext, ParseResult, RulePack } from '../src/types.ts';

interface Fixture {
  id: string;
  set: 'golden' | 'negative';
  demoSet?: number;
  sender: string;
  body: string;
  expected: {
    messageType: string;
    action: string;
    status?: string;
    ignoredKind?: string;
    signals: string[];
    fields?: Record<string, unknown>;
  };
}

const pack: RulePack = JSON.parse(
  readFileSync(new URL('../../bank-rules/rulepacks/banque-misr.json', import.meta.url), 'utf8'),
);
const corpus: { context: ParseContext; fixtures: Fixture[] } = JSON.parse(
  readFileSync(new URL('../../bank-rules/fixtures/banque-misr.synthetic.json', import.meta.url), 'utf8'),
);

function run(fixture: Fixture, sender = fixture.sender): ParseResult {
  return parse({ message: { sender, body: fixture.body, receivedAt: 0 }, rulePacks: [pack], context: corpus.context });
}

for (const fixture of corpus.fixtures) {
  test(`${fixture.set}: ${fixture.id}`, () => {
    const r = run(fixture);
    const e = fixture.expected;
    assert.equal(r.messageType, e.messageType);
    assert.equal(r.decision.action, e.action);
    if (e.status !== undefined) assert.equal(r.decision.status, e.status);
    if (e.ignoredKind !== undefined) assert.equal(r.decision.ignoredKind, e.ignoredKind);
    assert.deepEqual(r.signals, e.signals);
    for (const [key, value] of Object.entries(e.fields ?? {})) {
      assert.deepEqual(r.fields[key as keyof ParseResult['fields']], value, key);
    }
  });
}

test('owner set (incoming 300, outgoing 42, card purchase 100): one transfer, 30000 piasters', () => {
  const set = corpus.fixtures.filter((f) => f.demoSet !== undefined && f.demoSet <= 3);
  assert.equal(set.length, 3);
  const confirmed = set.map((f) => run(f)).filter((r) => r.decision.status === 'confirmed');
  assert.equal(confirmed.length, 1);
  assert.equal(confirmed[0]?.fields.amountPiasters, 30000);
});

test('review items never carry an invented amount', () => {
  for (const fixture of corpus.fixtures) {
    const r = run(fixture);
    if (r.messageType === 'unknown_incoming') {
      assert.equal(r.fields.amountPiasters, null, fixture.id);
      assert.ok(r.missing.amountPiasters, fixture.id);
    }
  }
});
