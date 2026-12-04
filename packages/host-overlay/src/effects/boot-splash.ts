import type { PhasePreset } from '@ad-astra/design-tokens';
import { playRelaySound } from './audio';
import { isPrefersReducedMotion } from './canvas-fx';

const BOOT_SESSION_KEY = 'adastra-engine:booted:v3';
let bootTimers: number[] = [];
let enterTimer = 0;

function clearBootTimers(): void {
  while (bootTimers.length > 0) {
    const id = bootTimers.pop();
    if (id !== undefined) window.clearTimeout(id);
  }
}

function triggerStaggeredReveal(motion: boolean): void {
  if (!motion || isPrefersReducedMotion()) return;
  if (enterTimer) window.clearTimeout(enterTimer);
  document.documentElement.classList.add('adastra-entering');
  enterTimer = window.setTimeout(() => {
    document.documentElement.classList.remove('adastra-entering');
    enterTimer = 0;
  }, 520);
}

export function hasBootedInSession(): boolean {
  try {
    return sessionStorage.getItem(BOOT_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissBootSplash(immediate: boolean, motion: boolean): void {
  clearBootTimers();
  const root = document.getElementById('adastra-splash-root');
  if (!root) return;
  if (immediate || isPrefersReducedMotion()) {
    root.remove();
    return;
  }
  if (root.classList.contains('adastra-exiting')) return;
  root.classList.add('adastra-exiting');
  triggerStaggeredReveal(motion);
  bootTimers.push(
    window.setTimeout(() => {
      root.remove();
    }, 600)
  );
}

export function playBootSplash(preset: PhasePreset, soundEnabled: boolean, motion: boolean): void {
  if (!document.body) return;
  clearBootTimers();
  document.getElementById('adastra-splash-root')?.remove();
  try {
    sessionStorage.setItem(BOOT_SESSION_KEY, '1');
  } catch {
    // Ignore sessionStorage error
  }

  playRelaySound(soundEnabled, 'boot');

  const root = document.createElement('div');
  root.id = 'adastra-splash-root';
  root.className = 'notranslate';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Ad Astra Lone Trail Boot Sequence');
  root.innerHTML =
    '<div class="adastra-sp-bg"></div>' +
    '<div class="adastra-sp-arc" aria-hidden="true"></div>' +
    '<div class="adastra-sp-shutter top">' +
      '<span>RHINE LAB // PIONEER PROJECT</span>' +
      `<span>28.5729°N 80.6490°W // ${preset.code}</span>` +
    '</div>' +
    '<div class="adastra-sp-shutter bot">' +
      '<span>PER ASPERA AD ASTRA</span>' +
      '<button type="button" class="adastra-sp-skip">[ SKIP // ESC ]</button>' +
    '</div>' +
    '<div class="adastra-sp-center">' +
      '<svg class="adastra-sp-svg" viewBox="0 0 200 200" fill="none" aria-hidden="true">' +
        '<circle class="adastra-sp-draw" cx="100" cy="100" r="88" stroke="currentColor" stroke-opacity="0.24" stroke-width="1" stroke-dasharray="4 6"/>' +
        '<circle class="adastra-sp-draw" cx="100" cy="100" r="68" stroke="currentColor" stroke-opacity="0.45" stroke-width="1"/>' +
        '<circle class="adastra-sp-draw" cx="100" cy="100" r="48" stroke="currentColor" stroke-opacity="0.28" stroke-width="0.9" stroke-dasharray="2 5"/>' +
        '<ellipse class="adastra-sp-draw" cx="100" cy="100" rx="84" ry="30" transform="rotate(-24 100 100)" stroke="#b93a32" stroke-width="1.8"/>' +
        '<ellipse class="adastra-sp-draw" cx="100" cy="100" rx="74" ry="24" transform="rotate(28 100 100)" stroke="#74b8ae" stroke-width="1.2"/>' +
        '<path d="M75 108c-6.6 0-12-5.4-12-12s5.4-12 12-12c8.4 0 14.4 8.4 20 12 5.6 3.6 11.6 12 20 12 6.6 0 12-5.4 12-12s-5.4-12-12-12c-8.4 0-14.4 8.4-20 12-5.6 3.6-11.6 12-20 12z" stroke="#16181c" stroke-width="2.6" stroke-linecap="round"/>' +
        '<circle cx="171" cy="68" r="4" fill="#e59a38"/>' +
      '</svg>' +
      '<div class="adastra-sp-kicker">ARKNIGHTS // LONE TRAIL DESIGN SYSTEM</div>' +
      '<div class="adastra-sp-title">Ad Astra</div>' +
      '<div class="adastra-sp-sub">LONE TRAIL · 孤星</div>' +
      '<div class="adastra-sp-stripe"></div>' +
      `<div class="adastra-sp-epigraph">「${preset.epigraph}」</div>` +
      '<div class="adastra-sp-countdown"><span>LAUNCH SEQUENCE</span><strong id="adastra-sp-t">T-03</strong></div>' +
    '</div>';

  root.addEventListener('click', () => dismissBootSplash(false, motion));
  root.querySelector('.adastra-sp-skip')?.addEventListener('click', (e) => {
    e.stopPropagation();
    dismissBootSplash(false, motion);
  });

  document.body.appendChild(root);

  const tEl = root.querySelector('#adastra-sp-t');
  if (isPrefersReducedMotion()) {
    if (tEl) tEl.textContent = 'LIFTOFF';
    bootTimers.push(window.setTimeout(() => dismissBootSplash(true, motion), 320));
    return;
  }

  bootTimers.push(window.setTimeout(() => { if (tEl) tEl.textContent = 'T-02'; }, 520));
  bootTimers.push(window.setTimeout(() => { if (tEl) tEl.textContent = 'T-01'; }, 1040));
  bootTimers.push(window.setTimeout(() => { if (tEl) tEl.textContent = 'LIFTOFF'; }, 1560));
  bootTimers.push(window.setTimeout(() => dismissBootSplash(false, motion), 2380));
}
