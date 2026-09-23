import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildEntry, normalizeData, rowToData, toDateString, isSlug, ENTRY_COLUMNS } from '../src/entry.js';
import { mediaKeyFromPath, sanitizeFileName, contentTypeOf } from '../src/media.js';

test('dates normalise to YYYY-MM-DD', () => {
  assert.equal(toDateString(new Date('2025-05-30T00:00:00Z')), '2025-05-30');
  assert.equal(toDateString('2026-07-06'), '2026-07-06');
  assert.equal(toDateString('2026-07-06T12:00:00+08:00'), '2026-07-06');
  assert.equal(toDateString('not a date'), '');
  assert.equal(toDateString(undefined), '');
});

test('post data is cleaned (tags de-duplicated, title fallback, booleans)', () => {
  const d = normalizeData('posts', { title: '  ', tags: ['a', ' a ', '', 'b'], pinned: 1, draft: 0, date: '2025-01-02' });
  assert.deepEqual(d, {
    title: '未命名', subtitle: '', date: '2025-01-02', tags: ['a', 'b'], cover: '', pinned: true, excerpt: '', draft: false,
  });
  assert.deepEqual(normalizeData('notes', { date: '2025-01-02', tags: ['x'] }), { date: '2025-01-02', draft: false });
});

test('buildEntry derives html / toc / words / summary', () => {
  const row = buildEntry('posts', 'hello', { title: 'Hi', tags: ['t'], draft: true }, '\n\n## A\n\n你好 world');
  assert.deepEqual(Object.keys(row).sort(), [...ENTRY_COLUMNS].sort());
  assert.equal(row.content, '## A\n\n你好 world');
  assert.equal(row.draft, 1);
  assert.equal(row.tags, '["t"]');
  assert.equal(row.words, 4);
  assert.equal(row.summary, 'A 你好 world');
  assert.deepEqual(JSON.parse(row.toc), [{ id: 'a', text: 'A', level: 2 }]);

  const withExcerpt = buildEntry('posts', 'x', { excerpt: 'Custom' }, 'body');
  assert.equal(withExcerpt.summary, 'Custom');
});

test('rowToData round-trips the editable fields', () => {
  const row = buildEntry('posts', 's', { title: 'T', subtitle: 'S', date: '2025-01-01', tags: ['a'], cover: '/c.png', pinned: true, excerpt: 'E' }, 'x');
  assert.deepEqual(rowToData('posts', row), {
    title: 'T', subtitle: 'S', date: '2025-01-01', tags: ['a'], cover: '/c.png', pinned: true, excerpt: 'E', draft: false,
  });
});

test('slugs', () => {
  assert.ok(isSlug('my-post_2'));
  assert.ok(!isSlug('-bad'));
  assert.ok(!isSlug('a/b'));
  assert.ok(!isSlug('中文'));
});

test('media paths only map inside the known folders', () => {
  assert.equal(mediaKeyFromPath('/imgs/covers/a.png'), 'imgs/covers/a.png');
  assert.equal(mediaKeyFromPath('/files/slides.pdf'), 'files/slides.pdf');
  assert.equal(mediaKeyFromPath('/imgs/covers/'), null);
  assert.equal(mediaKeyFromPath('/imgs/covers/..%2F..%2Fx'), null);
  assert.equal(mediaKeyFromPath('/imgs/covers/sub/a.png'), null);
  assert.equal(mediaKeyFromPath('/imgs/icon/home.svg'), null);
  assert.equal(mediaKeyFromPath('/%E0%A4%A'), null);
});

test('file names are sanitised, extensions kept', () => {
  assert.equal(sanitizeFileName('My Photo (1).PNG'), 'my-photo-1.png');
  assert.equal(sanitizeFileName('截圖 Test.png'), 'test.png');
  assert.match(sanitizeFileName('截圖.png', 'image'), /^image-[a-z0-9]+\.png$/);
  assert.equal(contentTypeOf('a.svg'), 'application/octet-stream'); // never served as SVG/HTML
});
