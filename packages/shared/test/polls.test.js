import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPollId, normalizeIp, pollOptionCount, tallyVotes } from '../src/polls.js';
import { renderCustomBlock } from '../src/blocks.js';

const poll = renderCustomBlock('poll', 'id: abc\nquestion: Q\noptions: A | B | C');

test('option count comes from the rendered poll, and only that poll', () => {
  const other = renderCustomBlock('poll', 'id: other\nquestion: Q2\noptions: X | Y');
  assert.equal(pollOptionCount(poll + other, 'abc'), 3);
  assert.equal(pollOptionCount(poll + other, 'other'), 2);
  assert.equal(pollOptionCount(poll, 'missing'), 0);
});

test('poll ids reject characters that would break the marker or the id list', () => {
  assert.equal(isPollId('abc-123'), true);
  assert.equal(isPollId('投票一'), true);
  for (const bad of ['', 'a,b', 'a b', 'a"b', '<x>', 'x'.repeat(65)]) assert.equal(isPollId(bad), false);
});

test('IPv4 is kept whole, IPv6 collapses to its /64', () => {
  assert.equal(normalizeIp('203.0.113.9'), '203.0.113.9');
  assert.equal(normalizeIp('2001:DB8:0:1:aaaa:bbbb:cccc:dddd'), '2001:db8:0:1');
  assert.equal(normalizeIp('2001:db8:0:1:aaaa::1'), '2001:db8:0:1');
  assert.equal(normalizeIp('2001:db8:0:1:ffff::2'), '2001:db8:0:1');
  assert.equal(normalizeIp('::1'), '0:0:0:0');
});

test('tally fills options nobody picked', () => {
  assert.deepEqual(tallyVotes([{ choice: 2, n: 5 }], 4), [0, 0, 5, 0]);
  assert.deepEqual(tallyVotes([{ choice: 1, n: 2 }]), [0, 2]);
  assert.deepEqual(tallyVotes([], 2), [0, 0]);
});

test('video block escapes its input and only allows safe URLs', () => {
  const html = renderCustomBlock('video', 'title: <b>\nsrc: /files/a.mp4');
  assert.match(html, /<video src="\/files\/a\.mp4" controls playsinline preload="metadata">/);
  assert.match(html, /&lt;b&gt;/);
  assert.match(renderCustomBlock('video', 'src: javascript:alert(1)'), /src="#"/);
  assert.equal(renderCustomBlock('video', 'title: no source'), null);
});
