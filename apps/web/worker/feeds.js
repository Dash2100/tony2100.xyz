/** sitemap.xml, robots.txt and rss.xml — generated from D1 on request. */
import { SITE_NAME, DEFAULT_DESC } from '@tony2100/shared/site';

const xml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const XML_HEADERS = { 'cache-control': 'public, max-age=300' };

const day = (iso) => (iso ? String(iso).slice(0, 10) : '');

export function sitemap(origin, posts) {
  const latest = posts.map((p) => day(p.updatedAt)).filter(Boolean).sort().pop();
  const urls = [
    { loc: `${origin}/`, lastmod: latest },
    { loc: `${origin}/posts/`, lastmod: latest },
    { loc: `${origin}/notes/`, lastmod: latest },
    ...posts.map((p) => ({ loc: `${origin}/post/${encodeURIComponent(p.slug)}/`, lastmod: day(p.updatedAt) || p.date })),
  ];
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls
      .map((u) => `  <url><loc>${xml(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`)
      .join('\n') +
    `\n</urlset>\n`;
  return new Response(body, { headers: { ...XML_HEADERS, 'content-type': 'application/xml; charset=utf-8' } });
}

/** Single-page sitemap (the about host). */
export function singleSitemap(url) {
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${xml(url)}</loc></url>\n</urlset>\n`;
  return new Response(body, { headers: { ...XML_HEADERS, 'content-type': 'application/xml; charset=utf-8' } });
}

export function robots(origin) {
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`, {
    headers: { ...XML_HEADERS, 'content-type': 'text/plain; charset=utf-8' },
  });
}

const rfc822 = (d) => {
  const t = new Date(d);
  return isNaN(t.getTime()) ? '' : t.toUTCString();
};

export function rss(origin, posts) {
  const items = [...posts]
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .slice(0, 30)
    .map((p) => {
      const link = `${origin}/post/${encodeURIComponent(p.slug)}/`;
      const pub = p.date ? rfc822(`${p.date}T00:00:00+08:00`) : '';
      return (
        `    <item>\n` +
        `      <title>${xml(p.title)}</title>\n` +
        `      <link>${xml(link)}</link>\n` +
        `      <guid isPermaLink="true">${xml(link)}</guid>\n` +
        (pub ? `      <pubDate>${pub}</pubDate>\n` : '') +
        `      <description>${xml(p.excerpt)}</description>\n` +
        p.tags.map((t) => `      <category>${xml(t)}</category>\n`).join('') +
        `    </item>`
      );
    })
    .join('\n');
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n` +
    `    <title>${xml(SITE_NAME)}</title>\n` +
    `    <link>${xml(origin)}/</link>\n` +
    `    <description>${xml(DEFAULT_DESC)}</description>\n` +
    `    <language>zh-TW</language>\n` +
    `    <atom:link href="${xml(origin)}/rss.xml" rel="self" type="application/rss+xml"/>\n` +
    items +
    `\n  </channel>\n</rss>\n`;
  return new Response(body, { headers: { ...XML_HEADERS, 'content-type': 'application/rss+xml; charset=utf-8' } });
}
