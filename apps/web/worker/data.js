/**
 * Read-only queries for the public site. Drafts never leave this module.
 * Listing queries select metadata columns only (no html / content), so the
 * index stays small no matter how long the posts get.
 */
import { safeJson, readingMinutes } from '@tony2100/shared/util';

const POST_META = 'slug, title, subtitle, date, tags, cover, pinned, summary, words, updated_at';

function toPostMeta(r) {
  return {
    slug: r.slug,
    title: r.title || r.slug,
    subtitle: r.subtitle || '',
    date: r.date || null,
    tags: safeJson(r.tags, []),
    cover: r.cover || null,
    pinned: Boolean(r.pinned),
    excerpt: r.summary || '',
    words: r.words || 0,
    readingMinutes: readingMinutes(r.words),
    updatedAt: r.updated_at,
  };
}

/** Published posts, pinned first then newest. */
export async function listPosts(db) {
  const { results } = await db
    .prepare(
      `SELECT ${POST_META} FROM entries WHERE type = 'posts' AND draft = 0
       ORDER BY pinned DESC, date DESC, slug`
    )
    .all();
  return results.map(toPostMeta);
}

/** One published post with its rendered body, or null. */
export async function getPost(db, slug) {
  const r = await db
    .prepare(
      `SELECT ${POST_META}, html, toc FROM entries
       WHERE type = 'posts' AND slug = ? AND draft = 0`
    )
    .bind(slug)
    .first();
  if (!r) return null;
  return { ...toPostMeta(r), html: r.html, toc: safeJson(r.toc, []) };
}

/** Published notes (short, so they ship with their HTML), newest first. */
export async function listNotes(db) {
  const { results } = await db
    .prepare(
      `SELECT slug, title, date, summary, html FROM entries WHERE type = 'notes' AND draft = 0
       ORDER BY date DESC, slug`
    )
    .all();
  return results.map((r) => ({
    slug: r.slug,
    title: r.title || '',
    date: r.date || null,
    summary: r.summary || '',
    html: r.html,
  }));
}

/** Distinct tags with counts, most-used first. */
export function tagCounts(posts) {
  const counts = new Map();
  for (const p of posts) for (const t of p.tags) counts.set(t, (counts.get(t) || 0) + 1);
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
