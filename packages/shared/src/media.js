/**
 * Uploaded media lives in R2 under the same paths the site links to:
 *   imgs/covers/<name>  → /imgs/covers/<name>   (post covers)
 *   imgs/posts/<name>   → /imgs/posts/<name>    (images inside posts)
 *   files/<name>        → /files/<name>         (downloads, audio …)
 * Both workers serve these paths straight from the bucket.
 */

export const MEDIA_DIRS = {
  covers: { prefix: 'imgs/covers/', exts: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'], maxBytes: 20 * 1024 * 1024 },
  posts: { prefix: 'imgs/posts/', exts: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'], maxBytes: 20 * 1024 * 1024 },
  files: {
    prefix: 'files/',
    exts: ['pdf', 'zip', 'txt', 'md', 'csv', 'mp3', 'm4a', 'aac', 'wav', 'ogg', 'flac', 'mp4', 'webm', 'mov'],
    maxBytes: 95 * 1024 * 1024,
  },
};

/** Never served from these paths: no HTML/SVG/JS, so an upload can't become an XSS vector. */
const CONTENT_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  pdf: 'application/pdf',
  zip: 'application/zip',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
};

export const extOf = (name) => (/\.([a-z0-9]+)$/i.exec(String(name)) || [])[1]?.toLowerCase() || '';
export const contentTypeOf = (name) => CONTENT_TYPES[extOf(name)] || 'application/octet-stream';

/**
 * File names are lowercased and reduced to [a-z0-9_.-]; a name with nothing
 * left (e.g. "截圖.png") becomes "<fallback>-<time>.png".
 */
export function sanitizeFileName(name, fallback = 'file') {
  const raw = String(name || '');
  const ext = extOf(raw);
  const base = (ext ? raw.slice(0, -(ext.length + 1)) : raw)
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 80);
  return `${base || `${fallback}-${Date.now().toString(36)}`}${ext ? `.${ext}` : ''}`;
}

export const MEDIA_NAME_RE = /^[a-z0-9][a-z0-9_.-]{0,100}\.[a-z0-9]{2,5}$/;

/** URL path → R2 key, or null when the path isn't a media path. */
export function mediaKeyFromPath(pathname) {
  let key;
  try {
    key = decodeURIComponent(pathname).replace(/^\/+/, '');
  } catch {
    return null;
  }
  if (key.includes('..') || key.includes('\\')) return null;
  const ok = Object.values(MEDIA_DIRS).some(
    (d) => key.startsWith(d.prefix) && key.length > d.prefix.length && !key.slice(d.prefix.length).includes('/')
  );
  return ok ? key : null;
}

function rangeHeader(range, size) {
  let offset;
  let length;
  if (range.suffix !== undefined) {
    length = Math.min(range.suffix, size);
    offset = size - length;
  } else {
    offset = range.offset ?? 0;
    length = range.length ?? size - offset;
  }
  return `bytes ${offset}-${offset + length - 1}/${size}`;
}

/**
 * Serve one R2 object with conditional (ETag) and Range support.
 * Names are never overwritten (uploads get a unique prefix on collision),
 * so responses are cached as immutable.
 */
export async function serveR2(bucket, key, request) {
  const method = request.method;
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  const obj =
    method === 'HEAD'
      ? await bucket.head(key)
      : await bucket.get(key, { range: request.headers, onlyIf: request.headers });
  if (!obj) return new Response('Not Found', { status: 404 });

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('content-type', contentTypeOf(key));
  headers.set('etag', obj.httpEtag);
  headers.set('accept-ranges', 'bytes');
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  headers.set('x-content-type-options', 'nosniff');

  if (method === 'HEAD') {
    headers.set('content-length', String(obj.size));
    return new Response(null, { headers });
  }
  // onlyIf precondition not met (If-None-Match hit) → metadata only, no body
  if (!('body' in obj) || !obj.body) return new Response(null, { status: 304, headers });

  if (request.headers.has('range') && obj.range) {
    headers.set('content-range', rangeHeader(obj.range, obj.size));
    return new Response(obj.body, { status: 206, headers });
  }
  return new Response(obj.body, { headers });
}
