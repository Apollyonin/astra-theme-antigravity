import type { PhasePreset } from '@ad-astra/design-tokens';
import { HOST_SELECTORS, hasAny, queryFirst } from './selectors';

interface ElectronNativeOverlayApi {
  setTitleBarOverlay?: (opts: { color: string; symbolColor: string; height?: number }) => unknown;
  customWindowControls?: boolean;
}

let lastTitleBarKey = '';

export function getTitleMenuBar(): HTMLElement | null {
  return queryFirst(HOST_SELECTORS.titleMenuBar);
}

export function getSidebarNav(): HTMLElement | null {
  return queryFirst(HOST_SELECTORS.sidebarNav);
}

const PLUGINS_HEADING_RX = /^(plugins|插件|已安装插件|plugin\s*hub)$/i;
const PLUGINS_HEADING_OR_OPT_RX = /^(plugins|插件|已安装插件|plugin\s*hub|more\s*options|plugins\s*options|options\s*for|更多选项)$/i;

function isSafePluginsSection(el: HTMLElement, rootNav: HTMLElement): boolean {
  if (el === rootNav || el === document.body || el === document.documentElement) {
    return false;
  }
  if (el.closest('[data-testid="conversation-list-sidebar"]')) {
    return false;
  }
  if (
    el.querySelector(
      '[data-testid="conversation-list-sidebar"], div[data-testid="conversation-row-sidebar"], [data-testid="sidebar-navigation-items"], a[data-testid="new-conversation-button"], [data-testid="settings-button"]'
    )
  ) {
    return false;
  }

  const actions = el.querySelectorAll('a, button, [role="button"]');
  for (let i = 0; i < actions.length; i += 1) {
    const act = actions[i];
    if (!(act instanceof HTMLElement)) continue;
    if (act.getAttribute('aria-haspopup') === 'menu') continue;
    const text = (act.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (!PLUGINS_HEADING_OR_OPT_RX.test(text)) {
      return true;
    }
  }
  return false;
}

export function findSidebarPluginsSection(nav?: HTMLElement | null): HTMLElement | null {
  const rootNav = nav || getSidebarNav();
  if (!rootNav) return null;

  // Pass A: Explicit sidebar plugin container testids
  const explicitMatches = rootNav.querySelectorAll(
    '[data-testid*="sidebar-plugin"], [data-testid*="plugin-section"], [data-testid*="plugins-section"], [data-testid*="plugin-hub"]'
  );
  for (let i = 0; i < explicitMatches.length; i += 1) {
    const el = explicitMatches[i];
    if (el instanceof HTMLElement && isSafePluginsSection(el, rootNav)) {
      return el;
    }
  }

  // Pass B: Leaf-like "Plugins" / "插件" section header inside sidebar (Antigravity 2.39.0)
  const headingCandidates = rootNav.querySelectorAll('h2, h3, span, div, p, button');
  for (let i = 0; i < headingCandidates.length; i += 1) {
    const node = headingCandidates[i];
    if (!(node instanceof HTMLElement)) continue;
    if (node.children.length > 2) continue;
    if (node.closest('[data-testid="sidebar-navigation-items"], [data-testid="conversation-list-sidebar"]')) {
      continue;
    }
    const txt = (node.textContent || '').replace(/\s+/g, ' ').trim();
    if (!PLUGINS_HEADING_RX.test(txt)) continue;

    let cur: HTMLElement | null = node.parentElement;
    let best: HTMLElement | null = null;
    while (cur && cur !== rootNav && cur !== document.body && cur !== document.documentElement) {
      if (
        cur.querySelector(
          '[data-testid="conversation-list-sidebar"], div[data-testid="conversation-row-sidebar"], [data-testid="sidebar-navigation-items"], a[data-testid="new-conversation-button"], [data-testid="settings-button"]'
        )
      ) {
        break;
      }
      if (isSafePluginsSection(cur, rootNav)) {
        best = cur;
      }
      cur = cur.parentElement;
    }
    if (best) return best;
  }

  return null;
}

export function getMainWorkspace(): HTMLElement | null {
  const directMain = document.querySelector('main');
  if (directMain instanceof HTMLElement) return directMain;

  const taggedBezel = document.querySelector('[data-astra-module="crt-bezel"]');
  if (taggedBezel instanceof HTMLElement) return taggedBezel;

  const split = queryFirst(HOST_SELECTORS.sidebarSplit);
  const nav = getSidebarNav();
  if (split) {
    let best: HTMLElement | null = null;
    let bestWidth = 0;
    for (let i = 0; i < split.children.length; i += 1) {
      const child = split.children[i];
      if (!(child instanceof HTMLElement)) continue;
      if (nav && (child === nav || child.contains(nav))) continue;
      const w = child.getBoundingClientRect().width;
      if (w > 200 && w > bestWidth) {
        best = child;
        bestWidth = w;
      }
    }
    if (best) return best;
  }

  const taggedMonitor = document.querySelector('[data-astra-module="crt-monitor"]');
  if (taggedMonitor instanceof HTMLElement) return taggedMonitor;

  const composer = queryFirst(HOST_SELECTORS.composerRoot);
  return composer?.parentElement ?? null;
}

/**
 * O(1) message presence check with ZERO forced layout/style reflow (no offsetParent or getComputedStyle).
 */
export function hasRenderedMessages(): boolean {
  const main = getMainWorkspace();
  if (!main) return false;
  for (const sel of HOST_SELECTORS.messageContent) {
    try {
      if (main.querySelector(sel) !== null) {
        return true;
      }
    } catch {
      // Ignore invalid selector
    }
  }
  return false;
}

export function detectHostStreaming(): boolean {
  const composer = queryFirst(HOST_SELECTORS.composerRoot);
  if (!composer) return false;
  return hasAny(HOST_SELECTORS.streamingStopButton, composer);
}

export function resetTitleBarCache(): void {
  lastTitleBarKey = '';
}

export function syncNativeTitleBarOverlay(enabled: boolean, preset: PhasePreset): void {
  if (!enabled) return;
  const win = window as unknown as { electronNative?: ElectronNativeOverlayApi };
  const api = win.electronNative;
  if (!api || typeof api.setTitleBarOverlay !== 'function') return;
  if (api.customWindowControls === true) return;

  const titlebarShell = document.querySelector('[data-astra-module="titlebar-shell"]');
  const color = titlebarShell instanceof HTMLElement ? preset.palette.side : preset.palette.bg;
  const symbolColor = preset.palette.ink;

  let height: number | undefined;
  if (titlebarShell instanceof HTMLElement) {
    const rect = titlebarShell.getBoundingClientRect();
    if (rect.height >= 24 && rect.height <= 64) {
      height = Math.max(20, Math.min(64, Math.round(rect.height) - 1));
    }
  } else {
    const floatingRef =
      document.querySelector('[data-astra-module="topbar-pill-left"]') ||
      document.querySelector('[data-astra-module="window-controls"]');
    if (floatingRef instanceof HTMLElement) {
      const rect = floatingRef.getBoundingClientRect();
      if (rect.height >= 24 && rect.height <= 64) {
        height = Math.max(30, Math.min(48, Math.round(rect.height)));
      }
    }
  }

  const key = `${preset.id}:${color}:${symbolColor}:${height ?? ''}`;
  if (key === lastTitleBarKey) return;
  lastTitleBarKey = key;

  try {
    void api.setTitleBarOverlay(height !== undefined ? { color, symbolColor, height } : { color, symbolColor });
  } catch {
    // Silent degradation
  }
}
