#!/usr/bin/env node
/**
 * Back up D1 entries as Markdown files (the format seed.mjs imports):
 *
 *   node scripts/export.mjs            # from the real database → content/
 *   node scripts/export.mjs --local    # from local dev state
 *   add --out <dir> to write somewhere else
 *
 * Media stays in R2 (and is not re-downloaded); D1 also keeps its own
 * point-in-time history (Time Travel) for restores.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { rowToData } from '@tony2100/shared/entry';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const local = argv.includes('--local');
const outIdx = argv.indexOf('--out');
const OUT = outIdx !== -1 ? resolve(argv[outIdx + 1]) : join(ROOT, 'content');

const r = spawnSync(
  'npx',
  [
    'wrangler', 'd1', 'execute', 'tony2100-blog', '--json',
    ...(local ? ['--local', '--persist-to', join(ROOT, '.wrangler/state')] : ['--remote']),
    '-c', join(ROOT, 'apps/admin/wrangler.jsonc'),
    '--command',
    'SELECT type, slug, title, subtitle, date, tags, cover, pinned, draft, excerpt, content FROM entries ORDER BY type, slug',
  ],
  { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }
);
if (r.status !== 0) {
  process.stderr.write(r.stderr || r.stdout || '');
  process.exit(r.status || 1);
}

const rows = JSON.parse(r.stdout)[0]?.results || [];
for (const row of rows) {
  const data = rowToData(row.type, row);
  if (!data.draft) delete data.draft;
  const dir = join(OUT, row.type);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${row.slug}.md`), matter.stringify(`\n${row.content}`, data));
}
console.log(`✔ exported ${rows.length} entries → ${OUT}`);
