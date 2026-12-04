import { isPrefersReducedMotion } from './canvas-fx';

export type CrtTransitionKind = 'chat' | 'subview' | 'settings';

let transitionTimer = 0;
let lastTriggerTs = 0;
let lastTriggerKind: CrtTransitionKind | '' = '';

export function clearCrtTransition(): void {
  if (transitionTimer) {
    window.clearTimeout(transitionTimer);
    transitionTimer = 0;
  }
  document.getElementById('adastra-crt-wipe')?.remove();
}

export function playCrtViewTransition(
  enabled: boolean,
  motion: boolean,
  kind: CrtTransitionKind = 'chat'
): void {
  if (
    !enabled ||
    !motion ||
    isPrefersReducedMotion() ||
    !document.body ||
    document.documentElement.classList.contains('adastra-booting')
  ) {
    return;
  }

  const now = Date.now();
  if (now - lastTriggerTs < 180 && kind === lastTriggerKind) {
    return;
  }
  lastTriggerTs = now;
  lastTriggerKind = kind;

  clearCrtTransition();

  let left = 0;
  let top = 0;
  let width = window.innerWidth || 1280;
  let height = window.innerHeight || 720;
  let radius = '0px';

  if (kind !== 'settings') {
    const monitor = document.querySelector('[data-astra-module="crt-monitor"]');
    if (monitor instanceof HTMLElement) {
      const r = monitor.getBoundingClientRect();
      if (r.width > 160 && r.height > 160) {
        left = Math.round(r.left);
        top = Math.round(r.top);
        width = Math.round(r.width);
        height = Math.round(r.height);
        radius = 'var(--astra-radius-lg, 18px)';
      }
    }
  }

  const tagMap: Record<CrtTransitionKind, string> = {
    chat: 'CRT-01 // LOAD SESSION',
    subview: 'CRT-01 // MODULE SYNC',
    settings: 'SYS // CONFIG BAY',
  };

  const wipe = document.createElement('div');
  wipe.id = 'adastra-crt-wipe';
  wipe.className = 'notranslate';
  wipe.setAttribute('role', 'presentation');
  wipe.setAttribute('aria-hidden', 'true');
  wipe.setAttribute('data-kind', kind);
  wipe.style.cssText = [
    `left:${left}px`,
    `top:${top}px`,
    `width:${width}px`,
    `height:${height}px`,
    `border-radius:${radius}`,
    `--crt-h:${height}px`,
  ].join(';');
  wipe.innerHTML =
    '<div class="adastra-crt-raster"></div>' +
    '<div class="adastra-crt-beam-down"></div>' +
    '<div class="adastra-crt-beam-up"></div>' +
    `<div class="adastra-crt-tag">${tagMap[kind]}</div>`;

  document.body.appendChild(wipe);

  transitionTimer = window.setTimeout(() => {
    wipe.remove();
    transitionTimer = 0;
  }, 440);
}
