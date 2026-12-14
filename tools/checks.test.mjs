// Self-tests for the repository checks: each must pass on the real tree and catch a planted problem.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { scan } from './check-logs.mjs';
import { checkI18n } from './check-i18n.mjs';
import { check } from './check-release-isolation.mjs';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');

test('log privacy check passes on the repository', () => {
  assert.deepEqual(scan(root), []);
});

test('release isolation check passes on the repository', () => {
  assert.deepEqual(check(root), []);
});

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'instashot-check-'));
  cpSync(join(root, 'packages', 'bank-rules', 'rulepacks'), join(dir, 'packages', 'bank-rules', 'rulepacks'), { recursive: true });
  return dir;
}

test('log check catches raw Log calls and console in app code', () => {
  const dir = sandbox();
  try {
    const kt = join(dir, 'modules', 'x', 'android', 'src', 'main', 'java');
    mkdirSync(kt, { recursive: true });
    writeFileSync(join(kt, 'Leak.kt'), 'fun f(body: String) { android.util.Log.d("t", body) }\n');
    mkdirSync(join(dir, 'apps', 'mobile', 'src'), { recursive: true });
    writeFileSync(join(dir, 'apps', 'mobile', 'src', 'a.ts'), 'console.log(amount);\n');
    const files = new Set(scan(dir).map((v) => v.split(':')[0]));
    assert.deepEqual([...files].sort(), [join('apps', 'mobile', 'src', 'a.ts'), join('modules', 'x', 'android', 'src', 'main', 'java', 'Leak.kt')]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('isolation check catches demo sender in main code and transaction writes in debug code', () => {
  const dir = sandbox();
  try {
    const main = join(dir, 'modules', 'x', 'android', 'src', 'main');
    const debug = join(dir, 'modules', 'x', 'android', 'src', 'debug');
    mkdirSync(main, { recursive: true });
    mkdirSync(debug, { recursive: true });
    writeFileSync(join(main, 'Senders.kt'), 'val s = "15550001001"\n');
    writeFileSync(join(debug, 'Seed.kt'), 'ledger.commit(delivery, parsed)\n');
    const problems = check(dir);
    assert.equal(problems.length, 2, problems.join('\n'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function plant(dir, rel, text) {
  mkdirSync(join(dir, rel, '..'), { recursive: true });
  writeFileSync(join(dir, rel), text);
}

const DEMO_SENDER = 'val s = "15550001001"\n';
const TXN_WRITE = 'db.execSQL("INSERT INTO txn (id) VALUES (1)")\n';

test('isolation check permits genuine module test source sets only', () => {
  const dir = sandbox();
  try {
    plant(dir, join('modules', 'x', 'android', 'src', 'test', 'java', 'T.kt'), DEMO_SENDER + TXN_WRITE);
    plant(dir, join('modules', 'x', 'android', 'src', 'androidTest', 'java', 'T.kt'), DEMO_SENDER + TXN_WRITE);
    plant(dir, join('modules', 'ledger', 'android', 'src', 'main', 'java', 'app', 'instashot', 'ledger', 'Ledger.kt'), TXN_WRITE);
    assert.deepEqual(check(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('isolation check catches production files with test-like names or folders', () => {
  const dir = sandbox();
  try {
    const planted = [
      join('modules', 'x', 'android', 'src', 'main', 'java', 'app', 'FooTest.kt'),
      join('modules', 'x', 'android', 'src', 'main', 'java', 'src', 'test', 'Seed.kt'),
      join('modules', 'x', 'android', 'src', 'main', 'java', 'androidTest', 'Seed.kt'),
      join('apps', 'mobile', 'src', 'test', 'seed.ts'),
      join('modules', 'other', 'android', 'src', 'main', 'java', 'ledger', 'Ledger.kt'),
    ];
    for (const rel of planted) plant(dir, rel, DEMO_SENDER + TXN_WRITE);
    const flagged = new Set(check(dir).map((p) => p.split(':')[0]));
    assert.deepEqual([...flagged].sort(), [...planted].sort());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('isolation check catches demo content in packaged release assets', () => {
  const dir = sandbox();
  try {
    const planted = [
      join('modules', 'x', 'android', 'src', 'main', 'assets', 'data.json'),
      join('packages', 'parser-core', 'dist', 'parser-core.bundle.js'),
      join('packages', 'bank-rules', 'rulepacks', 'extra.json'),
    ];
    for (const rel of planted) plant(dir, rel, '{"sender": "15550001001"}\n');
    const flagged = new Set(check(dir).map((p) => p.split(':')[0]));
    assert.deepEqual([...flagged].sort(), [...planted].sort());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('translation check passes on the app', async () => {
  assert.deepEqual(await checkI18n(join(root, 'apps', 'mobile')), []);
});

test('translation check catches missing keys, empty values, placeholder drift, missing files and literal props', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'instashot-i18n-'));
  try {
    const locales = join(dir, 'src', 'i18n', 'locales');
    mkdirSync(join(locales, 'ar'), { recursive: true });
    mkdirSync(join(locales, 'en'), { recursive: true });
    writeFileSync(join(locales, 'ar', 'home.ts'), "export default { a: 'نص', b: 'من {{name}}', c: 'ج' };\n");
    writeFileSync(join(locales, 'en', 'home.ts'), "export default { a: 'Text', b: 'From {{who}}', c: '  ' };\n");
    writeFileSync(join(locales, 'ar', 'extra.ts'), "export default { x: 'س' };\n");
    writeFileSync(join(locales, 'index.ts'), "import a from './ar/home';\nimport b from './en/home';\n");
    mkdirSync(join(dir, 'src', 'screens'), { recursive: true });
    writeFileSync(join(dir, 'App.tsx'), '<Pressable accessibilityLabel="Close" />\n');
    const text = (await checkI18n(dir)).join('\n');
    assert.match(text, /placeholders differ for "b"/);
    assert.match(text, /en\/home: empty value for "c"/);
    assert.match(text, /en\/extra\.ts missing/);
    assert.match(text, /ar\/extra not registered/);
    assert.match(text, /App\.tsx:1: user-facing prop set to a literal/);
    // A fresh file path avoids the ES module cache.
    writeFileSync(join(locales, 'en', 'home.ts'), "export default { a: 'Text', b: 'From {{name}}' };\n");
    const dir2 = join(dir, 'copy');
    cpSync(join(dir, 'src'), join(dir2, 'src'), { recursive: true });
    assert.match((await checkI18n(dir2)).join('\n'), /en\/home: missing key "c"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
