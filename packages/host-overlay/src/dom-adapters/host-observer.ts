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
  'adastra-host-override',
  'adastra-snap-toast',
]);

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
    for (let i = 0; i < record.addedNodes.length; i += 1) {
      if (!isOwnNode(record.addedNodes[i])) return true;
    }
    for (let i = 0; i < record.removedNodes.length; i += 1) {
      if (!isOwnNode(record.removedNodes[i])) return true;
    }
    return false;
  }
  return true;
}

export class HostDomObserver {
  private observer: MutationObserver | null = null;
  private rafId = 0;

  public start(onBatch: () => void): void {
    if (this.observer || !document.body) return;

    const scheduleBatch = (): void => {
      if (this.rafId) return;
      this.rafId = window.requestAnimationFrame(() => {
        this.rafId = 0;
        onBatch();
      });
    };

    this.observer = new MutationObserver((records) => {
      for (let i = 0; i < records.length; i += 1) {
        if (isRelevantMutation(records[i])) {
          scheduleBatch();
          return;
        }
      }
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'data-selected', 'aria-selected', 'aria-label', 'data-testid'],
    });
  }

  public stop(): void {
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
