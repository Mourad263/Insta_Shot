// Runs the shipped bundle in a bare VM context (no Node globals), as a background host would,
// and checks it gives byte-identical output to the source parser for every fixture.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { parseJson } from '../src/index.ts';

const bundle = readFileSync(new URL('../dist/parser-core.bundle.js', import.meta.url), 'utf8');
const pack = JSON.parse(
  readFileSync(new URL('../../bank-rules/rulepacks/banque-misr.json', import.meta.url), 'utf8'),
);
const corpus = JSON.parse(
  readFileSync(new URL('../../bank-rules/fixtures/banque-misr.synthetic.json', import.meta.url), 'utf8'),
);

function loadHostParse(): (input: string) => string {
  const sandbox = vm.createContext({});
  vm.runInContext(bundle, sandbox);
  return vm.runInContext('globalThis.__instashotParse', sandbox);
}

test('bundle installs __instashotParse and matches the source parser on all fixtures', () => {
  const hostParse = loadHostParse();
  assert.equal(typeof hostParse, 'function');
  for (const fixture of corpus.fixtures) {
    const input = JSON.stringify({
      message: { sender: fixture.sender, body: fixture.body, receivedAt: 1 },
      rulePacks: [pack],
      context: corpus.context,
    });
    assert.equal(hostParse(input), parseJson(input), fixture.id);
  }
});

test('bundle never throws on bad input', () => {
  const hostParse = loadHostParse();
  assert.deepEqual(JSON.parse(hostParse('not json')), { ok: false, error: 'invalid_input' });
  assert.deepEqual(JSON.parse(hostParse('{}')), { ok: false, error: 'invalid_input' });
});
