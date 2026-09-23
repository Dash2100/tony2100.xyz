import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, stripMarkdown, countWords } from '../src/markdown.js';
import { renderCustomBlock } from '../src/blocks.js';

test('headings get CJK-friendly, de-duplicated ids and feed the TOC (h2/h3 only)', () => {
  const { html, toc } = renderMarkdown('# 標題\n\n## 關於 時間\n\n### Sub Part\n\n## 關於 時間\n');
  assert.deepEqual(toc, [
    { id: '關於-時間', text: '關於 時間', level: 2 },
    { id: 'sub-part', text: 'Sub Part', level: 3 },
    { id: '關於-時間-1', text: '關於 時間', level: 2 },
  ]);
  assert.match(html, /<h2 id="關於-時間" class="md-h md-h2"><a class="md-anchor" href="#關於-時間"/);
});

test('preview mode: no anchors, every link opens in a new tab', () => {
  const { html, toc } = renderMarkdown('## Hi\n\n[in](/posts) [out](https://x.dev)', { preview: true });
  assert.equal(toc.length, 0);
  assert.doesNotMatch(html, /md-anchor/);
  assert.equal((html.match(/target="_blank"/g) || []).length, 2);
});

test('published mode: only external links open in a new tab', () => {
  const { html } = renderMarkdown('[in](/posts) [out](https://x.dev)');
  assert.match(html, /href="\/posts">in</);
  assert.match(html, /href="https:\/\/x\.dev" target="_blank" rel="noopener noreferrer">out</);
});

test('dangerous URL schemes are neutralised in links and images', () => {
  const { html } = renderMarkdown('[x](javascript:alert(1)) ![y](data:text/html,hi)');
  assert.doesNotMatch(html, /javascript:|data:text/);
  assert.match(html, /href="#"/);
  assert.match(html, /<img class="md-img" src="#" alt="y" loading="lazy" decoding="async">/);
});

test('code blocks are highlighted', () => {
  const { html } = renderMarkdown('```js\nconst a = 1;\n```');
  assert.match(html, /<code class="hljs language-js">/);
  assert.match(html, /hljs-keyword/);
});

test('custom blocks render and escape their input', () => {
  const callout = renderCustomBlock('callout', 'type: warning\ntitle: <b>T</b>\n\nline 1\nline 2');
  assert.match(callout, /md-callout-warning/);
  assert.match(callout, /&lt;b&gt;T&lt;\/b&gt;/);
  assert.match(callout, /line 1<br>line 2/);

  const yt = renderCustomBlock('youtube', 'id: abc"><script>');
  assert.match(yt, /embed\/abcscript"/);

  assert.equal(renderCustomBlock('poll', 'question: q'), null); // no options → left as code
  assert.match(renderMarkdown('```poll\nquestion: Q\noptions: A | B\n```').html, /data-poll=/);
});

test('unknown fenced languages stay code blocks', () => {
  const { html } = renderMarkdown('```callouts\nx\n```');
  assert.match(html, /<pre><code/);
});

test('plain text + word count (CJK chars and latin words)', () => {
  const plain = stripMarkdown('## 標題\n\n**你好** world `code` ![i](x.png) [連結](/a)\n\n<details>x</details>');
  assert.equal(plain, '標題 你好 world 連結 x');
  assert.equal(countWords('你好 world foo'), 4);
});
