import type { PhasePreset } from '@ad-astra/design-tokens';
import {
  IDENTITY_HEADER_SVG,
  RHINE_CORNER_WORDMARK_SVG,
  SYSTEM_READ_RETICLE_SVG,
  WELCOME_LOCKUP_SVG,
} from '../assets/vector-typography';
import { playRelaySound } from './audio';
import { isPrefersReducedMotion } from './canvas-fx';

const BOOT_SESSION_KEY = 'adastra-engine:booted:v36';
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
  }, 560);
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
  document.documentElement.classList.remove('adastra-booting');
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
    }, 450)
  );
}

export function playBootSplash(preset: PhasePreset, soundEnabled: boolean, motion: boolean): void {
  if (!document.body) return;
  clearBootTimers();
  document.getElementById('adastra-splash-root')?.remove();
  document.documentElement.classList.add('adastra-booting');
  try {
    sessionStorage.setItem(BOOT_SESSION_KEY, '1');
  } catch {
    // Ignore sessionStorage error
  }

  playRelaySound(soundEnabled, 'boot');

  const isDark = preset.polarity === 'dark';
  const hexBlock =
    'A4 7F 09 C2 E1 38 B0\n19 D4 88 4C 7A F0 2B\n6E 31 A9 05 C8 9D 44\nB2 80 1F 63 D7 5A 91';

  const root = document.createElement('div');
  root.id = 'adastra-splash-root';
  root.className = `notranslate rhine-boot ${isDark ? 'polarity-dark' : 'polarity-light'}`;
  root.setAttribute('data-beat', '1');
  root.setAttribute('data-preset', preset.id);
  root.setAttribute('role', 'presentation');
  root.setAttribute('aria-label', 'Ad Astra Rhine OS Boot Sequence');

  root.innerHTML =
    '<div class="rh-bg"></div>' +
    '<div class="rh-sheen"></div>' +
    '<div class="rh-frames" aria-hidden="true">' +
      '<div class="rh-col rh-col-left"></div>' +
      '<div class="rh-col rh-col-r1"></div>' +
      '<div class="rh-col rh-col-r2"></div>' +
      `<pre class="rh-hex">${hexBlock}</pre>` +
    '</div>' +
    '<div class="rh-top-hud">' +
      `<div class="rh-brand-corner">${RHINE_CORNER_WORDMARK_SVG}</div>` +
      '<button type="button" class="adastra-sp-skip">[ SKIP // ESC ]</button>' +
    '</div>' +
    '<div class="rh-stage">' +
      /* Beat 1: Identity Verification (0ms -> 1850ms) */
      '<div class="rh-beat rh-beat-1">' +
        '<div class="rh-beat1-reticle" aria-hidden="true"></div>' +
        '<div class="rh-beat1-scan" aria-hidden="true"></div>' +
        IDENTITY_HEADER_SVG +
        '<div class="rh-beat1-telemetry">' +
          '<span class="rh-id-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>' +
          '<span class="rh-id-status" id="adastra-sp-id-status">AUTH HANDSHAKE // VERIFYING</span>' +
          '<span class="rh-id-bar" aria-hidden="true"><i class="rh-id-bar-fill"></i></span>' +
          `<span>${preset.code}</span>` +
        '</div>' +
        `<div class="rh-epigraph">「${preset.epigraph}」</div>` +
      '</div>' +
      /* Beat 2: Orbital Reticle System Read (1850ms -> 3850ms) */
      '<div class="rh-beat rh-beat-2">' +
        SYSTEM_READ_RETICLE_SVG +
        '<div class="rh-orbital-telemetry">' +
          '<span>ORBITAL SYNC // 360° TELEMETRY</span>' +
          `<span>PHASE :: ${preset.code}</span>` +
        '</div>' +
      '</div>' +
      /* Beat 3: Welcome To Inverted Plate (3850ms -> 5550ms) */
      '<div class="rh-beat rh-beat-3">' +
        '<div class="rh-beat3-sweep" aria-hidden="true"></div>' +
        WELCOME_LOCKUP_SVG +
      '</div>' +
    '</div>' +
    '<div class="rh-bot-hud">' +
      '<div class="rh-bot-left">' +
        '<div class="rh-eq"><i></i><i></i><i></i><i></i></div>' +
        '<span id="adastra-sp-beat">[ 01 / 03 ] IDENTITY VERIFICATION</span>' +
      '</div>' +
      '<div class="rh-bot-right">' +
        `<span>· ID CONFIRMED : ${preset.code}</span>` +
        '<span class="rh-powered">POWERED BY GEMINI <i></i></span>' +
      '</div>' +
      '<div class="rh-progress-track"><div class="rh-progress-fill"></div></div>' +
    '</div>';

  root.addEventListener('click', () => dismissBootSplash(false, motion));
  root.querySelector('.adastra-sp-skip')?.addEventListener('click', (e) => {
    e.stopPropagation();
    dismissBootSplash(false, motion);
  });

  document.body.appendChild(root);

  const beatText = root.querySelector('#adastra-sp-beat');
  if (isPrefersReducedMotion() || !motion) {
    root.setAttribute('data-beat', '3');
    if (beatText) beatText.textContent = '[ 03 / 03 ] SESSION AUTHORIZED';
    bootTimers.push(window.setTimeout(() => dismissBootSplash(true, motion), 280));
    return;
  }

  // 6.0s (6000ms total choreography: 1850ms + 2000ms + 1700ms + 450ms exit)
  bootTimers.push(
    window.setTimeout(() => {
      if (!root.isConnected) return;
      const statusEl = root.querySelector('#adastra-sp-id-status');
      if (statusEl) statusEl.textContent = 'BIOMETRIC LOCK // CONFIRMED';
    }, 1150)
  );
  bootTimers.push(
    window.setTimeout(() => {
      if (!root.isConnected) return;
      root.setAttribute('data-beat', '2');
      if (beatText) beatText.textContent = '[ 02 / 03 ] READING WORKSPACE & TELEMETRY';
    }, 1850)
  );
  bootTimers.push(
    window.setTimeout(() => {
      if (!root.isConnected) return;
      root.setAttribute('data-beat', '3');
      if (beatText) beatText.textContent = '[ 03 / 03 ] WELCOME · SESSION AUTHORIZED';
    }, 3850)
  );
  bootTimers.push(window.setTimeout(() => dismissBootSplash(false, motion), 5550));
}
