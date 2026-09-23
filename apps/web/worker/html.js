/**
 * Page shells. Every route serves the same SPA index.html, rewritten on the
 * fly with the page's own SEO metadata (title, description, canonical, Open
 * Graph, JSON-LD) plus a JSON bootstrap of the data the page needs, so the
 * first render never waits on an API round-trip and crawlers / link previews
 * see per-page metadata.
 */
import { escHtml } from '@tony2100/shared/blocks';

/** JSON that is safe to embed inside a <script> element (no `</script>` / `<!--`). */
const scriptJson = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

/** Fetch a built HTML file from the static assets (a clean GET, never a 304). */
export function fetchAsset(env, requestUrl, path) {
  return env.ASSETS.fetch(new Request(new URL(path, requestUrl), { headers: { accept: 'text/html' } }));
}

const PAGE_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-cache',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
};

/**
 * @param {Response} shell  the SPA index.html response
 * @param {{ title: string, description: string, keywords: string[], url: string,
 *           image: string, type: string, noindex?: boolean, extraHead?: string,
 *           jsonld?: object, preloadImage?: string }} meta
 * @param {object} boot   data for window bootstrap (read by src/blog/data.js)
 * @param {number} status
 */
export function renderShell(shell, meta, boot, status = 200) {
  const content = (value) => ({
    element(el) {
      el.setAttribute('content', value);
    },
  });

  let head = '';
  if (meta.noindex) head += '<meta name="robots" content="noindex">';
  if (meta.extraHead) head += meta.extraHead;
  if (meta.preloadImage) {
    head += `<link rel="preload" as="image" href="${escHtml(meta.preloadImage)}" fetchpriority="high">`;
  }
  if (meta.jsonld) head += `<script type="application/ld+json">${scriptJson(meta.jsonld)}</script>`;
  head += `<script id="__BOOT__" type="application/json">${scriptJson(boot)}</script>`;

  const rewritten = new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(meta.title);
      },
    })
    .on('meta[name="description"]', content(meta.description))
    .on('meta[name="keywords"]', content(meta.keywords.join(', ')))
    .on('meta[name="robots"]', {
      element(el) {
        if (meta.noindex) el.remove();
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute('href', meta.url);
      },
    })
    .on('meta[property="og:title"]', content(meta.title))
    .on('meta[property="og:description"]', content(meta.description))
    .on('meta[property="og:url"]', content(meta.url))
    .on('meta[property="og:image"]', content(meta.image))
    .on('meta[property="og:type"]', content(meta.type))
    .on('meta[name="twitter:title"]', content(meta.title))
    .on('meta[name="twitter:description"]', content(meta.description))
    .on('meta[name="twitter:image"]', content(meta.image))
    .on('head', {
      element(el) {
        el.append(head, { html: true });
      },
    })
    .transform(shell);

  return new Response(rewritten.body, { status, headers: PAGE_HEADERS });
}

/** Static HTML page (about) with the page security headers. */
export function htmlPage(res, status = res.status) {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(PAGE_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status, headers });
}
