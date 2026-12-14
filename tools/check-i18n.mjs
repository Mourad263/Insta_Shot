#!/usr/bin/env node
// Constitution XI: Arabic and English are permanent. Fails when a namespace or key exists in one
// language only, a value is empty, {{placeholders}} differ between languages, a namespace is not
// registered, or app source sets a user-facing prop (accessibility label, placeholder…) to a literal.
// Literal JSX text is caught separately by ESLint react/jsx-no-literals.
// Run with: node --experimental-strip-types tools/check-i18n.mjs (pnpm check:i18n)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LANGUAGES = ['ar', 'en'];
const LITERAL_PROPS = /\b(accessibilityLabel|accessibilityHint|placeholder|title)=["'][^"']*[\p{L}]/u;

const placeholders = (s) => [...s.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort().join(',');

function listNamespaces(dir) {
  try {
    return readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => f.slice(0, -3)).sort();
  } catch {
    return [];
  }
}

async function load(file) {
  const mod = await import(pathToFileURL(file).href);
  return mod.default;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (['node_modules', 'android', 'ios', '__tests__', 'test', '.expo'].includes(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx|ts)$/.test(name)) out.push(full);
  }
  return out;
}

export async function checkI18n(appDir) {
  const problems = [];
  const localesDir = join(appDir, 'src', 'i18n', 'locales');
  const byLang = Object.fromEntries(LANGUAGES.map((l) => [l, listNamespaces(join(localesDir, l))]));
  const all = [...new Set(LANGUAGES.flatMap((l) => byLang[l]))].sort();
  if (all.length === 0) problems.push('no translation namespaces found');

  let registry = '';
  try {
    registry = readFileSync(join(localesDir, 'index.ts'), 'utf8');
  } catch {
    problems.push('locales/index.ts missing');
  }

  for (const ns of all) {
    for (const lang of LANGUAGES) {
      if (!byLang[lang].includes(ns)) problems.push(`${lang}/${ns}.ts missing`);
      else if (!registry.includes(`./${lang}/${ns}'`)) problems.push(`${lang}/${ns} not registered in locales/index.ts`);
    }
    if (!LANGUAGES.every((l) => byLang[l].includes(ns))) continue;
    const [ar, en] = await Promise.all(LANGUAGES.map((l) => load(join(localesDir, l, `${ns}.ts`))));
    for (const key of new Set([...Object.keys(ar), ...Object.keys(en)])) {
      for (const [lang, table] of [['ar', ar], ['en', en]]) {
        if (!(key in table)) problems.push(`${lang}/${ns}: missing key "${key}"`);
        else if (typeof table[key] !== 'string' || table[key].trim() === '') problems.push(`${lang}/${ns}: empty value for "${key}"`);
      }
      if (typeof ar[key] === 'string' && typeof en[key] === 'string' && placeholders(ar[key]) !== placeholders(en[key])) {
        problems.push(`${ns}: placeholders differ for "${key}" (ar: ${placeholders(ar[key]) || '-'}, en: ${placeholders(en[key]) || '-'})`);
      }
    }
  }

  const sources = [join(appDir, 'App.tsx'), ...walk(join(appDir, 'src'))].filter((f) => {
    try {
      return statSync(f).isFile() && !f.includes(join('src', 'i18n', 'locales'));
    } catch {
      return false;
    }
  });
  for (const file of sources) {
    readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, i) => {
      if (LITERAL_PROPS.test(line)) problems.push(`${relative(appDir, file)}:${i + 1}: user-facing prop set to a literal; use t()`);
    });
  }
  return problems;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const appDir = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'apps', 'mobile');
  const problems = await checkI18n(appDir);
  if (problems.length > 0) {
    process.stderr.write(`Translation check failed:\n${problems.join('\n')}\n`);
    process.exit(1);
  }
  process.stdout.write('translation check: ok (ar/en parity, placeholders, no literal user-facing props)\n');
}
