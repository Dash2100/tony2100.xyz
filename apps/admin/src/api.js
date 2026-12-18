/** Thin client for the admin worker API (see worker/index.js). */

export class ApiError extends Error {
  constructor(status, body) {
    super(body.error || `HTTP ${status}`);
    this.status = status;
    this.code = body.code;
    this.body = body;
  }
}

/**
 * fetch + JSON. When the Access session expires, Access answers API calls
 * with a redirect to the (cross-origin) login page, which fetch reports as a
 * network error — surface that as "please reload to sign in again".
 */
async function call(url, init) {
  let res;
  try {
    res = await fetch(url, { ...init, redirect: 'manual' });
  } catch {
    throw new ApiError(0, { error: '連線失敗，請檢查網路後再試' });
  }
  if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
    throw new ApiError(401, { error: '登入已過期，請重新整理頁面後再登入', code: 'auth' });
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body);
  return body;
}

const q = (params) => new URLSearchParams(params).toString();
const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const getMe = () => call('/api/me');

export const listItems = (type) => call(`/api/items?${q({ type })}`);

export const getItem = (type, slug) => call(`/api/item?${q({ type, slug })}`);

/* Hovering a list row loads the entry ahead of the click, so the editor can
   often open fully rendered instead of flashing a loading state. */
const PREFETCH_TTL = 10000;
const prefetched = new Map();

export function prefetchItem(type, slug) {
  const key = `${type}/${slug}`;
  const hit = prefetched.get(key);
  if (hit && Date.now() - hit.at < PREFETCH_TTL) return;
  const entry = { at: Date.now(), value: null, promise: null };
  entry.promise = getItem(type, slug).then((value) => {
    entry.value = value;
    return value;
  });
  entry.promise.catch(() => prefetched.delete(key));
  prefetched.set(key, entry);
}

/** One-shot read of a prefetch: { value?, promise } or null when there is none. */
export function takePrefetchedItem(type, slug) {
  const key = `${type}/${slug}`;
  const hit = prefetched.get(key);
  prefetched.delete(key);
  return hit && Date.now() - hit.at < PREFETCH_TTL ? hit : null;
}

/** opts: { create?: boolean, baseUpdatedAt?: string } → { ok, updatedAt } */
export const saveItem = (type, slug, data, content, opts = {}) =>
  call(`/api/item?${q({ type, slug })}`, json('PUT', { data, content, ...opts }));

export const deleteItem = (type, slug) =>
  call(`/api/item?${q({ type, slug })}`, { method: 'DELETE' });

/** dir: 'covers'（封面）/ 'posts'（內文圖）/ 'files'（檔案）。回傳 { path, key, size }。 */
export const uploadFile = (file, dir = 'posts') =>
  call(`/api/upload?${q({ dir, name: file.name || 'image.png' })}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  });

export const listMedia = (dir) => call(`/api/media?${q({ dir })}`);

export const deleteMedia = (key) => call(`/api/media?${q({ key })}`, { method: 'DELETE' });

export const rerenderAll = () => call('/api/rerender', { method: 'POST' });
