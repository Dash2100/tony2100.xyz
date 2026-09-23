import { createContext, useContext, useEffect, useState } from 'react';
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

/* ------------------------------ UI bits --------------------------------- */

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

/** Section switcher shared by the list and media screens. */
export function SectionTabs({ active }) {
  const items = [
    ['/posts', 'posts', '文章'],
    ['/notes', 'notes', '筆記'],
    ['/media', 'media', '媒體庫'],
  ];
  return (
    <div className="seg sm:w-72 shrink-0">
      {items.map(([to, key, label]) => (
        <button key={key} type="button" className={`seg-item ${active === key ? 'active' : ''}`}
          onClick={() => navigate(to)}>
          {label}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------- app ----------------------------------- */

export default function App() {
  const route = useRoute();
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
    return <div className="p-10 text-center" style={{ color: 'var(--ink-60)' }}>載入中…</div>;
  }

  let screen;
  if (route.name === 'edit') {
    screen = (
      <EditorScreen key={`${route.type}/${route.slug}`} type={route.type} slug={route.slug}
        onBack={() => navigate(`/${route.type}`)} />
    );
  } else if (route.name === 'media') {
    screen = <MediaScreen />;
  } else {
    screen = <ListScreen key={route.type} type={route.type} />;
  }
  return <SessionContext.Provider value={session}>{screen}</SessionContext.Provider>;
}
