/**
 * Light / dark theme: a `.dark` class on <html>, applied before first paint by
 * the inline script in index.html. Follows the system until the reader picks.
 */
const KEY = 'blog-theme';
const BAR_COLOR = { light: '#EDF5FA', dark: '#0F1417' };

export const isDark = () => document.documentElement.classList.contains('dark');

export function syncThemeColor() {
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', isDark() ? BAR_COLOR.dark : BAR_COLOR.light);
}

function apply(dark) {
  document.documentElement.classList.toggle('dark', dark);
  syncThemeColor();
}

/** Flip the theme with a snapshot crossfade (no per-element colour transitions). */
export function toggleTheme() {
  const next = !isDark();
  try {
    localStorage.setItem(KEY, next ? 'dark' : 'light');
  } catch {
    /* private mode: the choice just lasts for this page view */
  }
  const animate =
    document.startViewTransition &&
    document.visibilityState === 'visible' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (animate) document.startViewTransition(() => apply(next));
  else apply(next);
  return next;
}
