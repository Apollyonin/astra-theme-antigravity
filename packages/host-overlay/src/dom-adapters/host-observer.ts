const AD_ASTRA_OWN_IDS = new Set([
  'adastra-stage-layer',
  'adastra-topbar-badge-host',
  'adastra-command-deck-host',
  'adastra-utility-pod-host',
  'adastra-sidebar-crest',
  'adastra-deck-brand',
  'adastra-cinema-ribbon',
  'adastra-empty-hero',
  'adastra-phase-wave',
  'adastra-splash-root',
  'adastra-login-hud-host',
  'adastra-login-curtain',
  'adastra-crt-wipe',
  'adastra-host-override',
  'adastra-snap-toast',
]);

const THROTTLE_IDLE_MS = 160;
const THROTTLE_STREAMING_MS = 280;

function isOwnNode(node: Node | null): boolean {
  let cur: Node | null = node;
  while (cur) {
    if (cur instanceof Element && cur.id && AD_ASTRA_OWN_IDS.has(cur.id)) {
      return true;
    }
    cur = cur.parentNode;
  }
  return false;
}

function isRelevantMutation(record: MutationRecord): boolean {
  if (isOwnNode(record.target)) return false;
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

export class HostDomObserver {
  private observer: MutationObserver | null = null;
  private timerId = 0;
  private rafId = 0;
  private lastRunTs = 0;

  public start(onBatch: () => void, onUrgentViewSwitch?: () => boolean): void {
    if (this.observer || !document.body) return;

    const flush = (): void => {
      this.timerId = 0;
      if (this.rafId) return;
      this.rafId = window.requestAnimationFrame(() => {
        this.rafId = 0;
        this.lastRunTs = Date.now();
        onBatch();
      });
    };

    const scheduleBatch = (): void => {
      if (this.timerId || this.rafId) return;
      const throttle =
        document.documentElement.getAttribute('data-astra-streaming') === '1'
          ? THROTTLE_STREAMING_MS
          : THROTTLE_IDLE_MS;
      const elapsed = Date.now() - this.lastRunTs;
      const delay = elapsed >= throttle ? 24 : throttle - elapsed;
      this.timerId = window.setTimeout(flush, delay);
    };

    this.observer = new MutationObserver((records) => {
      const activeView = document.documentElement.getAttribute('data-astra-view');
      if ((activeView === 'login' || activeView === 'loading') && onUrgentViewSwitch) {
        if (onUrgentViewSwitch()) {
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
      attributeFilter: ['data-selected', 'aria-selected', 'data-testid'],
    });
  }

  public stop(): void {
    if (this.timerId) {
      window.clearTimeout(this.timerId);
      this.timerId = 0;
    }
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }
}
