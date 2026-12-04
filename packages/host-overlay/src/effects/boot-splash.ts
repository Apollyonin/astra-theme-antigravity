import { RHINE_INFINITY_SVG, type PhasePreset } from '@ad-astra/design-tokens';
import { playRelaySound } from './audio';
import { isPrefersReducedMotion } from './canvas-fx';

const BOOT_SESSION_KEY = 'adastra-engine:booted:v34';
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
    }, 390)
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

  const isDark = preset.polarity === 'dark';
  const hexBlock =
    'A4 7F 09 C2 E1 38 B0\n19 D4 88 4C 7A F0 2B\n6E 31 A9 05 C8 9D 44\nB2 80 1F 63 D7 5A 91';

  const root = document.createElement('div');
  root.id = 'adastra-splash-root';
  root.className = `notranslate rhine-boot ${isDark ? 'polarity-dark' : 'polarity-light'}`;
  root.setAttribute('data-beat', '1');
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
      '<div class="rh-brand-corner">' +
        '<div class="rh-b1">ANTIGRAVITY</div>' +
        '<div class="rh-b2">SYNTHESIZE INTELLIGENCE</div>' +
        '<div class="rh-b3">RHINE OS // AD ASTRA</div>' +
        '<div class="rh-micro-ticks"><span></span><span></span><span></span></div>' +
      '</div>' +
      '<button type="button" class="adastra-sp-skip">[ SKIP // ESC ]</button>' +
    '</div>' +
    '<div class="rh-stage">' +
      /* Beat 1: Identity Verification */
      '<div class="rh-beat rh-beat-1">' +
        '<div class="rh-cn-title">身份资料确认</div>' +
        '<div class="rh-hairline"></div>' +
        '<div class="rh-en-sub">I D E N T I T Y &nbsp; V E R I F I C A T I O N</div>' +
        `<div class="rh-epigraph">「${preset.epigraph}」</div>` +
      '</div>' +
      /* Beat 2: Orbital Reticle System Read */
      '<div class="rh-beat rh-beat-2">' +
        '<svg class="rh-reticle" viewBox="0 0 240 240" fill="none" aria-hidden="true">' +
          '<circle class="ret-ring-outer" cx="120" cy="120" r="102" stroke="currentColor" stroke-opacity="0.32" stroke-width="2" stroke-dasharray="180 42 40 30"/>' +
          '<circle class="ret-ring-mid" cx="120" cy="120" r="76" stroke="currentColor" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="90 36"/>' +
          '<circle class="ret-ring-inner" cx="120" cy="120" r="52" stroke="currentColor" stroke-opacity="0.28" stroke-width="1" stroke-dasharray="6 8"/>' +
          '<circle cx="192" cy="84" r="3.5" fill="var(--rh-ochre)"/>' +
          '<circle cx="52" cy="158" r="3" fill="var(--rh-teal)"/>' +
        '</svg>' +
        `<div class="rh-reticle-logo">${RHINE_INFINITY_SVG}</div>` +
        '<div class="rh-read-label">读取 <span>// SYSTEM READ</span></div>' +
      '</div>' +
      /* Beat 3: Welcome To Inverted Plate */
      '<div class="rh-beat rh-beat-3">' +
        '<div class="rh-welcome-kicker">WELCOME TO</div>' +
        '<div class="rh-invert-plate">ANTIGRAVITY</div>' +
        `<div class="rh-emblem-center">${RHINE_INFINITY_SVG}</div>` +
        '<div class="rh-edition-tag">反重力终端 // AD ASTRA · RHINE LAB EDITION</div>' +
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

  // Strictly < 3s (2750ms total choreography)
  bootTimers.push(
    window.setTimeout(() => {
      root.setAttribute('data-beat', '2');
      if (beatText) beatText.textContent = '[ 02 / 03 ] READING WORKSPACE & TELEMETRY';
    }, 760)
  );
  bootTimers.push(
    window.setTimeout(() => {
      root.setAttribute('data-beat', '3');
      if (beatText) beatText.textContent = '[ 03 / 03 ] WELCOME · SESSION AUTHORIZED';
    }, 1580)
  );
  bootTimers.push(window.setTimeout(() => dismissBootSplash(false, motion), 2360));
}
