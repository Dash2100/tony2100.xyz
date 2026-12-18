/**
 * Click-to-zoom for every content image, powered by PhotoSwipe.
 *
 * One delegated listener covers Markdown images (`img.md-img`) and anything
 * marked `data-zoom` (the article cover), including images that appear later.
 * Images in the same `[data-gallery]` (or the same Markdown body) can be
 * swiped through. PhotoSwipe itself only loads on first use.
 */
const SELECTOR = 'img.md-img, img[data-zoom]';

const loadPhotoSwipe = () =>
  Promise.all([import('photoswipe'), import('photoswipe/style.css')]).then(([m]) => m.default);

const DOWNLOAD_ICON =
  '<svg class="pswp__icn" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">' +
  '<path d="M16 5v14m0 0-6-6m6 6 6-6M7 25h18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function toItem(el) {
  const src = el.currentSrc || el.src;
  return {
    element: el,
    src,
    // the zoom animates this placeholder; without one PhotoSwipe draws an
    // opaque blank box right on top of the original image
    msrc: src,
    alt: el.alt || '',
    width: el.naturalWidth || 1600,
    height: el.naturalHeight || 900,
    measured: el.naturalWidth > 0,
  };
}

/**
 * Where an `object-fit: cover` image actually sits. PhotoSwipe's own crop mode
 * moves the whole slide container, which can launch the photo from a corner.
 */
function coverBounds(el, width, height) {
  const rect = el.getBoundingClientRect();
  const w = Math.max(rect.width, rect.height * (width / height));
  const h = w * (height / width);
  return { x: rect.left + (rect.width - w) / 2, y: rect.top + (rect.height - h) / 2, w };
}

/** Lazy images a reader hasn't scrolled to have no size yet: measure on demand. */
function measure(pswp, index) {
  const item = pswp.options.dataSource[index];
  if (!item || item.measured) return;
  item.measured = true;
  const probe = new Image();
  probe.onload = () => {
    item.width = probe.naturalWidth;
    item.height = probe.naturalHeight;
    if (!pswp.isDestroying) pswp.refreshSlideContent(index);
  };
  probe.src = item.src;
}

let opening = false;

async function openFrom(trigger) {
  if (opening || document.querySelector('.pswp')) return;
  opening = true;
  const scope = trigger.closest('[data-gallery]') || trigger.closest('.md-content') || trigger;
  const images = [...scope.querySelectorAll(SELECTOR)].filter((el) => !el.closest('a'));
  const PhotoSwipe = await loadPhotoSwipe().finally(() => {
    opening = false;
  });

  const pswp = new PhotoSwipe({
    dataSource: images.map(toItem),
    index: Math.max(0, images.indexOf(trigger)),
    mainClass: 'pswp-site',
    showHideAnimationType: 'zoom',
    bgOpacity: 0.92,
    wheelToZoom: true,
    padding: { top: 24, bottom: 24, left: 12, right: 12 },
    closeTitle: '關閉',
    zoomTitle: '縮放',
    arrowPrevTitle: '上一張',
    arrowNextTitle: '下一張',
    errorMsg: '圖片無法載入',
  });

  pswp.addFilter('thumbBounds', (bounds, item) =>
    item.element?.hasAttribute('data-zoom') ? coverBounds(item.element, item.width, item.height) : bounds
  );

  pswp.on('uiRegister', () => {
    pswp.ui.registerElement({
      name: 'download',
      title: '下載圖片',
      order: 8,
      isButton: true,
      tagName: 'a',
      html: DOWNLOAD_ICON,
      onInit: (el) => {
        el.setAttribute('download', '');
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener');
        pswp.on('change', () => {
          el.href = pswp.currSlide.data.src;
        });
      },
    });
  });

  pswp.on('change', () => {
    for (const offset of [-1, 0, 1]) measure(pswp, pswp.getLoopedIndex(pswp.currIndex + offset));
  });

  pswp.init();
}

export function initLightbox() {
  document.addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const img = e.target.closest?.(SELECTOR);
    if (!img || img.closest('a, .pswp')) return;
    e.preventDefault();
    openFrom(img);
  });

  // Warm the chunk the first time a pointer reaches a zoomable image.
  document.addEventListener(
    'pointerover',
    function warm(e) {
      if (!e.target.closest?.(SELECTOR)) return;
      document.removeEventListener('pointerover', warm);
      loadPhotoSwipe();
    },
    { passive: true }
  );
}
