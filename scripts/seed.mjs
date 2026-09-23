#!/usr/bin/env node
/**
 * Import content/ into D1 + R2.
 *
 *   node scripts/seed.mjs --local            # local dev state (.wrangler/state)
 *   node scripts/seed.mjs --remote           # the real Cloudflare resources
 *   add --force to overwrite entries that already exist (default: skip them,
 *   so re-running never clobbers edits made in the admin site)
 *
 * content/posts/*.md, content/notes/*.md  → D1 `entries` (rendered with the
 *                                            same renderer the admin uses)
 * content/imgs/{covers,posts}/*           → R2 imgs/{covers,posts}/*
 * content/files/*                          → R2 files/*
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { buildEntry, ENTRY_COLUMNS, isSlug } from '@tony2100/shared/entry';
import { contentTypeOf, MEDIA_NAME_RE } from '@tony2100/shared/media';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = join(ROOT, 'apps/admin/wrangler.jsonc');
const STATE = join(ROOT, '.wrangler/state');
const DB_NAME = 'tony2100-blog';
const BUCKET = 'tony2100-media';

const args = new Set(process.argv.slice(2));
const remote = args.has('--remote');
const force = args.has('--force');
if (remote === args.has('--local')) {
  console.error('Usage: node scripts/seed.mjs --local|--remote [--force]');
  process.exit(1);
}
const where = remote ? ['--remote'] : ['--local', '--persist-to', STATE];

function wrangler(...argv) {
  const r = spawnSync('npx', ['wrangler', ...argv, ...where, '-c', CONFIG], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (r.status !== 0) {
    console.error(`\n✘ wrangler ${argv.slice(0, 3).join(' ')} failed`);
    process.exit(r.status || 1);
  }
}

/* ------------------------------- entries -------------------------------- */

const sql = (v) => (typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

// D1 caps a single statement at 100 KB: long text columns are inserted in
// pieces and appended with UPDATEs that only touch rows written by this run.
const MAX_LITERAL = 20000; // chars (≤ 60 KB of UTF-8)
const marker = `seed:${new Date().toISOString()}`;

function statementsFor(row) {
  const first = {};
  const rest = [];
  for (const c of ENTRY_COLUMNS) {
    const v = row[c];
    if (typeof v === 'string' && v.length > MAX_LITERAL) {
      const chars = Array.from(v); // never split a surrogate pair
      first[c] = chars.slice(0, MAX_LITERAL).join('');
      for (let i = MAX_LITERAL; i < chars.length; i += MAX_LITERAL) {
        rest.push([c, chars.slice(i, i + MAX_LITERAL).join('')]);
      }
    } else {
      first[c] = v;
    }
  }
  const cols = [...ENTRY_COLUMNS, 'updated_at'];
  const vals = [...ENTRY_COLUMNS.map((c) => sql(first[c])), sql(marker)];
  const onConflict = force
    ? `DO UPDATE SET ${cols.filter((c) => c !== 'type' && c !== 'slug').map((c) => `${c} = excluded.${c}`).join(', ')}`
    : 'DO NOTHING';
  const out = [`INSERT INTO entries (${cols.join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (type, slug) ${onConflict};`];
  for (const [c, part] of rest) {
    out.push(
      `UPDATE entries SET ${c} = ${c} || ${sql(part)} ` +
        `WHERE type = ${sql(row.type)} AND slug = ${sql(row.slug)} AND updated_at = ${sql(marker)};`
    );
  }
  return out;
}

const statements = [];
let count = 0;
for (const type of ['posts', 'notes']) {
  const dir = join(ROOT, 'content', type);
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const { data, content } = matter(readFileSync(join(dir, file), 'utf8'));
    const slug = String(data.slug || file.replace(/\.md$/, ''));
    if (!isSlug(slug)) {
      console.warn(`⚠ skipped ${type}/${file}: invalid slug "${slug}"`);
      continue;
    }
    statements.push(...statementsFor(buildEntry(type, slug, data, content)));
    count++;
  }
}
// Rows inserted by this run get a real timestamp instead of the marker.
statements.push(
  `UPDATE entries SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE updated_at = ${sql(marker)};`
);

const tmp = join(ROOT, '.wrangler/seed');
mkdirSync(tmp, { recursive: true });
const sqlFile = join(tmp, 'entries.sql');
writeFileSync(sqlFile, statements.join('\n') + '\n');

console.log(`\n→ ${count} entries → D1 ${DB_NAME} (${remote ? 'remote' : 'local'}${force ? ', overwrite' : ', skip existing'})`);
wrangler('d1', 'execute', DB_NAME, '--file', sqlFile, '-y');

/* -------------------------------- media --------------------------------- */

const mediaSources = [
  ['content/imgs/covers', 'imgs/covers/'],
  ['content/imgs/posts', 'imgs/posts/'],
  ['content/files', 'files/'],
];
for (const [src, prefix] of mediaSources) {
  const dir = join(ROOT, src);
  if (!existsSync(dir)) continue;
  for (const name of readdirSync(dir).sort()) {
    if (name.startsWith('.')) continue;
    if (!MEDIA_NAME_RE.test(name)) {
      console.warn(`⚠ skipped ${src}/${name}: rename it to lowercase a-z 0-9 _ . - first`);
      continue;
    }
    console.log(`→ R2 ${prefix}${name}`);
    wrangler('r2', 'object', 'put', `${BUCKET}/${prefix}${name}`, '--file', join(dir, name), '--content-type', contentTypeOf(name));
  }
}

console.log('\n✔ seed complete');
