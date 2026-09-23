/** Media library (R2) for the admin API: upload, list, delete. */
import { MEDIA_DIRS, MEDIA_NAME_RE, extOf, contentTypeOf, sanitizeFileName } from '@tony2100/shared/media';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Stream the request body into R2 as `<dir prefix><name>`. Existing names are
 * never overwritten — a short time-based prefix is added instead, which is
 * what lets both workers serve media as immutable.
 */
export async function upload(bucket, request, dirName, rawName) {
  const dir = MEDIA_DIRS[dirName];
  if (!dir) throw new HttpError(400, 'unknown dir');

  const name = sanitizeFileName(rawName);
  if (!MEDIA_NAME_RE.test(name)) throw new HttpError(400, 'bad file name');
  if (!dir.exts.includes(extOf(name))) {
    throw new HttpError(415, `不支援的檔案類型（可用：${dir.exts.join(', ')}）`);
  }

  const length = Number(request.headers.get('content-length'));
  if (!Number.isFinite(length) || length <= 0) throw new HttpError(411, 'content-length required');
  if (length > dir.maxBytes) {
    throw new HttpError(413, `檔案太大（上限 ${Math.round(dir.maxBytes / 1024 / 1024)} MB）`);
  }
  if (!request.body) throw new HttpError(400, 'empty body');

  let key = dir.prefix + name;
  if (await bucket.head(key)) key = `${dir.prefix}${Date.now().toString(36)}-${name}`;

  // R2 needs to know the length of a streamed upload up front.
  const { readable, writable } = new FixedLengthStream(length);
  const [, obj] = await Promise.all([
    request.body.pipeTo(writable),
    bucket.put(key, readable, { httpMetadata: { contentType: contentTypeOf(name) } }),
  ]);
  return { key, path: `/${key}`, size: obj.size };
}

export async function list(bucket, dirName) {
  const dir = MEDIA_DIRS[dirName];
  if (!dir) throw new HttpError(400, 'unknown dir');
  const items = [];
  let cursor;
  do {
    const page = await bucket.list({ prefix: dir.prefix, cursor, limit: 1000 });
    for (const o of page.objects) {
      items.push({ key: o.key, path: `/${o.key}`, size: o.size, uploaded: o.uploaded.toISOString() });
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor && items.length < 5000);
  return items.sort((a, b) => b.uploaded.localeCompare(a.uploaded));
}

export async function remove(bucket, key) {
  const ok =
    typeof key === 'string' &&
    !key.includes('..') &&
    Object.values(MEDIA_DIRS).some((d) => key.startsWith(d.prefix) && MEDIA_NAME_RE.test(key.slice(d.prefix.length)));
  if (!ok) throw new HttpError(400, 'bad key');
  await bucket.delete(key);
}
