// parser-core must stay pure: no React Native, Node, network, Intl, locale or clock APIs.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const FORBIDDEN: RegExp[] = [
  /\bIntl\b/,
  /toLocale/,
  /\bnew Date\b/,
  /Date\.now/,
  /\brequire\(/,
  /\bprocess\./,
  /\bfetch\(/,
  /\bconsole\./,
  /Math\.random/,
  /from '(node:|react-native|expo)/,
  // Parsing must not depend on the UI language (constitution XI).
  /from '(i18next|react-i18next)/,
  /from '.*\/i18n/,
];

test('parser source uses no host-specific or nondeterministic APIs', () => {
  const dir = new URL('../src/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
  assert.ok(files.length >= 6);
  for (const file of files) {
    const source = readFileSync(new URL(file, dir), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    for (const pattern of FORBIDDEN) assert.ok(!pattern.test(source), `${file} matches ${pattern}`);
  }
});
