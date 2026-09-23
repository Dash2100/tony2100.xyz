/** Entry (posts / notes) persistence for the admin API. */
import { ENTRY_COLUMNS, buildEntry, rowToData } from '@tony2100/shared/entry';

const UPDATABLE = ENTRY_COLUMNS.filter((c) => c !== 'type' && c !== 'slug');

const UPSERT_SQL =
  `INSERT INTO entries (${ENTRY_COLUMNS.join(', ')}, updated_at) ` +
  `VALUES (${ENTRY_COLUMNS.map(() => '?').join(', ')}, ?) ` +
  `ON CONFLICT (type, slug) DO UPDATE SET ` +
  `${UPDATABLE.map((c) => `${c} = excluded.${c}`).join(', ')}, updated_at = excluded.updated_at`;

export async function listItems(db, type) {
  const { results } = await db
    .prepare(
      `SELECT slug, title, subtitle, date, tags, cover, pinned, draft, excerpt,
              substr(content, 1, 200) AS excerpt_source, updated_at
       FROM entries WHERE type = ? ORDER BY date DESC, slug`
    )
    .bind(type)
    .all();
  return results.map((r) => ({
    slug: r.slug,
    data: rowToData(type, r),
    excerptSource: r.excerpt_source || '',
    updatedAt: r.updated_at,
  }));
}

export async function getItem(db, type, slug) {
  const r = await db
    .prepare(
      `SELECT slug, title, subtitle, date, tags, cover, pinned, draft, excerpt, content, updated_at
       FROM entries WHERE type = ? AND slug = ?`
    )
    .bind(type, slug)
    .first();
  if (!r) return null;
  return { slug: r.slug, data: rowToData(type, r), content: r.content, updatedAt: r.updated_at };
}

export async function currentVersion(db, type, slug) {
  const r = await db
    .prepare('SELECT updated_at FROM entries WHERE type = ? AND slug = ?')
    .bind(type, slug)
    .first();
  return r ? r.updated_at : null;
}

/** Render + upsert. Returns the new updated_at. */
export async function saveItem(db, type, slug, data, content) {
  const row = buildEntry(type, slug, data, content);
  const updatedAt = new Date().toISOString();
  await db
    .prepare(UPSERT_SQL)
    .bind(...ENTRY_COLUMNS.map((c) => row[c]), updatedAt)
    .run();
  return updatedAt;
}

export async function deleteItem(db, type, slug) {
  await db.prepare('DELETE FROM entries WHERE type = ? AND slug = ?').bind(type, slug).run();
}

/**
 * Re-render every entry from its Markdown (after the renderer / custom blocks
 * change). Derived columns only — updated_at is left alone.
 */
export async function rerenderAll(db) {
  const { results } = await db
    .prepare(
      'SELECT type, slug, title, subtitle, date, tags, cover, pinned, draft, excerpt, content FROM entries'
    )
    .all();
  const stmt = db.prepare(
    'UPDATE entries SET html = ?, toc = ?, words = ?, summary = ? WHERE type = ? AND slug = ?'
  );
  const updates = results.map((r) => {
    const row = buildEntry(r.type, r.slug, rowToData(r.type, r), r.content);
    return stmt.bind(row.html, row.toc, row.words, row.summary, r.type, r.slug);
  });
  for (let i = 0; i < updates.length; i += 50) await db.batch(updates.slice(i, i + 50));
  return updates.length;
}
