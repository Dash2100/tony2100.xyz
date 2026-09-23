/**
 * Entries — posts and notes — as stored in D1 (see db/migrations).
 *
 * The admin edits `data` (frontmatter-like fields) + Markdown `content`;
 * buildEntry() derives everything the public site needs (html, toc, word
 * count, summary) once, on save, so the reader-facing worker only reads.
 */
import { renderMarkdown, stripMarkdown, countWords } from './markdown.js';
import { safeJson } from './util.js';

export { safeJson, readingMinutes } from './util.js';

export const TYPES = ['posts', 'notes'];
export const isType = (t) => TYPES.includes(t);

/** URL-safe slug: letters, digits, `_` and `-`, up to 81 chars. */
export const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,80}$/i;
export const isSlug = (s) => typeof s === 'string' && SLUG_RE.test(s);

/** Anything date-like → `YYYY-MM-DD` ('' when missing / unparseable). */
export function toDateString(v) {
  if (v == null || v === '') return '';
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10);
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

const toTags = (v) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).map((t) => String(t).trim()).filter(Boolean))];

/** Editable fields, cleaned. Notes only carry date (+ optional title) and draft. */
export function normalizeData(type, d = {}) {
  if (type === 'notes') {
    const out = { date: toDateString(d.date), draft: Boolean(d.draft) };
    if (d.title) out.title = String(d.title).trim();
    return out;
  }
  return {
    title: String(d.title ?? '').trim() || '未命名',
    subtitle: String(d.subtitle ?? '').trim(),
    date: toDateString(d.date),
    tags: toTags(d.tags),
    cover: String(d.cover ?? '').trim(),
    pinned: Boolean(d.pinned),
    excerpt: String(d.excerpt ?? '').trim(),
    draft: Boolean(d.draft),
  };
}

/** Full D1 row for an entry (column → value). */
export function buildEntry(type, slug, data, content) {
  const d = normalizeData(type, data);
  const md = String(content ?? '').replace(/\r\n?/g, '\n').replace(/^\n+/, '');
  const { html, toc } = renderMarkdown(md);
  const plain = stripMarkdown(md);
  return {
    type,
    slug,
    title: d.title || '',
    subtitle: d.subtitle || '',
    date: d.date,
    tags: JSON.stringify(d.tags || []),
    cover: d.cover || '',
    pinned: d.pinned ? 1 : 0,
    draft: d.draft ? 1 : 0,
    excerpt: d.excerpt || '',
    summary: (d.excerpt || plain.slice(0, 120)).trim(),
    content: md,
    html,
    toc: JSON.stringify(toc),
    words: countWords(plain),
  };
}

/** Column order used for inserts (matches buildEntry keys). */
export const ENTRY_COLUMNS = [
  'type', 'slug', 'title', 'subtitle', 'date', 'tags', 'cover', 'pinned', 'draft',
  'excerpt', 'summary', 'content', 'html', 'toc', 'words',
];

/** D1 row → the editor's `data` object. */
export function rowToData(type, row) {
  if (type === 'notes') {
    const out = { date: row.date || '', draft: Boolean(row.draft) };
    if (row.title) out.title = row.title;
    return out;
  }
  return {
    title: row.title,
    subtitle: row.subtitle,
    date: row.date || '',
    tags: safeJson(row.tags, []),
    cover: row.cover,
    pinned: Boolean(row.pinned),
    excerpt: row.excerpt,
    draft: Boolean(row.draft),
  };
}
