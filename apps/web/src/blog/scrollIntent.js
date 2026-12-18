/**
 * One-shot transition for the NEXT route change.
 *
 * 'smooth' (default): article-style navigations (post card, featured / tag
 * links) become 'glide' when the route changes. The incoming page resets the
 * scroll while invisible and settles down into place (`.page-glide`).
 *
 * 'instant': sidenav section switches (home / posts / notes). Same reset, but
 * the ONLY thing the user sees is the fade + staggered entrance.
 *
 * Both look identical every time, regardless of how far the previous page was
 * scrolled or which page comes next.
 *
 * peek() reads without consuming (used by the App-level handler);
 * take() reads and resets to 'smooth' (used by the incoming page on mount).
 */
let next = 'smooth';

export function setScrollIntent(behavior) {
  next = behavior;
}

export function peekScrollIntent() {
  return next;
}

export function takeScrollIntent() {
  const behavior = next;
  next = 'smooth';
  return behavior;
}
