import type { PhasePreset } from '@ad-astra/design-tokens';
import { HOST_SELECTORS, hasAny, queryFirst } from './selectors';

interface ElectronNativeOverlayApi {
  setTitleBarOverlay?: (opts: { color: string; symbolColor: string }) => unknown;
}

let lastTitleBarKey = '';

export function getTitleMenuBar(): HTMLElement | null {
  return queryFirst(HOST_SELECTORS.titleMenuBar);
}

export function getSidebarNav(): HTMLElement | null {
  return queryFirst(HOST_SELECTORS.sidebarNav);
}

export function getMainWorkspace(): HTMLElement | null {
  return queryFirst(HOST_SELECTORS.mainWorkspace);
}

export function hasRenderedMessages(): boolean {
  const main = getMainWorkspace();
  if (!main) return false;
  return hasAny(HOST_SELECTORS.messageContent, main);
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

  const pair = preset.titlebar;
  const key = `${preset.id}:${pair[0]}:${pair[1]}`;
  if (key === lastTitleBarKey) return;
  lastTitleBarKey = key;

  try {
    void api.setTitleBarOverlay({ color: pair[0], symbolColor: pair[1] });
  } catch {
    // Silent degradation
  }
}
