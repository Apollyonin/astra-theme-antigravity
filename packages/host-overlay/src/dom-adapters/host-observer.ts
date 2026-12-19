import { getSidebarNav } from './host-adapter';
import { hasDetachedCrtMonitor } from './host-tagger';

const AD_ASTRA_OWN_IDS = new Set([
  'adastra-topbar-drag-strip',
  'adastra-stage-layer',
  'adastra-prism-filters',
  'adastra-prism-dock-compat',
  'adastra-pulse-compat',
  'adastra-pulse-usage-compat',
  'adastra-capsule-compat',
  'adastra-topbar-badge-host',
  'adastra-command-deck-host',
  'adastra-utility-pod-host',
  'adastra-sidebar-crest',
  'adastra-deck-brand',
  'adastra-cinema-ribbon',
  'adastra-empty-hero',
  'adastra-home-mission-bar',
  'adastra-home-frame',
  'adastra-home-footer',
  'adastra-home-clearance',
  'adastra-home-cli',
  'adastra-phase-wave',
  'adastra-splash-root',
  'adastra-login-hud-host',
  'adastra-login-curtain',
  'adastra-crt-wipe',
  'adastra-host-override',
  'adastra-snap-toast',
]);

const THROTTLE_IDLE_MS = 180;
const THROTTLE_STREAMING_MS = 420;
const THROTTLE_INTERACTING_MS = 280;
const SIDEBAR_THROTTLE_MS = 150;

const PRISM_ID_PREFIX_RX = /^(?:ag-prism-|ag-cs-|ag-codex-)/i;
const PRISM_CLASS_PREFIX_RX = /(?:^|\s)(?:ag-cs-|ag-prism-|ag-pp-)/;
const IGNORED_ATTR_PREFIX_RX = /^data-(?:astra|ag|dock|op)-/;

function isOwnNode(node: Node | null): boolean {
  let cur: Node | null = node;
  while (cur) {
    if (cur instanceof Element) {
      if (cur.id && (AD_ASTRA_OWN_IDS.has(cur.id) || PRISM_ID_PREFIX_RX.test(cur.id))) {
        return true;
      }
      if (cur.getAttribute('data-ag-owned') === '1' || cur.hasAttribute('data-ag-prism-cg-owned')) {
        return true;
      }
      const cls = cur.getAttribute('class');
      if (cls && PRISM_CLASS_PREFIX_RX.test(cls)) {
        return true;
      }
    }
    cur = cur.parentNode;
  }
  return false;
}

function isRelevantMutation(record: MutationRecord): boolean {
  if (record.attributeName === 'data-ag-cs-home-sheet') return true;
  if (isOwnNode(record.target)) return false;
  if (record.type === 'attributes' && record.attributeName && IGNORED_ATTR_PREFIX_RX.test(record.attributeName)) {
    return false;
  }
  if (record.type === 'childList') {
    const targetEl = record.target instanceof Element ? record.target : record.target.parentElement;
    if (
      targetEl &&
      typeof targetEl.closest === 'function' &&
      targetEl.closest('[data-testid="planner-response-text"], .markdown-body')
    ) {
      return false;
    }
    const addedLen = Math.min(record.addedNodes.length, 8);
    for (let i = 0; i < addedLen; i += 1) {
      if (!isOwnNode(record.addedNodes[i])) return true;
    }
    const removedLen = Math.min(record.removedNodes.length, 8);
    for (let i = 0; i < removedLen; i += 1) {
      if (!isOwnNode(record.removedNodes[i])) return true;
    }
    return false;
  }
  return true;
}

function isRelevantSidebarMutation(record: MutationRecord): boolean {
  if (isOwnNode(record.target)) return false;
  if (record.type === 'attributes') {
    if (record.attributeName && IGNORED_ATTR_PREFIX_RX.test(record.attributeName)) {
      return false;
    }
    const targetEl = record.target instanceof Element ? record.target : record.target.parentElement;
    if (
      targetEl &&
      typeof targetEl.closest === 'function' &&
      targetEl.closest('.agy-row-actions')
    ) {
      return false;
    }
    return true;
  }
  const addedLen = Math.min(record.addedNodes.length, 8);
  for (let i = 0; i < addedLen; i += 1) {
    if (!isOwnNode(record.addedNodes[i])) return true;
  }
  const removedLen = Math.min(record.removedNodes.length, 8);
  for (let i = 0; i < removedLen; i += 1) {
    if (!isOwnNode(record.removedNodes[i])) return true;
  }
  return false;
}

export class HostDomObserver {
  private prismObserver: MutationObserver | null = null;
  private observer: MutationObserver | null = null;
  private sidebarObserver: MutationObserver | null = null;
  private observedNav: HTMLElement | null = null;
  private timerId = 0;
  private rafId = 0;
  private lastRunTs = 0;
  private sidebarTimerId = 0;
  private sidebarRafId = 0;
  private lastSidebarTs = 0;
  private onSidebarStatusCb: (() => void) | null = null;
  private onBatchCb: (() => void) | null = null;
  private pendingWhileHidden = false;

  public flushPendingIfVisible(): void {
    if (document.hidden || !this.pendingWhileHidden) return;
    this.pendingWhileHidden = false;
    this.lastRunTs = Date.now();
    this.onBatchCb?.();
    this.onSidebarStatusCb?.();
    this.attachSidebarObserver();
  }

  private attachSidebarObserver(): void {
    const nav = getSidebarNav();
    if (!nav || !this.onSidebarStatusCb) {
      if (this.sidebarObserver) {
        this.sidebarObserver.disconnect();
        this.sidebarObserver = null;
      }
      this.observedNav = null;
      return;
    }
    if (nav === this.observedNav && this.sidebarObserver) return;

    if (this.sidebarObserver) {
      this.sidebarObserver.disconnect();
      this.sidebarObserver = null;
    }
    this.observedNav = nav;

    const flushSidebar = (): void => {
      this.sidebarTimerId = 0;
      if (this.sidebarRafId) return;
      this.sidebarRafId = window.requestAnimationFrame(() => {
        this.sidebarRafId = 0;
        this.lastSidebarTs = Date.now();
        this.onSidebarStatusCb?.();
      });
    };

    const scheduleSidebar = (): void => {
      if (document.hidden) {
        this.pendingWhileHidden = true;
        return;
      }
      if (this.sidebarTimerId || this.sidebarRafId) return;
      const elapsed = Date.now() - this.lastSidebarTs;
      const delay = elapsed >= SIDEBAR_THROTTLE_MS ? 16 : SIDEBAR_THROTTLE_MS - elapsed;
      this.sidebarTimerId = window.setTimeout(flushSidebar, delay);
    };

    this.sidebarObserver = new MutationObserver((records) => {
      const limit = Math.min(records.length, 24);
      for (let i = 0; i < limit; i += 1) {
        if (isRelevantSidebarMutation(records[i])) {
          scheduleSidebar();
          return;
        }
      }
    });

    this.sidebarObserver.observe(nav, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'aria-label', 'title', 'data-status', 'data-state'],
    });
  }

  public start(
    onBatch: () => void,
    onUrgentViewSwitch?: () => boolean,
    onSidebarStatus?: () => void,
    onPrismChange?: () => void
  ): void {
    this.onBatchCb = onBatch;
    this.onSidebarStatusCb = onSidebarStatus ?? null;
    this.attachSidebarObserver();
    if (this.observer || !document.body) return;

    if (onPrismChange) {
      this.prismObserver = new MutationObserver(onPrismChange);
      this.prismObserver.observe(document.documentElement, {
        attributeFilter: [
          'data-ag-cs-style', 'data-ag-prism', 'data-ag-prism-wallpaper', 'data-ag-wp-live',
          'data-ag-cs-layout', 'data-ag-cs-home', 'data-ag-cs-sidebar', 'data-ag-cs-home-layout', 'data-ag-prism-wallpaper-hole',
        ],
      });
    }

    const flush = (): void => {
      this.timerId = 0;
      if (document.hidden) {
        this.pendingWhileHidden = true;
        return;
      }
      if (this.rafId) return;
      this.rafId = window.requestAnimationFrame(() => {
        this.rafId = 0;
        this.lastRunTs = Date.now();
        onBatch();
        this.attachSidebarObserver();
      });
    };

    const scheduleBatch = (): void => {
      if (document.hidden) {
        this.pendingWhileHidden = true;
        return;
      }
      if (this.timerId || this.rafId) return;
      const docEl = document.documentElement;
      const throttle =
        docEl.getAttribute('data-astra-streaming') === '1'
          ? THROTTLE_STREAMING_MS
          : docEl.classList.contains('adastra-interacting')
            ? THROTTLE_INTERACTING_MS
            : THROTTLE_IDLE_MS;
      const elapsed = Date.now() - this.lastRunTs;
      const delay = elapsed >= throttle ? 24 : throttle - elapsed;
      this.timerId = window.setTimeout(flush, delay);
    };

    this.observer = new MutationObserver((records) => {
      if (document.hidden) {
        this.pendingWhileHidden = true;
        return;
      }
      const activeView = document.documentElement.getAttribute('data-astra-view');
      const needsUrgentCrtRetag = activeView !== 'login' && activeView !== 'loading' && hasDetachedCrtMonitor();
      if ((activeView === 'login' || activeView === 'loading' || needsUrgentCrtRetag) && onUrgentViewSwitch) {
        if (onUrgentViewSwitch()) {
          if (this.timerId) {
            window.clearTimeout(this.timerId);
            this.timerId = 0;
          }
          if (this.rafId) {
            window.cancelAnimationFrame(this.rafId);
            this.rafId = 0;
          }
          this.attachSidebarObserver();
          this.lastRunTs = Date.now();
          return;
        }
      }
      // Check at most the first 24 records per batch to stay O(1) on giant conversation mounts
      const limit = Math.min(records.length, 24);
      for (let i = 0; i < limit; i += 1) {
        if (isRelevantMutation(records[i])) {
          scheduleBatch();
          return;
        }
      }
    });

    // Never watch `class` or `aria-label` across the entire document.body subtree —
    // scrolling/hovering/streaming inside long conversations mutates classes continuously.
    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-selected', 'aria-selected', 'data-testid', 'data-ag-cs-home-sheet', 'data-has-browser-hole', 'data-has-drawer-browser-hole'],
    });
  }

  public stop(): void {
    this.prismObserver?.disconnect();
    this.prismObserver = null;
    if (this.timerId) {
      window.clearTimeout(this.timerId);
      this.timerId = 0;
    }
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.sidebarTimerId) {
      window.clearTimeout(this.sidebarTimerId);
      this.sidebarTimerId = 0;
    }
    if (this.sidebarRafId) {
      window.cancelAnimationFrame(this.sidebarRafId);
      this.sidebarRafId = 0;
    }
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (this.sidebarObserver) {
      this.sidebarObserver.disconnect();
      this.sidebarObserver = null;
    }
    this.observedNav = null;
    this.onSidebarStatusCb = null;
  }
}
