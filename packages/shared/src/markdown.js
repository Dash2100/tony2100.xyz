/**
 * Markdown → HTML, shared by every place that renders an entry:
 *   - admin worker: renders on save and stores the HTML in D1
 *   - admin live preview (browser)
 *   - seed script (Node)
 * so readers always get exactly what the editor previewed.
 */
import { Marked } from 'marked';
import { markedHighlight } from 'marked-highlight';
import hljs from 'highlight.js';
import { escHtml, safeUrl, extractCustomBlocks } from './blocks.js';

/** Heading ids: lowercase, CJK-friendly, de-duplicated with -1, -2, … */
function makeSlugger() {
  const seen = new Map();
  return (raw) => {
    const base = String(raw)
      .toLowerCase()
      .trim()
      .replace(/<[^>]+>/g, '')
      .replace(/[^\w一-鿿぀-ヿ＀-￯\- ]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'section';
    if (seen.has(base)) {
      const n = seen.get(base) + 1;
      seen.set(base, n);
      return `${base}-${n}`;
    }
    seen.set(base, 0);
    return base;
  };
}

/** CJK characters count one each, latin runs count one per word. */
export function countWords(text) {
  const cjk = (text.match(/[一-鿿぀-ヿ가-힯]/g) || []).length;
  const latin = (
    text.replace(/[一-鿿぀-ヿ가-힯]/g, ' ').match(/[A-Za-z0-9]+/g) || []
  ).length;
  return cjk + latin;
}

/** Plain text for excerpts / word counts (code, images and markup dropped). */
export function stripMarkdown(md) {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[>*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const highlighter = markedHighlight({
  langPrefix: 'hljs language-',
  highlight(code, lang) {
    const language = hljs.getLanguage(lang) ? lang : 'plaintext';
    try {
      return hljs.highlight(code, { language }).value;
    } catch {
      return hljs.highlight(code, { language: 'plaintext' }).value;
    }
  },
});

/**
 * Render Markdown (with custom blocks) to HTML.
 *
 * `preview: true` is for the editor: headings get no anchor links and every
 * link opens in a new tab, so clicking inside the preview never navigates the
 * editor away from unsaved work.
 *
 * @returns {{ html: string, toc: { id: string, text: string, level: number }[] }}
 */
export function renderMarkdown(content, { preview = false } = {}) {
  const toc = [];
  const slugger = makeSlugger();
  const marked = new Marked(highlighter);

  marked.use({
    gfm: true,
    breaks: false,
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        if (preview) return `<h${depth} class="md-h md-h${depth}">${inner}</h${depth}>\n`;
        const plain = inner.replace(/<[^>]+>/g, '').trim();
        const id = slugger(plain);
        if (depth >= 2 && depth <= 3) toc.push({ id, text: plain, level: depth });
        return `<h${depth} id="${id}" class="md-h md-h${depth}"><a class="md-anchor" href="#${id}" aria-hidden="true">#</a>${inner}</h${depth}>\n`;
      },
      image({ href, title, text }) {
        const t = title ? ` title="${escHtml(title)}"` : '';
        return `<img class="md-img" src="${escHtml(safeUrl(href))}" alt="${escHtml(text || '')}"${t} loading="lazy" decoding="async">`;
      },
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens);
        const t = title ? ` title="${escHtml(title)}"` : '';
        const url = safeUrl(href);
        const external = preview || /^https?:\/\//.test(url);
        const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a class="md-a" href="${escHtml(url)}"${t}${attrs}>${inner}</a>`;
      },
    },
  });

  const html = marked.parse(extractCustomBlocks(String(content || '')));
  return { html, toc };
}
