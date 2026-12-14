// Builds the single ES2020 parser bundle shipped inside the app for background hosts.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outfile = join(root, 'dist', 'parser-core.bundle.js');
mkdirSync(dirname(outfile), { recursive: true });

await build({
  entryPoints: [join(root, 'src', 'host-entry.ts')],
  outfile,
  bundle: true,
  format: 'iife',
  platform: 'neutral',
  target: 'es2020',
  charset: 'utf8',
  legalComments: 'none',
  minify: false,
  logLevel: 'warning',
});

const hash = createHash('sha256').update(readFileSync(outfile)).digest('hex');
writeFileSync(join(root, 'dist', 'parser-core.bundle.sha256'), `${hash}\n`);
process.stdout.write(`parser bundle ${outfile} sha256=${hash}\n`);
