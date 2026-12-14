#!/usr/bin/env node
// Constitution IX: no SMS text, names, references, account digits or amounts in logs.
// Enforced structurally: native code may log only through SafeLog (fixed event codes), and app and
// parser source may not use console.* at all.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RULES = [
  {
    dir: 'modules',
    ext: ['.kt', '.java'],
    skip: (rel) => rel.endsWith(`${sep}SafeLog.kt`) || rel.includes(`${sep}androidTest${sep}`) || rel.includes(`${sep}test${sep}`),
    patterns: [/\bandroid\.util\.Log\b/, /\bLog\.[vdiwe]\(/, /\bLog\.wtf\(/, /\bprintln\(/, /\.printStackTrace\(/, /\bSystem\.(out|err)\b/],
  },
  { dir: 'modules', ext: ['.cpp', '.h'], skip: () => false, patterns: [/__android_log/, /\bprintf\(/, /std::cout|std::cerr/] },
  { dir: 'modules', ext: ['.ts', '.tsx'], skip: () => false, patterns: [/\bconsole\./] },
  { dir: join('apps', 'mobile'), ext: ['.ts', '.tsx'], skip: (rel) => rel.includes(`${sep}__tests__${sep}`) || rel.includes(`${sep}android${sep}`), patterns: [/\bconsole\./] },
  { dir: join('packages', 'parser-core', 'src'), ext: ['.ts'], skip: (rel) => rel.endsWith('.test.ts'), patterns: [/\bconsole\./] },
];

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    if (name === 'node_modules' || name === 'build' || name === '.cxx' || name === '.gradle') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

export function scan(root) {
  const violations = [];
  for (const rule of RULES) {
    for (const file of walk(join(root, rule.dir))) {
      const rel = relative(root, file);
      if (!rule.ext.some((e) => file.endsWith(e)) || rule.skip(rel)) continue;
      readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, '');
        for (const p of rule.patterns) if (p.test(code)) violations.push(`${rel}:${i + 1}: ${p}`);
      });
    }
  }
  return violations;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  const violations = scan(root);
  if (violations.length > 0) {
    process.stderr.write(`Log privacy check failed (use SafeLog event codes only):\n${violations.join('\n')}\n`);
    process.exit(1);
  }
  process.stdout.write('log privacy check: ok\n');
}
