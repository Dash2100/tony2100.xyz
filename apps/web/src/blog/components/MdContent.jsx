import { useEffect, useRef } from 'react';
import { attachDetails } from '../details.js';
import { attachPolls } from '../polls.js';

/**
 * Rendered Markdown body plus the behaviour its widgets need: copy buttons on
 * code blocks, animated <details>, polls, live countdowns and compare sliders.
 * Image zoom is handled globally (see lightbox.js).
 */

// Hydration writes to the DOM, so it waits for the page entrance to finish.
const ENTRANCE_MS = 480;

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

const svg = (className, body) =>
  `<svg class="code-copy-icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const COPY_ICONS =
  svg('code-copy-idle', '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>') +
  svg('code-copy-done', '<path d="m5 12.5 4.5 4.5L19 7.5"/>');

const codeLanguage = (pre) => {
  const name = /language-(\S+)/.exec(pre.querySelector('code')?.className || '')?.[1];
  return name && name !== 'plaintext' && name !== 'undefined' ? name : '';
};

/** A slim bar across the top of each code block: language name and copy button. */
function attachCopyButtons(root) {
  const timers = new Set();
  const bars = [];

  root.querySelectorAll('pre').forEach((pre) => {
    let wrap = pre.parentElement?.classList.contains('code-block') ? pre.parentElement : null;
    if (wrap?.querySelector('.code-bar')) return;
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'code-block';
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);
    }

    const bar = document.createElement('div');
    bar.className = 'code-bar';
    const lang = document.createElement('span');
    lang.className = 'code-lang';
    lang.textContent = codeLanguage(pre);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'code-copy';
    btn.innerHTML = COPY_ICONS;
    const label = (text) => {
      btn.setAttribute('aria-label', text);
      btn.title = text;
    };
    label('複製程式碼');
    btn.addEventListener('click', async () => {
      const code = pre.querySelector('code');
      const text = (code ? code.innerText : pre.innerText).replace(/\n+$/, '');
      if (!(await copyText(text))) return;
      btn.classList.add('copied');
      label('已複製');
      const t = setTimeout(() => {
        btn.classList.remove('copied');
        label('複製程式碼');
        timers.delete(t);
      }, 1600);
      timers.add(t);
    });

    bar.append(lang, btn);
    wrap.appendChild(bar);
    bars.push(bar);
  });

  return () => {
    timers.forEach(clearTimeout);
    bars.forEach((b) => b.remove());
  };
}

function updateCountdowns(root) {
  root.querySelectorAll('.md-countdown').forEach((el) => {
    const d = new Date(`${el.dataset.date}T00:00:00`);
    const num = el.querySelector('.md-countdown-num');
    const unit = el.querySelector('.md-countdown-unit');
    if (isNaN(d.getTime()) || !num || !unit) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.round((d - today) / 86400000);
    num.textContent = diff === 0 ? '今天' : String(Math.abs(diff));
    unit.textContent = diff === 0 ? '' : diff > 0 ? '天後' : '天前';
  });
}

function attachCompareSliders(root) {
  const cleanups = [];
  root.querySelectorAll('.md-compare').forEach((el) => {
    const range = el.querySelector('.md-compare-range');
    if (!range) return;
    const set = () => el.style.setProperty('--pos', `${range.value}%`);
    set();
    range.addEventListener('input', set);
    cleanups.push(() => range.removeEventListener('input', set));
  });
  return () => cleanups.forEach((f) => f());
}

export default function MdContent({ html, className = '' }) {
  const ref = useRef(null);

  useEffect(() => attachDetails(ref.current), []);

  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    let cleanups = [];
    const timer = setTimeout(() => {
      updateCountdowns(root);
      cleanups = [attachCopyButtons(root), attachPolls(root), attachCompareSliders(root)];
    }, ENTRANCE_MS);
    return () => {
      clearTimeout(timer);
      cleanups.forEach((f) => f?.());
    };
  }, [html]);

  return <div ref={ref} className={`md-content ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
