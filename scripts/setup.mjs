#!/usr/bin/env node
/**
 * One-time Cloudflare setup (run after `npx wrangler login`):
 *   - creates the D1 database `tony2100-blog` (or finds the existing one)
 *   - creates the R2 bucket `tony2100-media` (if missing)
 *   - writes the real database_id into both wrangler.jsonc files
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DB_NAME = 'tony2100-blog';
const BUCKET = 'tony2100-media';
const CONFIGS = ['apps/web/wrangler.jsonc', 'apps/admin/wrangler.jsonc'];

function wrangler(args, { quiet = false } = {}) {
  const r = spawnSync('npx', ['wrangler', ...args], { cwd: ROOT, encoding: 'utf8' });
  if (!quiet) process.stdout.write(r.stdout || '');
  return r;
}

function findDatabase() {
  const r = wrangler(['d1', 'list', '--json'], { quiet: true });
  if (r.status !== 0) {
    process.stderr.write(r.stderr || r.stdout);
    console.error('\n✘ `wrangler d1 list` failed — run `npx wrangler login` first.');
    process.exit(1);
  }
  return JSON.parse(r.stdout).find((d) => d.name === DB_NAME);
}

let db = findDatabase();
if (db) {
  console.log(`✔ D1 ${DB_NAME} already exists (${db.uuid})`);
} else {
  console.log(`→ creating D1 ${DB_NAME}`);
  const r = wrangler(['d1', 'create', DB_NAME]);
  if (r.status !== 0) {
    process.stderr.write(r.stderr);
    process.exit(1);
  }
  db = findDatabase();
  if (!db) {
    console.error('✘ database was created but could not be found in `wrangler d1 list`');
    process.exit(1);
  }
}

const bucket = wrangler(['r2', 'bucket', 'create', BUCKET], { quiet: true });
const bucketOut = `${bucket.stdout}${bucket.stderr}`;
if (bucket.status === 0) console.log(`✔ R2 bucket ${BUCKET} created`);
else if (/already exists|already own/i.test(bucketOut)) console.log(`✔ R2 bucket ${BUCKET} already exists`);
else {
  process.stderr.write(bucketOut);
  console.error(`✘ could not create R2 bucket ${BUCKET} (is R2 enabled on the account?)`);
  process.exit(1);
}

for (const rel of CONFIGS) {
  const file = join(ROOT, rel);
  const src = readFileSync(file, 'utf8');
  const next = src.replace(/("database_id":\s*")[^"]*(")/, `$1${db.uuid}$2`);
  if (next !== src) writeFileSync(file, next);
  console.log(`✔ ${rel}: database_id = ${db.uuid}`);
}

console.log(`
Next steps:
  1. npm run seed:remote     # create tables + import content/ into D1 and R2
  2. set up Cloudflare Access for the admin site (README → 「Zero Trust」)
  3. npm run deploy
`);
