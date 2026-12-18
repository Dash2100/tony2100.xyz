/**
 * Animated open / close for every <details> in rendered Markdown (collapsible
 * sections and FAQ items). The markup stays native: without JS, or with
 * reduced motion, the browser's own instant toggle still works.
 */
const DURATION = 420;
const EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';
const running = new WeakMap();

/**
 * Resolves once the images inside `root` know their real size (or after a
 * short wait), so an unfold can animate to the final height instead of jumping
 * when a late image arrives.
 */
export function imagesReady(root, timeout = 400) {
  const pending = [...root.querySelectorAll('img')].filter((img) => !img.complete);
  if (!pending.length) return Promise.resolve();
  pending.forEach((img) => (img.loading = 'eager'));
  return Promise.race([
    Promise.allSettled(pending.map((img) => img.decode())),
    new Promise((resolve) => setTimeout(resolve, timeout)),
  ]);
}

async function toggle(details) {
  const summary = details.querySelector(':scope > summary');
  const closing = details.open && !details.classList.contains('is-closing');
  if (!closing) await imagesReady(details);

  const from = details.getBoundingClientRect().height;
  running.get(details)?.cancel();
  details.classList.toggle('is-closing', closing);
  details.style.overflow = 'hidden';
  details.open = true;
  const to = closing ? summary.offsetHeight : details.getBoundingClientRect().height;

  const animation = details.animate(
    { height: [`${from}px`, `${to}px`] },
    { duration: DURATION, easing: EASING }
  );
  running.set(details, animation);

  for (const child of details.querySelectorAll(':scope > :not(summary)')) {
    child.getAnimations().forEach((a) => a.cancel());
    child.animate(
      closing
        ? { opacity: [1, 0], transform: ['none', 'translateY(-6px)'] }
        : { opacity: [0, 1], transform: ['translateY(-6px)', 'none'] },
      { duration: closing ? 220 : 340, delay: closing ? 0 : 70, easing: EASING, fill: closing ? 'forwards' : 'backwards' }
    );
  }

  animation.onfinish = () => {
    if (closing) details.open = false;
    details.classList.remove('is-closing');
    details.style.overflow = '';
    details.querySelectorAll(':scope > :not(summary)').forEach((c) => c.getAnimations().forEach((a) => a.cancel()));
    running.delete(details);
  };
}

export function attachDetails(root) {
  const onClick = (e) => {
    const summary = e.target.closest('summary');
    if (!summary || !root.contains(summary) || e.target.closest('a')) return;
    const details = summary.parentElement;
    if (details.tagName !== 'DETAILS') return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    toggle(details);
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
