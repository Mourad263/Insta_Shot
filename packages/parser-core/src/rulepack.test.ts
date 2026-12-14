import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validateRulePack } from './rulepack.ts';

const pack = JSON.parse(
  readFileSync(new URL('../../bank-rules/rulepacks/banque-misr.json', import.meta.url), 'utf8'),
);

test('Banque Misr rule pack is valid', () => {
  assert.deepEqual(validateRulePack(pack), []);
});

test('rejects unanchored templates, bad regexes and missing fields', () => {
  assert.deepEqual(validateRulePack(null), ['not_an_object']);
  const broken = structuredClone(pack);
  broken.creditTemplates[0].pattern = 'تم (?<amount>[0-9]+)';
  broken.exclusionTemplates[0].prefix = '([';
  broken.senderIds = [];
  assert.deepEqual(validateRulePack(broken).sort(), ['creditTemplates[0]', 'exclusionTemplates[0]', 'senderIds']);
});
