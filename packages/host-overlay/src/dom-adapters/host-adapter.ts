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
