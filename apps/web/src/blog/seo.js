import { useEffect } from 'react';
import { DEFAULT_DESC, BASE_KEYWORDS, HOME_COVER, fullTitle, canonicalPath } from '@tony2100/shared/site';
import { site } from './data.js';

/**
 * Runtime SEO for client-side navigations. Crawlers get per-page shells from
 * the worker (apps/web/worker/html.js); this hook keeps title / description /
 * canonical / OG in sync as the user navigates, so copied links and social
 * shares always carry the right metadata.
 */
function upsert(selector, create, content) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = create();
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

const byName = (name, content) =>
  upsert(`meta[name="${name}"]`, () => {
    const el = document.createElement('meta');
    el.setAttribute('name', name);
    return el;
  }, content);

const byProp = (prop, content) =>
  upsert(`meta[property="${prop}"]`, () => {
    const el = document.createElement('meta');
    el.setAttribute('property', prop);
    return el;
  }, content);

export default function useSeo({
  title,
  description,
  path = '/',
  keywords = [],
  image,
  type = 'website',
  noindex = false,
} = {}) {
  const kw = keywords.join('|');
  useEffect(() => {
    const pageTitle = fullTitle(title);
    const desc = description || DEFAULT_DESC;
    // trailing-slash canonical, matching the worker's shells + sitemap
    const url = site.origin + canonicalPath(path);
    const src = image || HOME_COVER;
    const img = src.startsWith('http') ? src : site.origin + src;

    document.title = pageTitle;
    byName('description', desc);
    byName('keywords', [...keywords, ...BASE_KEYWORDS].join(', '));
    byName('robots', noindex ? 'noindex' : 'index, follow');
    byProp('og:title', pageTitle);
    byProp('og:description', desc);
    byProp('og:url', url);
    byProp('og:image', img);
    byProp('og:type', type);
    byName('twitter:title', pageTitle);
    byName('twitter:description', desc);
    byName('twitter:image', img);

    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, description, path, image, type, noindex, kw]);
}
