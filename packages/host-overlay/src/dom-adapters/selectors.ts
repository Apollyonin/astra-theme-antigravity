import type { HomeStyleId } from '@ad-astra/design-tokens';

export function isObsidianPrismLive(): boolean {
  const root = document.documentElement;
  return root.hasAttribute('data-ag-cs-style') || root.hasAttribute('data-ag-prism')
    || Boolean(document.querySelector(
      '[data-ag-cs-home-sheet="1"], .ag-cs-home-panel-seat, .ag-cs-home-panel, [data-testid="ag-prism-dock-host"]'
    ));
}

export function resolveHomeStyle(preference?: HomeStyleId): HomeStyleId {
  return preference === 'obsidian-prism' && isObsidianPrismLive() ? 'obsidian-prism' : 'ad-astra';
}

export const HOST_SELECTORS = {
  titleBar: ['header', '[data-testid="title-bar"]', '.titlebar'],
  titleMenuBar: ['[data-testid="title-menu-bar"]'],
  auxTab: ['.agy-aux-tab'],
  sidebarSplit: ['[data-testid="sidebar-split"]'],
  sidebarNav: [
    'div[role="navigation"].bg-sidebar',
    'div[role="navigation"][aria-label="Sidebar"]',
  ],
  sidebarNavItems: ['[data-testid="sidebar-navigation-items"]'],
  newChatButton: ['a[data-testid="new-conversation-button"]'],
  settingsButton: ['button[data-testid="settings-button"]', '[data-testid="settings-button"]'],
  conversationList: ['[data-testid="conversation-list-sidebar"]'],
  conversationRow: ['div[data-testid="conversation-row-sidebar"]'],
  mainWorkspace: ['main', '[data-testid="conversation-navigator"]'],
  messageContent: [
    '[data-testid="user-message"]',
    '[data-quotable="true"]',
    '[data-testid="planner-response-text"]',
    '.markdown-body',
  ],
  thinkingBlock: ['[data-testid="thinking-block"]', '.astra-thinking-card'],
  codeBlock: ['.markdown-body pre', 'pre code'],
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

export function prismWallpaperActive(): boolean {
  return document.documentElement.matches(
    ':is([data-ag-prism-wallpaper="on"], [data-ag-wp-live="1"], [data-ag-wp-live="dark"]):not([data-ag-prism-wallpaper-hole="1"])'
  );
}
