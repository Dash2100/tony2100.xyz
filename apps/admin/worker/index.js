/**
 * Admin worker — admin.tony2100.xyz.
 *
 * Serves the editor SPA and its API. Every request (static files included)
 * must carry a valid Cloudflare Access JWT (see access.js). Writes go to the
 * same D1 database / R2 bucket the public worker reads from, so saving here
 * publishes immediately.
 */
import { Hono } from 'hono';
import { isType, isSlug } from '@tony2100/shared/entry';
import { mediaKeyFromPath, serveR2 } from '@tony2100/shared/media';
import { requireAccess } from './access.js';
import { listItems, getItem, currentVersion, saveItem, deleteItem, rerenderAll } from './content.js';
import * as media from './media.js';

const app = new Hono();

const isLocal = (url) => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  'frame-src https://www.youtube-nocookie.com https://www.google.com',
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/* security headers on everything (CSP is skipped in local dev: Vite injects inline scripts) */
app.use('*', async (c, next) => {
  await next();
  // copy: responses passed through from ASSETS / R2 have immutable headers
  const res = new Response(c.res.body, c.res);
  res.headers.set('x-content-type-options', 'nosniff');
  res.headers.set('referrer-policy', 'same-origin');
  res.headers.set('x-frame-options', 'DENY');
  res.headers.set('x-robots-tag', 'noindex, nofollow');
  if (!isLocal(c.req.url) && (res.headers.get('content-type') || '').includes('text/html')) {
    res.headers.set('content-security-policy', CSP);
  }
  c.res = undefined;
  c.res = res;
});

app.use('*', requireAccess());

/* reject cross-site writes (belt and braces on top of Access' SameSite cookie) */
app.use('/api/*', async (c, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('origin');
    if (origin && origin !== new URL(c.req.url).origin) return c.json({ error: 'cross-site request' }, 403);
  }
  c.header('cache-control', 'no-store');
  return next();
});

/* ------------------------------- session -------------------------------- */

app.get('/api/me', (c) => {
  const user = c.get('user');
  return c.json({
    email: user.email,
    dev: Boolean(user.dev),
    blogOrigin: c.env.BLOG_ORIGIN || '',
    logoutUrl: '/cdn-cgi/access/logout',
  });
});

/* ------------------------------- entries -------------------------------- */

function target(c) {
  const type = c.req.query('type');
  const slug = c.req.query('slug');
  if (!isType(type)) return { error: 'bad type' };
  if (slug !== undefined && !isSlug(slug)) return { error: 'bad slug' };
  return { type, slug };
}

app.get('/api/items', async (c) => {
  const t = target(c);
  if (t.error) return c.json({ error: t.error }, 400);
  return c.json(await listItems(c.env.DB, t.type));
});

app.get('/api/item', async (c) => {
  const t = target(c);
  if (t.error || !t.slug) return c.json({ error: t.error || 'bad slug' }, 400);
  const item = await getItem(c.env.DB, t.type, t.slug);
  return item ? c.json(item) : c.json({ error: 'not found' }, 404);
});

/**
 * Body: { data, content, create?, baseUpdatedAt? }
 *  - create: fail with 409 if the slug already exists
 *  - baseUpdatedAt: fail with 409 if someone saved in between (another tab)
 */
app.put('/api/item', async (c) => {
  const t = target(c);
  if (t.error || !t.slug) return c.json({ error: t.error || 'bad slug' }, 400);
  if (Number(c.req.header('content-length') || 0) > 4 * 1024 * 1024) {
    return c.json({ error: '內容太大（上限 4 MB）' }, 413);
  }
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'invalid JSON' }, 400);
  }
  const current = await currentVersion(c.env.DB, t.type, t.slug);
  if (body.create && current) return c.json({ error: '這個 slug 已存在', code: 'exists' }, 409);
  if (body.baseUpdatedAt && current && body.baseUpdatedAt !== current) {
    return c.json({ error: '這篇在別處被修改過了', code: 'conflict', updatedAt: current }, 409);
  }
  const updatedAt = await saveItem(c.env.DB, t.type, t.slug, body.data || {}, String(body.content ?? ''));
  return c.json({ ok: true, updatedAt });
});

app.delete('/api/item', async (c) => {
  const t = target(c);
  if (t.error || !t.slug) return c.json({ error: t.error || 'bad slug' }, 400);
  await deleteItem(c.env.DB, t.type, t.slug);
  return c.json({ ok: true });
});

app.post('/api/rerender', async (c) => c.json({ ok: true, count: await rerenderAll(c.env.DB) }));

/* -------------------------------- media --------------------------------- */

const mediaError = (c, e) => {
  if (e instanceof media.HttpError) return c.json({ error: e.message }, e.status);
  throw e;
};

/** POST /api/upload?dir=covers|posts|files&name=<file name>  (raw file body) */
app.post('/api/upload', async (c) => {
  try {
    return c.json({ ok: true, ...(await media.upload(c.env.MEDIA, c.req.raw, c.req.query('dir'), c.req.query('name'))) });
  } catch (e) {
    return mediaError(c, e);
  }
});

app.get('/api/media', async (c) => {
  try {
    return c.json(await media.list(c.env.MEDIA, c.req.query('dir')));
  } catch (e) {
    return mediaError(c, e);
  }
});

app.delete('/api/media', async (c) => {
  try {
    await media.remove(c.env.MEDIA, c.req.query('key'));
    return c.json({ ok: true });
  } catch (e) {
    return mediaError(c, e);
  }
});

app.all('/api/*', (c) => c.json({ error: 'not found' }, 404));

/* media previews inside the editor (same paths as on the blog) */
const serveMedia = (c) => {
  const key = mediaKeyFromPath(new URL(c.req.url).pathname);
  return key ? serveR2(c.env.MEDIA, key, c.req.raw) : c.notFound();
};
app.on(['GET', 'HEAD'], '/imgs/covers/*', serveMedia);
app.on(['GET', 'HEAD'], '/imgs/posts/*', serveMedia);
app.on(['GET', 'HEAD'], '/files/*', serveMedia);

/* the editor SPA (unknown paths fall back to index.html) */
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

app.onError((err, c) => {
  console.error(JSON.stringify({ message: 'unhandled error', error: String(err?.stack || err), url: c.req.url }));
  return c.json({ error: '伺服器錯誤，請稍後再試' }, 500);
});

export default app;
