import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import ListScreen from './ListScreen.jsx';
import EditorScreen from './EditorScreen.jsx';
import MediaScreen from './MediaScreen.jsx';
import { getMe } from './api.js';

/* ------------------------------ session --------------------------------- */

/** { email, dev, blogOrigin, logoutUrl } from /api/me (the Access identity). */
const SessionContext = createContext(null);
export const useSession = () => useContext(SessionContext);

/* ------------------------------- routing -------------------------------- */
// /posts · /notes · /media · /edit/<type>/<slug>

function parse(pathname) {
  const m = /^\/edit\/(posts|notes)\/([^/]+)\/?$/.exec(pathname);
  if (m) return { name: 'edit', type: m[1], slug: decodeURIComponent(m[2]) };
  if (/^\/media\/?$/.test(pathname)) return { name: 'media' };
  if (/^\/notes\/?$/.test(pathname)) return { name: 'list', type: 'notes' };
  return { name: 'list', type: 'posts' };
}

/** Set by the editor while it has unsaved changes (guards browser back/forward). */
export const leaveGuard = { dirty: false };
const LEAVE_MSG = '有尚未儲存的變更，確定要離開嗎？';

export function navigate(to, { replace = false } = {}) {
  if (to === location.pathname) return;
  if (leaveGuard.dirty && !confirm(LEAVE_MSG)) return;
  leaveGuard.dirty = false;
  history[replace ? 'replaceState' : 'pushState'](null, '', to);
  window.dispatchEvent(new Event('admin:navigate'));
}

export const editPath = (type, slug) => `/edit/${type}/${encodeURIComponent(slug)}`;

function useRoute() {
  const [route, setRoute] = useState(() => parse(location.pathname));
  useEffect(() => {
    let current = location.pathname;
    const sync = () => {
      current = location.pathname;
      setRoute(parse(current));
    };
    const onPop = () => {
      if (leaveGuard.dirty && !confirm(LEAVE_MSG)) {
        history.pushState(null, '', current); // stay put
        return;
      }
      leaveGuard.dirty = false;
      sync();
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('admin:navigate', sync);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('admin:navigate', sync);
    };
  }, []);
  return route;
}

/* ---------------------------- transitions ------------------------------- */

const SECTIONS = ['posts', 'notes', 'media'];
const EXIT_MS = 90;

const sectionOf = (route) => (route.name === 'media' ? 'media' : route.type);
const routeKey = (route) => (route.name === 'edit' ? `edit/${route.type}/${route.slug}` : sectionOf(route));

/** Which way the screens move: left/right between sections, forward/back to the editor. */
function transitionAxis(from, to) {
  const fromEdit = from.name === 'edit';
  const toEdit = to.name === 'edit';
  if (fromEdit && !toEdit) return 'back';
  if (toEdit) return 'forward';
  return SECTIONS.indexOf(sectionOf(to)) > SECTIONS.indexOf(sectionOf(from)) ? 'right' : 'left';
}

/**
 * Delays the screen swap until the outgoing screen has left.
 * `shown` lags `route` by EXIT_MS; `phase` drives the CSS in theme.css.
 */
function useStagedRoute(route) {
  const [stage, setStage] = useState({ shown: route, phase: 'idle', axis: '' });
  const shownRef = useRef(route);
  const scrollMemo = useRef(new Map());

  useEffect(() => {
    const from = shownRef.current;
    if (routeKey(route) === routeKey(from)) {
      setStage((s) => (s.phase === 'idle' ? s : { shown: from, phase: 'idle', axis: '' }));
      return undefined;
    }
    const axis = transitionAxis(from, route);
    setStage({ shown: from, phase: 'exit', axis });
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => {
      scrollMemo.current.set(routeKey(from), window.scrollY);
      shownRef.current = route;
      setStage({ shown: route, phase: 'enter', axis });
    }, reduced ? 0 : EXIT_MS);
    return () => clearTimeout(timer);
  }, [route]);

  // Returning from the editor lands where the list was left.
  useLayoutEffect(() => {
    if (stage.phase !== 'enter') return;
    const top = stage.axis === 'back' ? scrollMemo.current.get(routeKey(stage.shown)) || 0 : 0;
    window.scrollTo(0, top);
  }, [stage.shown]);

  const settle = (e) => {
    if (e.target === e.currentTarget && stage.phase === 'enter') {
      setStage((s) => ({ ...s, phase: 'idle', axis: '' }));
    }
  };
  return { ...stage, settle };
}

/* ------------------------------ UI bits --------------------------------- */

/** Segmented control. items: [[value, label], …] */
export function Seg({ items, value, onChange, className = '' }) {
  const index = Math.max(0, items.findIndex(([v]) => v === value));
  return (
    <div className={`seg ${className}`} role="tablist" style={{ '--n': items.length, '--i': index }}>
      <span className="seg-thumb" aria-hidden="true" />
      {items.map(([v, label]) => (
        <button key={v} type="button" role="tab" aria-selected={v === value}
          className={`seg-item ${v === value ? 'active' : ''}`} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Light / dark toggle — class on <html>, persisted, no-flash (see public/theme-init.js). */
export function ThemeToggle() {
  const [dark, setDark] = useState(() =>
    document.documentElement.classList.contains('dark')
  );
  const flip = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('editor-theme', next ? 'dark' : 'light');
    } catch {
      /* ignore */
    }
  };
  return (
    <button type="button" className="btn btn-icon" onClick={flip}
      aria-label={dark ? '切換為淺色模式' : '切換為深色模式'} title="切換主題">
      {dark ? (
        /* sun */
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8" />
        </svg>
      ) : (
        /* moon */
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
        </svg>
      )}
    </button>
  );
}

/** Signed-in account + logout (Cloudflare Access session). */
export function AccountButton() {
  const session = useSession();
  if (!session) return null;
  return (
    <a className="btn btn-icon" href={session.dev ? undefined : session.logoutUrl}
      onClick={session.dev ? (e) => { e.preventDefault(); alert('本機開發模式未經過 Cloudflare Access，無需登出。'); } : undefined}
      title={`${session.email}（點擊登出）`} aria-label={`登出 ${session.email}`}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4" />
      </svg>
    </a>
  );
}

function Header() {
  const session = useSession();
  return (
    <header className="flex items-center justify-between gap-3">
      <div className="flex flex-col min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold">Life Log 管理後台</h1>
        <p className="text-[13px] sm:text-sm truncate" style={{ color: 'var(--ink-60)' }}>
          {session.dev ? '本機開發模式' : session.email}
          {session.blogOrigin && (
            <>
              {' · '}
              <a href={session.blogOrigin} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                開啟部落格
              </a>
            </>
          )}
        </p>
      </div>
      <div className="flex gap-2 shrink-0">
        <ThemeToggle />
        <AccountButton />
      </div>
    </header>
  );
}

const SECTION_TABS = [
  ['posts', '文章'],
  ['notes', '筆記'],
  ['media', '媒體庫'],
];

/** Header and tabs persist across sections; only the content below changes. */
function SectionShell({ active, children }) {
  return (
    <div className="mx-auto w-full max-w-250 px-4 sm:px-6 py-5 sm:py-8 flex flex-col gap-4 sm:gap-5 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <Header />
      <Seg items={SECTION_TABS} value={active} onChange={(key) => navigate(`/${key}`)} className="sm:w-96" />
      {children}
    </div>
  );
}

/* -------------------------------- app ----------------------------------- */

export default function App() {
  const route = useRoute();
  const { shown, phase, axis, settle } = useStagedRoute(route);
  const [session, setSession] = useState(null);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    getMe()
      .then(setSession)
      .catch((e) => setAuthError(String(e.message || e)));
  }, []);

  if (authError) {
    return (
      <div className="mx-auto max-w-150 px-4 py-16 flex flex-col items-center gap-4 text-center">
        <p style={{ color: 'var(--ink-75)' }}>無法確認登入狀態：{authError}</p>
        <button type="button" className="btn" onClick={() => location.reload()}>重新整理</button>
      </div>
    );
  }
  if (!session) {
    return <div className="m3-loader" role="status" aria-label="載入中" />;
  }

  const onZAxis = axis === 'forward' || axis === 'back';
  const stageProps = (active) =>
    active ? { 'data-phase': phase, 'data-axis': axis, onAnimationEnd: settle } : {};

  return (
    <SessionContext.Provider value={session}>
      <div className="stage" {...stageProps(onZAxis)}>
        {shown.name === 'edit' ? (
          <EditorScreen key={`${shown.type}/${shown.slug}`} type={shown.type} slug={shown.slug}
            onBack={() => navigate(`/${shown.type}`)} />
        ) : (
          <SectionShell active={route.name === 'edit' ? sectionOf(shown) : sectionOf(route)}>
            <div className="stage" {...stageProps(!onZAxis)}>
              {shown.name === 'media' ? <MediaScreen /> : <ListScreen key={shown.type} type={shown.type} />}
            </div>
          </SectionShell>
        )}
      </div>
    </SessionContext.Provider>
  );
}
