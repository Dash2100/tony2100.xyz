import { useEffect, useRef } from 'react';
import { Routes, Route, useLocation, useNavigationType } from 'react-router-dom';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import Navbar from './components/Navbar.jsx';
import Home from './pages/Home.jsx';
import PostList from './pages/PostList.jsx';
import Notes from './pages/Notes.jsx';
import Article from './pages/Article.jsx';
import NotFound from './pages/NotFound.jsx';
import { peekScrollIntent, setScrollIntent } from './scrollIntent.js';

// Scroll positions per history entry (location.key), saved at the moment of
// leaving a page and re-applied on back/forward.
const savedPositions = new Map();

function NavigationScroll() {
  const location = useLocation();
  const { pathname } = location;
  const navType = useNavigationType();
  const first = useRef(true);
  const prevKey = useRef(location.key);

  useEffect(() => {
    const fromKey = prevKey.current;
    prevKey.current = location.key;

    if (first.current) {
      first.current = false;
      return;
    }

    // Remember where the page we're LEAVING was scrolled. This runs before
    // any scrolling below, so the value is untouched.
    savedPositions.set(fromKey, window.scrollY);

    // Back/forward (POP): restore the saved position ourselves. We wait until
    // the incoming page is mounted and tall enough (the exit animation and
    // content swap make the document briefly short — the reason the browser's
    // built-in restore fails here), then glide back to where the user was.
    if (navType === 'POP') {
      const saved = savedPositions.get(location.key) ?? 0;
      if (saved <= 0) return;
      let tries = 0;
      let raf = 0;
      const attempt = () => {
        const maxScroll =
          document.documentElement.scrollHeight - window.innerHeight;
        if (maxScroll >= saved || tries >= 60) {
          window.scrollTo({
            top: Math.min(saved, Math.max(0, maxScroll)),
            behavior: 'smooth',
          });
          return;
        }
        tries++;
        raf = requestAnimationFrame(attempt);
      };
      raf = requestAnimationFrame(attempt);
      return () => cancelAnimationFrame(raf);
    }

    // Everything else plays the article glide, started by the incoming page
    // once the outgoing one has faded.
    if (peekScrollIntent() === 'smooth') setScrollIntent('glide');
  }, [pathname]);

  return null;
}

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<Home />} />
        <Route path="/posts" element={<PostList />} />
        <Route path="/notes" element={<Notes />} />
        <Route path="/post/:slug" element={<Article />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen select-none">
        <NavigationScroll />
        <Navbar />
        {/* main column — each page renders its own footer inside the transition.
            Clipped so transition transforms never change the scrollable height
            (and with it the scrollbar); clip, unlike hidden, keeps sticky working. */}
        <div className="flex-1 flex flex-col min-w-0 overflow-clip">
          <AnimatedRoutes />
        </div>
      </div>
    </MotionConfig>
  );
}
