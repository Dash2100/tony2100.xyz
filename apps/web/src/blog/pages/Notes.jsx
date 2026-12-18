import { useEffect, useId, useRef, useState } from 'react';
import Page from '../components/Page.jsx';
import PageHero from '../components/PageHero.jsx';
import MdContent from '../components/MdContent.jsx';
import Status from '../components/Status.jsx';
import useSeo from '../seo.js';
import { imagesReady } from '../details.js';
import { useNotes, failed, retryNotes } from '../data.js';

/** Collapsed by default: the body (and its media) only exists once first opened. */
function NoteCard({ note }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const bodyRef = useRef(null);
  const bodyId = useId();

  // First open: lay the body out at height 0 and let its images size themselves,
  // so the fold animates to the real height.
  useEffect(() => {
    if (!mounted) return undefined;
    let alive = true;
    imagesReady(bodyRef.current).then(() =>
      requestAnimationFrame(() => requestAnimationFrame(() => alive && setOpen(true)))
    );
    return () => {
      alive = false;
    };
  }, [mounted]);

  const toggle = () => (mounted ? setOpen((v) => !v) : setMounted(true));

  return (
    <article className="note-card bg-[var(--card)] border border-[var(--ink)]/20 shadow-inner rounded-3xl md:rounded-[35px]" data-open={open}>
      <button type="button" className="note-toggle noto-font" aria-expanded={open} aria-controls={bodyId} onClick={toggle}>
        <span className="note-toggle-main">
          <span className="note-title">{note.headline}</span>
          <span className="fold fold-preview">
            <span className="fold-inner">
              {note.teaser && <span className="note-teaser">{note.teaser}</span>}
            </span>
          </span>
          <span className="note-date">
            <img src="/imgs/icon/date.svg" alt="" className="h-4 w-4 sm:h-5 sm:w-5" />
            {note.dateText}
          </span>
        </span>
        {(note.thumb || note.hasVideo) && (
          <span className="note-thumb" aria-hidden="true">
            {note.thumb ? (
              <img src={note.thumb} alt="" loading="lazy" decoding="async" />
            ) : (
              <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg>
            )}
          </span>
        )}
        <span className="note-chevron bg-[var(--card-2)] shadow-inner" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>
      <div id={bodyId} className="fold fold-body">
        <div className="fold-inner">
          {mounted && (
            <div ref={bodyRef} className="note-body">
              <MdContent html={note.bodyHtml} className="select-text note-content" />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export default function Notes() {
  const notes = useNotes();
  useSeo({
    title: '筆記',
    description: '那些不夠長到寫成一篇文章，卻又想記下來的事——Tony2100 的隨手筆記。',
    path: '/notes',
  });
  return (
    <Page className="w-full px-4 py-6 sm:p-8 lg:px-12 lg:py-16 max-w-300 mx-auto flex flex-col gap-5 md:gap-8">
      <PageHero title="筆記" subtitle="那些不夠長到寫成一篇文章，卻又想記下來的事" />

      <div className="flex flex-col gap-5 sm:gap-7">
        {!notes && <Status error={failed('notes')} onRetry={retryNotes} />}
        {notes && (notes.length
          ? notes.map((n) => <NoteCard key={n.slug} note={n} />)
          : <p className="text-[var(--ink)] noto-font text-center py-10">目前還沒有筆記。</p>)}
      </div>
    </Page>
  );
}
