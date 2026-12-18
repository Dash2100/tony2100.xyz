/**
 * Public site worker.
 *
 *   ABOUT_ORIGIN (tony2100.xyz)       → about landing page (about.html)
 *   BLOG_ORIGIN  (blog.tony2100.xyz)  → blog SPA with per-page SEO shells
 *
 * Content comes from D1 (written by the admin worker), uploaded media from
 * R2. Hashed bundles (/assets/*) and icons are served straight from static
 * assets without invoking this worker (see run_worker_first in wrangler.jsonc).
 */
import { Hono } from 'hono';
import {
  SITE_NAME, DEFAULT_DESC, POSTS_DESC, NOTES_DESC, BASE_KEYWORDS, HOME_COVER, DEFAULT_COVER,
  fullTitle, canonicalPath,
} from '@tony2100/shared/site';
import { mediaKeyFromPath, serveR2 } from '@tony2100/shared/media';
import { isPollId } from '@tony2100/shared/polls';
import { listPosts, getPost, listNotes, tagCounts } from './data.js';
import { readPolls, castVote } from './polls.js';
import { fetchAsset, renderShell, htmlPage } from './html.js';
import { sitemap, singleSitemap, robots, rss } from './feeds.js';

const app = new Hono({ strict: false });

const blogOrigin = (c) => (c.env.BLOG_ORIGIN || new URL(c.req.url).origin).replace(/\/$/, '');
const aboutOrigin = (c) => (c.env.ABOUT_ORIGIN || '').replace(/\/$/, '');
const absolute = (c, path) => (/^https?:\/\//.test(path) ? path : blogOrigin(c) + path);

/* ------------------------------ about host ------------------------------ */

async function aboutPage(c) {
  const res = await fetchAsset(c.env, c.req.url, '/about');
  return htmlPage(res);
}

app.use('*', async (c, next) => {
  const about = aboutOrigin(c);
  const url = new URL(c.req.url);
  if (!about || url.hostname !== new URL(about).hostname) return next();

  if (url.pathname === '/' || /^\/about\/?$/.test(url.pathname)) return aboutPage(c);
  if (url.pathname === '/robots.txt') return robots(about);
  if (url.pathname === '/sitemap.xml') return singleSitemap(`${about}/`);
  // shared static files (favicon, bundles, images) work on both hosts;
  // anything else belongs to the blog
  const asset = await c.env.ASSETS.fetch(c.req.raw);
  if (asset.status !== 404) return asset;
  return c.redirect(blogOrigin(c) + url.pathname + url.search, 301);
});

/* --------------------------------- API ---------------------------------- */

const API_HEADERS = { 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' };

app.get('/api/posts', async (c) => c.json(await listPosts(c.env.DB), 200, API_HEADERS));

app.get('/api/posts/:slug', async (c) => {
  const post = await getPost(c.env.DB, c.req.param('slug'));
  return post ? c.json(post, 200, API_HEADERS) : c.json({ error: 'not found' }, 404, API_HEADERS);
});

app.get('/api/notes', async (c) => c.json(await listNotes(c.env.DB), 200, API_HEADERS));

const POLL_HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const clientIp = (c) => c.req.header('cf-connecting-ip') || 'local';

function isSameOrigin(c) {
  const origin = c.req.header('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(c.req.url).host;
  } catch {
    return false;
  }
}

app.get('/api/polls', async (c) => {
  const ids = [...new Set((c.req.query('ids') || '').split(',').filter(isPollId))].slice(0, 20);
  if (!ids.length) return c.json({}, 200, POLL_HEADERS);
  return c.json(await readPolls(c.env, ids, clientIp(c)), 200, POLL_HEADERS);
});

app.post('/api/polls/:id/vote', async (c) => {
  if (!isSameOrigin(c)) return c.json({ error: 'cross-site request' }, 403, POLL_HEADERS);
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  if (!isPollId(id) || !body) return c.json({ error: 'invalid request' }, 400, POLL_HEADERS);
  const result = await castVote(c.env, id, body.option, clientIp(c));
  return result ? c.json(result, 200, POLL_HEADERS) : c.json({ error: 'not found' }, 404, POLL_HEADERS);
});

app.all('/api/*', (c) => c.json({ error: 'not found' }, 404, API_HEADERS));

/* ------------------------------ R2 media -------------------------------- */

async function media(c) {
  const key = mediaKeyFromPath(new URL(c.req.url).pathname);
  if (!key) return c.notFound();

  // Full GETs are cached at the edge; range requests (audio seeking) go to R2.
  const req = c.req.raw;
  const cacheable = req.method === 'GET' && !req.headers.has('range');
  const cache = caches.default;
  if (cacheable) {
    const hit = await cache.match(req);
    if (hit) return hit;
  }
  const res = await serveR2(c.env.MEDIA, key, req);
  if (cacheable && res.status === 200) c.executionCtx.waitUntil(cache.put(req, res.clone()));
  return res;
}

app.on(['GET', 'HEAD'], '/imgs/covers/*', media);
app.on(['GET', 'HEAD'], '/imgs/posts/*', media);
app.on(['GET', 'HEAD'], '/files/*', media);

/* ------------------------------- feeds ---------------------------------- */

app.get('/sitemap.xml', async (c) => sitemap(blogOrigin(c), await listPosts(c.env.DB)));
app.get('/robots.txt', (c) => robots(blogOrigin(c)));
app.get('/rss.xml', async (c) => rss(blogOrigin(c), await listPosts(c.env.DB)));

/* ------------------------------ page shells ----------------------------- */

async function page(c, { status = 200, meta, boot }) {
  const shell = await fetchAsset(c.env, c.req.url, '/');
  const site = { origin: blogOrigin(c), about: aboutOrigin(c) || blogOrigin(c) };
  const path = canonicalPath(meta.path);
  return renderShell(
    shell,
    {
      title: fullTitle(meta.title),
      description: meta.description || DEFAULT_DESC,
      keywords: [...(meta.keywords || []), ...BASE_KEYWORDS],
      url: site.origin + path,
      image: absolute(c, meta.image || HOME_COVER),
      type: meta.type || 'website',
      noindex: meta.noindex,
      extraHead: meta.extraHead,
      jsonld: meta.jsonld,
      preloadImage: meta.preloadImage,
    },
    { site, ...boot },
    status
  );
}

app.get('/about', aboutPage);

app.get('/', async (c) => {
  const posts = await listPosts(c.env.DB);
  return page(c, {
    meta: { path: '/', keywords: tagCounts(posts).map((t) => t.tag) },
    boot: { posts },
  });
});

app.get('/posts', async (c) => {
  const posts = await listPosts(c.env.DB);
  const tag = c.req.query('tag');
  return page(c, {
    meta: {
      title: tag ? `${tag} 相關文章` : '文章列表',
      description: POSTS_DESC,
      path: '/posts',
      keywords: tagCounts(posts).map((t) => t.tag),
    },
    boot: { posts },
  });
});

app.get('/notes', async (c) => {
  const [posts, notes] = await Promise.all([listPosts(c.env.DB), listNotes(c.env.DB)]);
  return page(c, {
    meta: { title: '筆記', description: NOTES_DESC, path: '/notes' },
    boot: { posts, notes },
  });
});

app.get('/post/:slug', async (c) => {
  const slug = c.req.param('slug');
  const [posts, post] = await Promise.all([listPosts(c.env.DB), getPost(c.env.DB, slug)]);
  if (!post) {
    return page(c, {
      status: 404,
      meta: { title: '找不到這篇文章', path: `/post/${slug}`, noindex: true },
      boot: { posts, missing: slug },
    });
  }
  const origin = blogOrigin(c);
  const url = `${origin}/post/${encodeURIComponent(post.slug)}/`;
  const cover = post.cover || DEFAULT_COVER;
  const image = absolute(c, cover);
  const published = post.date ? `${post.date}T00:00:00+08:00` : null;
  return page(c, {
    meta: {
      title: post.title,
      description: post.excerpt,
      path: `/post/${post.slug}`,
      keywords: post.tags,
      image: cover,
      type: 'article',
      preloadImage: cover,
      extraHead:
        (published ? `<meta property="article:published_time" content="${published}">` : '') +
        `<meta property="article:modified_time" content="${post.updatedAt}">` +
        `<meta property="article:author" content="Tony2100">`,
      jsonld: {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: post.title,
        description: post.excerpt,
        image: [image],
        url,
        mainEntityOfPage: url,
        datePublished: published || undefined,
        dateModified: post.updatedAt || published || undefined,
        keywords: post.tags.join(', '),
        wordCount: post.words,
        inLanguage: 'zh-Hant',
        author: {
          '@type': 'Person',
          name: 'Tony2100',
          alternateName: 'tony2100',
          url: aboutOrigin(c) || origin,
        },
        publisher: { '@type': 'Person', name: 'Tony2100' },
      },
    },
    boot: { posts, post },
  });
});

/* ------------------------- static files / 404 --------------------------- */

app.notFound(async (c) => {
  const asset = await c.env.ASSETS.fetch(c.req.raw);
  if (asset.status !== 404) return asset;
  const wantsHtml = (c.req.header('accept') || '').includes('text/html');
  if (!wantsHtml || c.req.method !== 'GET') return new Response('Not Found', { status: 404 });
  const posts = await listPosts(c.env.DB);
  return page(c, {
    status: 404,
    meta: { title: '找不到頁面', path: new URL(c.req.url).pathname, noindex: true },
    boot: { posts },
  });
});

app.onError((err, c) => {
  console.error(JSON.stringify({ message: 'unhandled error', error: String(err?.stack || err), url: c.req.url }));
  return c.text(`${SITE_NAME} 暫時無法使用，請稍後再試。`, 500);
});

export default app;
