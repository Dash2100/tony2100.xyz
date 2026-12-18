import { useLayoutEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Footer from './Footer.jsx';
import { takeScrollIntent } from '../scrollIntent.js';

// fuwari-style page transition: the whole page (content + footer) fades/slides
// out on leave; the entering page's content blocks fade-in-up in a stagger
// (`.page-onload`). The footer lives INSIDE the transition so it fades with the
// page, while keeping its own constant-width container.
const variants = {
  initial: { opacity: 1, y: 0 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 16 },
};

export default function Page({ children, className = '', footerKey }) {
  // Reset scroll before paint, while the incoming content is still invisible,
  // so every transition is identical regardless of the previous scroll position.
  const contentRef = useRef(null);
  useLayoutEffect(() => {
    const intent = takeScrollIntent();
    if (intent === 'smooth') return; // first load, or back/forward
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (intent === 'glide') contentRef.current.classList.add('page-glide');
  }, []);

  return (
    <motion.main
      variants={variants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: 0.12, ease: 'easeOut' }}
    >
      {/* content area kept ≥101vh tall so the footer stays off-screen until the
          user scrolls down */}
      <div ref={contentRef} className={`page-onload min-h-[101vh] ${className}`}>
        {children}
      </div>
      <div className="onload-footer">
        {footerKey !== undefined ? (
          /* the page can key the footer to its own filter state (e.g. the
             active tag) so the footer crossfades together with the content */
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={footerKey}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}>
              <Footer />
            </motion.div>
          </AnimatePresence>
        ) : (
          <Footer />
        )}
      </div>
    </motion.main>
  );
}
