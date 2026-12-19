import type { PhasePreset } from '@ad-astra/design-tokens';
import { isPrefersReducedMotion } from './canvas-fx';
import { resolvePhaseWaveFamily } from './shockwave';

export type CrtTransitionKind = 'chat' | 'subview' | 'settings';

let transitionTimer = 0;
let trackingFrame = 0;
let lastTriggerTs = 0;

export function clearCrtTransition(): void {
  cancelAnimationFrame(trackingFrame);
  trackingFrame = 0;
  if (transitionTimer) {
    window.clearTimeout(transitionTimer);
    transitionTimer = 0;
  }
  document.getElementById('adastra-crt-wipe')?.remove();
}

export function playCrtViewTransition(
  enabled: boolean,
  motion: boolean,
  kind: CrtTransitionKind = 'chat',
  preset?: PhasePreset
): void {
  if (
    !enabled ||
    !motion ||
    isPrefersReducedMotion() ||
    !document.body ||
    document.documentElement.classList.contains('adastra-booting')
  ) {
    clearCrtTransition();
    return;
  }

  const now = Date.now();
  const active = document.getElementById('adastra-crt-wipe');
  if (active && now - lastTriggerTs < (active.dataset.kind === kind ? 230 : 75)) {
    return;
  }
  lastTriggerTs = now;

  clearCrtTransition();

  const family = resolvePhaseWaveFamily(preset?.id);
  const tagMapByFamily: Record<'orbital' | 'survey' | 'crt', Record<CrtTransitionKind, string>> = {
    orbital: {
      chat: 'CRT-01 // LOAD SESSION',
      subview: 'CRT-01 // MODULE SYNC',
      settings: 'SYS // CONFIG BAY',
    },
    survey: {
      chat: 'SURVEY // DOSSIER LOAD',
      subview: 'SURVEY // SECTOR SWITCH',
      settings: 'SYS // LAB CONFIG',
    },
    crt: {
      chat: '525i // ARCHIVE TAPE',
      subview: '525i // CHANNEL SYNC',
      settings: 'CRT // SERVICE MENU',
    },
  };
  const tagMap = tagMapByFamily[family];

  const wipe = document.createElement('div');
  wipe.id = 'adastra-crt-wipe';
  wipe.className = 'notranslate';
  wipe.setAttribute('role', 'presentation');
  wipe.setAttribute('aria-hidden', 'true');
  wipe.setAttribute('data-kind', kind);
  wipe.setAttribute('data-family', family);
  if (preset?.id) {
    wipe.setAttribute('data-preset', preset.id);
  }
  wipe.innerHTML =
    '<div class="adastra-crt-raster"></div>' +
    '<div class="adastra-crt-beam-down"></div>' +
    '<div class="adastra-crt-beam-up"></div>' +
    `<div class="adastra-crt-tag">${tagMap[kind]}</div>`;

  if (kind === 'settings') {
    wipe.style.cssText = 'inset:0;--crt-h:100vh';
  } else {
    // The capture-phase click still sees the outgoing split. Follow the live
    // pane during the wipe, including position-only moves and DOM replacement.
    let monitor: HTMLElement | null = null;
    let previous: DOMRect | undefined;
    wipe.style.visibility = 'hidden';
    const followPane = () => {
      if (!wipe.isConnected) return;
      if (!monitor?.isConnected || monitor.dataset.astraModule !== 'crt-monitor') {
        monitor = document.querySelector<HTMLElement>('[data-astra-module="crt-monitor"]');
      }
      const r = monitor?.getBoundingClientRect();
      if (!r || !r.width || !r.height) {
        if (previous) wipe.style.visibility = 'hidden';
        previous = undefined;
      } else if (!previous || r.left !== previous.left || r.top !== previous.top ||
                 r.width !== previous.width || r.height !== previous.height) {
        wipe.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;` +
          `border-radius:var(--astra-radius-lg, 18px);--crt-h:${r.height}px`;
        previous = r;
      }
      trackingFrame = requestAnimationFrame(followPane);
    };
    trackingFrame = requestAnimationFrame(followPane);
  }
  document.body.appendChild(wipe);

  wipe.querySelector('.adastra-crt-tag')?.addEventListener('animationend', () => {
    if (wipe.isConnected) clearCrtTransition();
  }, { once: true });
  // Fallback for hosts that suppress CSS animations.
  transitionTimer = window.setTimeout(clearCrtTransition, 1200);
}
