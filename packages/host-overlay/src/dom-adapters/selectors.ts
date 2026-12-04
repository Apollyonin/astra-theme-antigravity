export const HOST_SELECTORS = {
  titleMenuBar: ['[data-testid="title-menu-bar"]'],
  sidebarNav: [
    'div[role="navigation"].bg-sidebar',
    'div[role="navigation"][aria-label="Sidebar"]',
  ],
  mainWorkspace: ['main'],
  messageContent: [
    '[data-quotable="true"]',
    '[data-testid="planner-response-text"]',
    '.markdown-body',
  ],
  composerRoot: ['.surface-composer'],
  streamingStopButton: [
    'button[aria-label*="Stop"]',
    'button[aria-label*="停止"]',
    'button[data-testid="input-stop-button"]',
  ],
} as const;

export function queryFirst(selectors: readonly string[], root: ParentNode = document): HTMLElement | null {
  for (const sel of selectors) {
    try {
      const el = root.querySelector(sel);
      if (el instanceof HTMLElement) return el;
    } catch {
      // Ignore invalid selector in host environment
    }
  }
  return null;
}

export function hasAny(selectors: readonly string[], root: ParentNode = document): boolean {
  return queryFirst(selectors, root) !== null;
}
