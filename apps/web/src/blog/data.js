/**
 * Central data layer.
 *
 * Content lives in D1 and is served by the worker (apps/web/worker). On a
 * full page load the worker embeds everything the landing page needs in
 * <script id="__BOOT__">, so the first render is instant; later navigations
 * fetch from /api/* and cache the result for the rest of the visit.
 *
 * Hooks return `null` / `{ status: 'loading' }` until data arrives.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { DEFAULT_COVER } from '@tony2100/shared/site';

function readBoot() {
  try {
    const el = document.getElementById('__BOOT__');
    return el ? JSON.parse(el.textContent) : {};
  } catch {
    return {};
  }
}

const boot = readBoot();

/** Origins injected by the worker (fall back to the production hosts). */
export const site = {
  origin: boot.site?.origin || 'https://blog.tony2100.xyz',
  about: boot.site?.about || 'https://tony2100.xyz',
};

/** `YYYY-MM-DD` → `YYYY 年 MM 月 DD 日` (no Date parsing, so no timezone drift). */
export function formatDate(date) {
  if (!date) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date));
  return m ? `${m[1]} 年 ${m[2]} 月 ${m[3]} 日` : String(date);
}

const normalizePost = (p) => ({
  ...p,
  cover: p.cover || DEFAULT_COVER,
  dateText: formatDate(p.date),
  wordsText: `${p.words ?? 0} 個字`,
});

const countMatches = (text, re) => (String(text).match(re) || []).length;

/** A note has no title: its first sentence headlines the card, the rest teases. */
function splitSummary(text) {
  const end = text.search(/[。！？!?\n]/);
  if (end !== -1 && end < 40) {
    return [text.slice(0, end + 1).replace(/。$/, '').trim(), text.slice(end + 1).trim()];
  }
  const comma = text.lastIndexOf('，', 36);
  return comma > 8 ? [text.slice(0, comma), text.slice(comma + 1).trim()] : [text, ''];
}

const escapeHtmlText = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** The headline stays above the opened note, so the body picks up right after it. */
function withoutHeadline(html, headline) {
  const opening = `<p>${escapeHtmlText(headline)}`;
  if (!html.startsWith(opening)) return html;
  const rest = html.slice(opening.length).replace(/^[。，\s]+/, '');
  if (!rest.startsWith('</p>')) return `<p>${rest}`;
  const after = rest.replace(/^<\/p>\s*/, '');
  return after ? after : html; // nothing else to show: keep the sentence
}

function normalizeNote(n) {
  const thumb = /<img\b[^>]*\bsrc="([^"]+)"/.exec(n.html)?.[1]?.replace(/&amp;/g, '&') || null;
  const hasVideo = countMatches(n.html, /<video\b|class="md-youtube"/g) > 0;
  const fallback = thumb ? '圖片筆記' : hasVideo ? '影片筆記' : '筆記';
  const [headline, teaser] = n.summary ? splitSummary(n.summary) : [fallback, ''];
  return { ...n, dateText: formatDate(n.date), thumb, hasVideo, headline, teaser, bodyHtml: withoutHeadline(n.html, headline) };
}

const byPinnedThenDate = (a, b) => {
  if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
  return String(b.date || '').localeCompare(String(a.date || ''));
};

/* ------------------------------- store ---------------------------------- */

const MISSING = Symbol('missing');

const state = {
  posts: boot.posts ? boot.posts.map(normalizePost).sort(byPinnedThenDate) : null,
  notes: boot.notes ? boot.notes.map(normalizeNote) : null,
  articles: new Map(), // slug → post | MISSING
  errors: new Set(), // keys whose last load failed
};
if (boot.post) state.articles.set(boot.post.slug, normalizePost(boot.post));
if (boot.missing) state.articles.set(boot.missing, MISSING);

let version = 0;
const listeners = new Set();
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const useStore = () => useSyncExternalStore(subscribe, () => version);

const inflight = new Map();
function load(key, url, apply) {
  if (inflight.has(key)) return inflight.get(key);
  state.errors.delete(key);
  const p = fetch(url, { headers: { accept: 'application/json' } })
    .then(async (res) => {
      if (res.status === 404) return apply(null);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      apply(await res.json());
    })
    .catch(() => state.errors.add(key))
    .finally(() => {
      inflight.delete(key);
      emit();
    });
  inflight.set(key, p);
  return p;
}

const loadPosts = () =>
  load('posts', '/api/posts', (list) => {
    state.posts = (list || []).map(normalizePost).sort(byPinnedThenDate);
  });

const loadNotes = () =>
  load('notes', '/api/notes', (list) => {
    state.notes = (list || []).map(normalizeNote);
  });

const loadPost = (slug) =>
  load(`post:${slug}`, `/api/posts/${encodeURIComponent(slug)}`, (post) => {
    state.articles.set(slug, post ? normalizePost(post) : MISSING);
  });

/** Warm the cache for an article (called on hover / touch of a link). */
export function prefetchPost(slug) {
  if (!state.articles.has(slug)) loadPost(slug);
}

/* ------------------------------- hooks ---------------------------------- */

/** All published posts (pinned first, then newest), or null while loading. */
export function usePosts() {
  useStore();
  useEffect(() => {
    if (!state.posts) loadPosts();
  }, []);
  return state.posts;
}

/** All published notes (newest first), or null while loading. */
export function useNotes() {
  useStore();
  useEffect(() => {
    if (!state.notes) loadNotes();
  }, []);
  return state.notes;
}

/** { status: 'loading' | 'ready' | 'missing' | 'error', post?, retry } */
export function usePost(slug) {
  useStore();
  useEffect(() => {
    if (!state.articles.has(slug)) loadPost(slug);
  }, [slug]);
  const hit = state.articles.get(slug);
  const retry = () => loadPost(slug);
  if (hit === MISSING) return { status: 'missing', retry };
  if (hit) return { status: 'ready', post: hit, retry };
  if (state.errors.has(`post:${slug}`) && !inflight.has(`post:${slug}`)) return { status: 'error', retry };
  return { status: 'loading', retry };
}

/** True when the last attempt to load the given list failed. */
export const failed = (key) => state.errors.has(key) && !inflight.has(key);
export const retryPosts = () => loadPosts();
export const retryNotes = () => loadNotes();

/* ------------------------------ helpers --------------------------------- */

/** Posts strictly by date (newest first), ignoring the pinned flag. */
const byDate = (posts) => [...posts].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

/** Distinct tags with counts, most-used first. */
export function getAllTags(posts) {
  const counts = new Map();
  for (const p of posts) {
    for (const t of p.tags) counts.set(t, (counts.get(t) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** Filter helper. `tag` of null / 'all' returns everything (pinned-first order). */
export function filterByTag(posts, tag) {
  if (!tag || tag === 'all') return posts;
  return posts.filter((p) => p.tags.includes(tag));
}

/** Pinned posts, then the most recent ones (the sidebar "熱門文章" widget). */
export function getFeatured(posts, limit = 3) {
  const pinned = posts.filter((p) => p.pinned);
  const rest = byDate(posts).filter((p) => !p.pinned);
  return [...pinned, ...rest].slice(0, limit);
}
