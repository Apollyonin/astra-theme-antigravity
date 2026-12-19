/** Let Chromium skip distant history without guessing a message's height.
 * Only observe long transcripts. Never measure in a scroll handler or force
 * layout on a skipped descendant. The live tail is always left to the host.
 */
const selector = '[data-testid="planner-response-text"], [data-testid="user-message"]';
const attr = 'data-astra-distant';
const heightVar = '--astra-history-height';
let observer: IntersectionObserver | undefined;
let tracked = new Set<HTMLElement>();
const pending = new Set<HTMLElement>();
let frame = 0;
let viewport: HTMLElement | null = null;
let resize: ResizeObserver | undefined;
let density: string | undefined;

// Width changes and late font substitutions invalidate line wrapping. Rebuild
// from normal layout before re-enabling containment, including off-screen rows.
function invalidateHeights(): void {
  if (!observer) return;
  pending.clear();
  for (const el of tracked) {
    release(el);
    observer.unobserve(el);
    observer.observe(el);
  }
}

function release(el: HTMLElement): void {
  if (!el.hasAttribute(attr)) return;
  el.removeAttribute(attr);
  el.style.removeProperty(heightVar);
}

export function resetHistory(): void {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  pending.clear();
  resize?.disconnect();
  resize = undefined;
  viewport = null;
  document.fonts?.removeEventListener('loadingdone', invalidateHeights);
  observer?.disconnect();
  observer = undefined;
  tracked.forEach(release);
  tracked.clear();
}

export function syncHistory(monitor: HTMLElement | null): void {
  if (!monitor || typeof IntersectionObserver === 'undefined' || !CSS.supports('content-visibility: auto')) {
    if (observer) resetHistory();
    return;
  }
  const blocks = monitor.querySelectorAll<HTMLElement>(selector);
  if (blocks.length < 32) {
    if (observer) resetHistory();
    return;
  }

  const nextDensity = document.documentElement.dataset.astraDensity;
  if (monitor !== viewport || density !== nextDensity) {
    resetHistory();
    viewport = monitor;
    density = nextDensity;
    document.fonts?.addEventListener('loadingdone', invalidateHeights);
    let width: number | undefined;
    resize = new ResizeObserver(([entry]) => {
      if (entry?.target !== viewport) return;
      if (width !== undefined && width !== entry.contentRect.width) invalidateHeights();
      width = entry.contentRect.width;
    });
    resize.observe(monitor);
  }
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      const el = entry.target as HTMLElement;
      if (!tracked.has(el)) continue;
      if (entry.isIntersecting) {
        pending.delete(el);
        release(el);
      } else if (entry.boundingClientRect.height > 0) {
        pending.add(el);
      }
    }
    if (pending.size && !frame) frame = requestAnimationFrame(prepareHistory);
  }, { rootMargin: '900px 0px', scrollMargin: '900px 0px' } as IntersectionObserverInit);

  const next = new Set<HTMLElement>();
  for (let i = 0; i < blocks.length - 4; i++) {
    const el = blocks[i];
    if (el.parentElement?.closest(selector)) continue;
    next.add(el);
    if (!tracked.has(el)) observer.observe(el);
  }
  for (const el of tracked) {
    if (next.has(el)) continue;
    pending.delete(el);
    observer.unobserve(el);
    release(el);
  }
  tracked = next;
}

// Bound initial work on a restored conversation. Batch style reads before
// writes and let newly visible messages leave the queue on every frame.
function prepareHistory(): void {
  frame = 0;
  if (document.fonts?.status === 'loading') {
    void document.fonts.ready.then(() => {
      if (!frame && pending.size) frame = requestAnimationFrame(prepareHistory);
    });
    return;
  }
  const heights = new Map<HTMLElement, number>();
  const deadline = performance.now() + 3;
  let count = 0;
  for (const el of pending) {
    if (count++ >= 96 || (count > 1 && performance.now() >= deadline)) break;
    pending.delete(el);
    if (!el.isConnected || el.hasAttribute(attr)) continue;
    const style = getComputedStyle(el);
    if (style.display !== 'block' && style.display !== 'flow-root') continue;
    // Containment establishes a formatting context. Keep blocks with
    // potentially collapsing margins out of it to preserve the scroll range.
    if (style.display === 'block' && el.firstElementChild && el.lastElementChild &&
        (getComputedStyle(el.firstElementChild).marginTop !== '0px' ||
         getComputedStyle(el.lastElementChild).marginBottom !== '0px')) continue;
    let height = parseFloat(style.height);
    if (style.boxSizing === 'border-box') {
      height -= parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
        + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
    }
    if (height > 0) heights.set(el, height);
  }
  heights.forEach((height, el) => {
    el.style.setProperty(heightVar, height + 'px');
    el.setAttribute(attr, '1');
  });
  if (pending.size) frame = requestAnimationFrame(prepareHistory);
}
