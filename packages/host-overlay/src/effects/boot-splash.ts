import { NASALIZATION_AD_ASTRA_SVG, NASALIZATION_LONE_TRAIL_SVG, type PhasePreset } from '@ad-astra/design-tokens';
import {
  IDENTITY_HEADER_SVG,
  RHINE_CORNER_WORDMARK_SVG,
  SYSTEM_READ_RETICLE_SVG,
  WELCOME_LOCKUP_SVG,
} from '../assets/vector-typography';
import { playRelaySound } from './audio';
import { isPrefersReducedMotion } from './canvas-fx';

const BOOT_SESSION_KEY = 'adastra-engine:booted:v36';
let frame = 0;
const bootTimers: number[] = [];
let enterTimer = 0;

function clearBootTimers(): void {
  window.cancelAnimationFrame(frame);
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
  const root = document.getElementById('adastra-splash-root');
  const html = document.documentElement;
  if (!immediate && root?.classList.contains('adastra-exiting')) return;
  clearBootTimers();
  window.clearTimeout(enterTimer);
  html.classList.remove('adastra-entering');
  const finish = () => {
    root?.remove();
    if (!html.classList.contains('adastra-booting')) return;
    html.classList.remove('adastra-booting');
    window.dispatchEvent(new Event('adastra-splash-ended'));
    triggerStaggeredReveal(motion);
  };
  if (!root || immediate || !motion || isPrefersReducedMotion()) return finish();
  root.classList.add('adastra-exiting');
  bootTimers.push(window.setTimeout(finish, 380));
}

export function playBootSplash(preset: PhasePreset, soundEnabled: boolean, motion: boolean): void {
  clearBootTimers();
  document.getElementById('adastra-splash-root')?.remove();
  document.documentElement.classList.add('adastra-booting');
  try {
    mountSplash(preset, soundEnabled, motion);
  } catch (error) {
    dismissBootSplash(true, false);
    throw error;
  }
}

function mountSplash(preset: PhasePreset, soundEnabled: boolean, motion: boolean): void {
  try {
    sessionStorage.setItem(BOOT_SESSION_KEY, '1');
  } catch {
    // Ignore sessionStorage error
  }

  const isDark = preset.polarity === 'dark';
  const hexBlock =
    'A4 7F 09 C2 E1 38 B0\n19 D4 88 4C 7A F0 2B\n6E 31 A9 05 C8 9D 44\nB2 80 1F 63 D7 5A 91';

  const root = document.createElement('div');
  root.id = 'adastra-splash-root';
  root.className = `notranslate rhine-boot ${isDark ? 'polarity-dark' : 'polarity-light'}`;
  root.setAttribute('data-beat', '1');
  root.classList.add('rh-pending');
  root.setAttribute('data-preset', preset.id);
  root.setAttribute('role', 'presentation');
  root.setAttribute('aria-label', 'Ad Astra Rhine OS Boot Sequence');

  root.innerHTML =
    '<div class="rh-bg"></div>' +
    '<div class="adastra-glass-plate plate-left"></div><div class="adastra-glass-plate plate-right"></div>' +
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
      /* Beat 1: Identity Verification (0ms -> 1800ms) */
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
      /* Beat 2: Orbital Reticle System Read (1800ms -> 3700ms) */
      '<div class="rh-beat rh-beat-2">' +
        SYSTEM_READ_RETICLE_SVG +
        NASALIZATION_LONE_TRAIL_SVG +
        '<div class="rh-orbital-telemetry">' +
          '<span>ORBITAL SYNC // 360° TELEMETRY</span>' +
          `<span>PHASE :: ${preset.code}</span>` +
        '</div>' +
      '</div>' +
      /* Beat 3: Welcome To Inverted Plate (3700ms -> 5400ms) */
      '<div class="rh-beat rh-beat-3">' +
        '<div class="rh-beat3-sweep" aria-hidden="true"></div>' +
        WELCOME_LOCKUP_SVG +
        NASALIZATION_AD_ASTRA_SVG +
        '<span class="rh-cassette"></span>' +
        NASALIZATION_LONE_TRAIL_SVG +
      '</div>' +
    '</div>' +
    '<div class="rh-bot-hud">' +
      '<div class="rh-bot-left">' +
        '<div class="rh-eq"><i></i><i></i><i></i><i></i></div>' +
        '<span id="adastra-sp-beat">[ 01 / 03 ] IDENTITY VERIFICATION</span>' +
      '</div>' +
      '<div class="rh-bot-right">' +
        `<span><span class="adastra-splash-signal"><i></i><i></i><i></i><i></i></span> ${preset.code}</span>` +
        '<span class="rh-powered">POWERED BY GEMINI <i></i></span>' +
      '</div>' +
      '<div class="rh-progress-track"><div class="rh-progress-fill"></div></div>' +
    '</div>';

  root.addEventListener('click', () => dismissBootSplash(false, motion));
  document.body.appendChild(root);
  const beatText = root.querySelector('#adastra-sp-beat');
  const welcome = () => {
    root.dataset.beat = '3';
    if (beatText) beatText.textContent = '[ 03 / 03 ] WELCOME · SESSION AUTHORIZED';
  };
  const later = (ms: number, fn: () => void) => bootTimers.push(window.setTimeout(fn, ms));
  // A hidden Electron window may not deliver animation frames.
  later(8000, () => dismissBootSplash(true, motion));
  frame = window.requestAnimationFrame(() => {
    frame = window.requestAnimationFrame(() => {
      clearBootTimers();
      if (!root.isConnected) return dismissBootSplash(true, motion);
      root.classList.remove('rh-pending');
      if (isPrefersReducedMotion() || !motion) {
        welcome();
        later(280, () => dismissBootSplash(true, false));
      } else {
        later(1150, () => {
          const status = root.querySelector('#adastra-sp-id-status');
          if (status) status.textContent = 'BIOMETRIC LOCK // CONFIRMED';
        });
        later(1800, () => {
          root.dataset.beat = '2';
          if (beatText) beatText.textContent = '[ 02 / 03 ] SYSTEM READ';
        });
        later(3700, welcome);
        later(5400, () => dismissBootSplash(false, motion));
      }
      playRelaySound(soundEnabled, 'boot');
    });
  });
}
