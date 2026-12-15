import {
  NASALIZATION_AD_ASTRA_SVG,
  NASALIZATION_LONE_TRAIL_SVG,
  type PhasePreset,
} from '@ad-astra/design-tokens';
import { playRelaySound } from './audio';
import { isPrefersReducedMotion } from './canvas-fx';

const BOOT_SESSION_KEY = 'adastra-engine:booted:v36';
const TOTAL_DURATION_MS = 5600;

let bootTimers: number[] = [];
let bootRaf = 0;
let enterTimer = 0;
let activeCleanup: (() => void) | null = null;

interface SplashTheme {
  bg: string;
  bg2: string;
  accent: string;
  secondary: string;
  ink: string;
  glassFill: string;
  glassRim: string;
  dark: boolean;
}

const SPLASH_THEMES: Record<string, SplashTheme> = {
  lunar: {
    bg: '#f2eee4',
    bg2: '#e4ddd0',
    accent: '#b93a32',
    secondary: '#d99a44',
    ink: '#1d2228',
    glassFill: 'rgba(255, 252, 245, 0.34)',
    glassRim: 'rgba(185, 58, 50, 0.28)',
    dark: false,
  },
  starfield: {
    bg: '#0c1320',
    bg2: '#142033',
    accent: '#e4ad54',
    secondary: '#74b8ae',
    ink: '#f1eee6',
    glassFill: 'rgba(22, 34, 54, 0.38)',
    glassRim: 'rgba(228, 173, 84, 0.30)',
    dark: true,
  },
  rhine: {
    bg: '#eee7da',
    bg2: '#e1d7c4',
    accent: '#d96226',
    secondary: '#e59a38',
    ink: '#221e1a',
    glassFill: 'rgba(255, 250, 240, 0.38)',
    glassRim: 'rgba(217, 98, 38, 0.30)',
    dark: false,
  },
  stasis: {
    bg: '#121211',
    bg2: '#1b1816',
    accent: '#eb7626',
    secondary: '#f2b163',
    ink: '#f2ece2',
    glassFill: 'rgba(34, 28, 24, 0.42)',
    glassRim: 'rgba(235, 118, 38, 0.34)',
    dark: true,
  },
  monochrome: {
    bg: '#e5e5e2',
    bg2: '#d4d4cf',
    accent: '#282a2e',
    secondary: '#6a6e74',
    ink: '#141517',
    glassFill: 'rgba(255, 255, 255, 0.36)',
    glassRim: 'rgba(20, 21, 23, 0.24)',
    dark: false,
  },
  cathode: {
    bg: '#111214',
    bg2: '#1a1c20',
    accent: '#e2e0d8',
    secondary: '#9aa0a8',
    ink: '#f0efe9',
    glassFill: 'rgba(32, 34, 38, 0.40)',
    glassRim: 'rgba(226, 224, 216, 0.26)',
    dark: true,
  },
};

function clearBootTimers(): void {
  while (bootTimers.length > 0) {
    const id = bootTimers.pop();
    if (id !== undefined) window.clearTimeout(id);
  }
}

function runActiveCleanup(): void {
  if (bootRaf) {
    window.cancelAnimationFrame(bootRaf);
    bootRaf = 0;
  }
  if (activeCleanup) {
    try {
      activeCleanup();
    } catch {
      // Ignore cleanup failure
    }
    activeCleanup = null;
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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(rgb: [number, number, number], a: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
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
  runActiveCleanup();
  const root = document.getElementById('adastra-splash-root');
  const release = () => {
    root?.remove();
    document.documentElement.classList.remove('adastra-booting');
    if (root) window.dispatchEvent(new Event('adastra-splash-ended'));
  };
  if (!root || immediate || !motion || isPrefersReducedMotion() || root.classList.contains('adastra-exiting')) {
    if (enterTimer) window.clearTimeout(enterTimer);
    enterTimer = 0;
    document.documentElement.classList.remove('adastra-entering');
    release();
    return;
  }
  root.classList.add('adastra-exiting');
  bootTimers.push(window.setTimeout(() => {
    release();
    triggerStaggeredReveal(motion);
  }, 480));
}

export function playBootSplash(preset: PhasePreset, soundEnabled: boolean, motion: boolean): void {
  if (!document.body) return;
  dismissBootSplash(true, motion);
  document.documentElement.classList.add('adastra-booting');
  try {
    sessionStorage.setItem(BOOT_SESSION_KEY, '1');
  } catch {
    // Ignore restricted sessionStorage
  }

  playRelaySound(soundEnabled, 'boot');

  const theme = SPLASH_THEMES[preset.id] ?? SPLASH_THEMES.lunar;
  const accentRgb = hexToRgb(theme.accent);
  const secRgb = hexToRgb(theme.secondary);
  const inkRgb = hexToRgb(theme.ink);

  const root = document.createElement('div');
  root.id = 'adastra-splash-root';
  root.className = `notranslate adastra-cinematic-splash ${theme.dark ? 'polarity-dark' : 'polarity-light'}`;
  root.setAttribute('data-preset', preset.id);
  root.setAttribute('data-stage', '1');
  root.setAttribute('role', 'presentation');
  root.setAttribute('aria-label', 'Ad Astra Orbital Ignition Sequence');
  root.style.setProperty('--sp-bg', theme.bg);
  root.style.setProperty('--sp-bg2', theme.bg2);
  root.style.setProperty('--sp-accent', theme.accent);
  root.style.setProperty('--sp-sec', theme.secondary);
  root.style.setProperty('--sp-ink', theme.ink);
  root.style.setProperty('--sp-glass-fill', theme.glassFill);
  root.style.setProperty('--sp-glass-rim', theme.glassRim);

  root.innerHTML =
    '<canvas class="adastra-splash-canvas" aria-hidden="true"></canvas>' +
    '<div class="adastra-splash-plates" aria-hidden="true">' +
      '<div class="adastra-glass-plate plate-left"></div>' +
      '<div class="adastra-glass-plate plate-right"></div>' +
    '</div>' +
    '<div class="adastra-splash-hud">' +
      '<div class="adastra-splash-brand-pill">' +
        '<span class="adastra-splash-dot"></span>' +
        `<span>RHINE OS // ${preset.code} · ${preset.english}</span>` +
      '</div>' +
      '<div class="adastra-splash-hex" aria-hidden="true">A4 7F 09 C2<br>6B 11 E8 4D<br>90 3A 77 0F</div>' +
      '<button type="button" class="adastra-sp-skip">[ SKIP // ESC ]</button>' +
    '</div>' +
    '<div class="adastra-splash-center">' +
      '<div class="adastra-splash-kicker" data-splash-kicker>OPTICAL APERTURE // HANDSHAKE</div>' +
      '<div class="adastra-splash-phase-pill" data-splash-pill>身份资料确认 // IDENTITY VERIFICATION</div>' +
      `<div class="adastra-splash-wordmark">${NASALIZATION_AD_ASTRA_SVG}</div>` +
      `<div class="adastra-splash-submark">${NASALIZATION_LONE_TRAIL_SVG}</div>` +
      '<div class="adastra-splash-divider" aria-hidden="true"><i></i><b></b><i></i></div>' +
      `<blockquote class="adastra-splash-epigraph">「${preset.epigraph}」</blockquote>` +
    '</div>' +
    '<div class="adastra-splash-footer">' +
      '<div class="adastra-splash-telemetry">' +
        '<span data-splash-phase>STAGE 01 // OPTICAL IGNITION</span>' +
        `<span class="adastra-splash-coord">${preset.code} · 31°14'N 121°28'E</span>` +
      '</div>' +
      '<div class="adastra-splash-bar">' +
        '<div class="adastra-splash-bar-track"><i data-splash-fill></i></div>' +
        '<span class="adastra-splash-signal" aria-label="signal handshake"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>' +
        '<span data-splash-progress>00.0%</span>' +
      '</div>' +
    '</div>';

  document.body.appendChild(root);

  if (isPrefersReducedMotion() || !motion) {
    root.setAttribute('data-stage', '3');
    bootTimers.push(window.setTimeout(() => dismissBootSplash(true, motion), 280));
    return;
  }

  const canvas = root.querySelector('.adastra-splash-canvas') as HTMLCanvasElement | null;
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) {
    dismissBootSplash(true, motion);
    return;
  }

  const phaseEl = root.querySelector('[data-splash-phase]') as HTMLElement | null;
  const kickerEl = root.querySelector('[data-splash-kicker]') as HTMLElement | null;
  const pillEl = root.querySelector('[data-splash-pill]') as HTMLElement | null;
  const progressEl = root.querySelector('[data-splash-progress]') as HTMLElement | null;
  const fillEl = root.querySelector('[data-splash-fill]') as HTMLElement | null;

  let vw = window.innerWidth || 1280;
  let vh = window.innerHeight || 800;
  const resize = () => {
    vw = Math.max(320, window.innerWidth || 1280);
    vh = Math.max(240, window.innerHeight || 800);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();

  let finished = false;
  const startTs = performance.now();

  const finish = (skip = false) => {
    if (finished) return;
    finished = true;
    dismissBootSplash(skip, motion);
  };

  const onResize = () => resize();
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') finish(true);
  };
  const onRootClick = () => {
    if (performance.now() - startTs > 350) finish(true);
  };

  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('keydown', onKeyDown);
  root.addEventListener('click', onRootClick);
  const skipButton = root.querySelector('.adastra-sp-skip');
  const onSkip = (e: Event) => {
    e.stopPropagation();
    finish(true);
  };
  skipButton?.addEventListener('click', onSkip);

  activeCleanup = () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onKeyDown);
    root.removeEventListener('click', onRootClick);
    skipButton?.removeEventListener('click', onSkip);
  };

  // Deterministic depth-layered dust & orbital bokeh particles
  const motes = Array.from({ length: 84 }, (_, i) => {
    const seed = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const fx = seed - Math.floor(seed);
    const seed2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
    const fy = seed2 - Math.floor(seed2);
    return {
      nx: fx,
      ny: fy,
      depth: 0.35 + (i % 5) * 0.16,
      r: 0.7 + (i % 4) * 0.55,
      phase: i * 0.73,
      warm: i % 3 === 0,
    };
  });

  let lastStage = '1';

  const drawFrame = (now: number) => {
    if (!root.isConnected || finished) return;
    const elapsed = now - startTs;
    const p = Math.min(1, elapsed / TOTAL_DURATION_MS);
    const sec = elapsed * 0.001;

    const stage = elapsed < 1450 ? '1' : elapsed < 3100 ? '2' : elapsed < 4750 ? '3' : '4';
    if (stage !== lastStage) {
      lastStage = stage;
      root.setAttribute('data-stage', stage);
      if (phaseEl) {
        phaseEl.textContent =
          stage === '1'
            ? 'STAGE 01 // OPTICAL IGNITION'
            : stage === '2'
              ? `STAGE 02 // ORBITAL REFRACTION · ${preset.code}`
              : stage === '3'
                ? 'STAGE 03 // IDENTITY LOCKUP CONFIRMED'
                : 'STAGE 04 // APERTURE RELEASE';
      }
      if (pillEl) {
        pillEl.textContent =
          stage === '1'
            ? '身份资料确认 // IDENTITY VERIFICATION'
            : stage === '2'
              ? `读取 // SYSTEM READ · ${preset.code}`
              : stage === '3'
                ? 'WELCOME TO // RHINE OS'
                : 'APERTURE OPEN // WORKSPACE READY';
      }
      if (kickerEl) {
        kickerEl.textContent =
          stage === '1'
            ? 'OPTICAL APERTURE // HANDSHAKE'
            : stage === '2'
              ? 'ORBITAL TELEMETRY // SYNCHRONIZING'
              : stage === '3'
                ? 'SYNTHESIZE INTELLIGENCE // LONE TRAIL'
                : 'WORKSPACE HANDOFF // NOMINAL';
      }
    }

    if (progressEl) progressEl.textContent = `${(p * 100).toFixed(1)}%`;
    if (fillEl) fillEl.style.transform = `scaleX(${p.toFixed(4)})`;

    // 1. Atmospheric base wash
    const baseGrad = ctx.createLinearGradient(0, 0, vw, vh);
    baseGrad.addColorStop(0, theme.bg);
    baseGrad.addColorStop(1, theme.bg2);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, vw, vh);

    const cx = vw * 0.5;
    const cy = vh * 0.48;
    const maxR = Math.hypot(vw, vh) * 0.58;

    // 2. Volumetric expanding core bloom
    const bloomEase = smoothstep(0.0, 0.52, p);
    const releaseFade = 1 - smoothstep(0.84, 1.0, p) * 0.45;
    const bloomR = maxR * (0.20 + bloomEase * 0.56);
    const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, bloomR);
    coreGrad.addColorStop(0, rgba(accentRgb, (theme.dark ? 0.42 : 0.24) * releaseFade));
    coreGrad.addColorStop(0.32, rgba(secRgb, (theme.dark ? 0.18 : 0.13) * releaseFade));
    coreGrad.addColorStop(0.7, rgba(accentRgb, 0.03 * releaseFade));
    coreGrad.addColorStop(1, rgba(accentRgb, 0));
    ctx.fillStyle = coreGrad;
    ctx.fillRect(0, 0, vw, vh);

    // 3. Sweeping horizon caustic ribbon (peaks during Stages 1-3)
    const sweepX = vw * (-0.25 + smoothstep(0.05, 0.85, p) * 1.5);
    const sweepGrad = ctx.createRadialGradient(sweepX, cy, 10, sweepX, cy, vw * 0.42);
    sweepGrad.addColorStop(0, rgba(secRgb, theme.dark ? 0.20 : 0.14));
    sweepGrad.addColorStop(0.5, rgba(accentRgb, theme.dark ? 0.08 : 0.05));
    sweepGrad.addColorStop(1, rgba(secRgb, 0));
    ctx.fillStyle = sweepGrad;
    ctx.fillRect(0, 0, vw, vh);

    // 4. Soft optical halo rings & calibrated aperture ticks (volumetric luminous strokes, NOT wireframe SVG)
    const ringReveal = smoothstep(0.08, 0.46, p) * (1 - smoothstep(0.82, 1.0, p) * 0.6);
    if (ringReveal > 0.01) {
      const baseRadius = Math.min(vw, vh) * 0.24;
      ctx.save();
      ctx.translate(cx, cy);

      // Soft outer optical halo band
      const haloR0 = baseRadius * (0.94 + bloomEase * 0.12);
      const haloGrad = ctx.createRadialGradient(0, 0, haloR0 * 0.78, 0, 0, haloR0 * 1.26);
      haloGrad.addColorStop(0, rgba(accentRgb, 0));
      haloGrad.addColorStop(0.5, rgba(accentRgb, (theme.dark ? 0.16 : 0.10) * ringReveal));
      haloGrad.addColorStop(0.72, rgba(secRgb, (theme.dark ? 0.12 : 0.07) * ringReveal));
      haloGrad.addColorStop(1, rgba(secRgb, 0));
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(0, 0, haloR0 * 1.26, 0, Math.PI * 2);
      ctx.fill();

      // Rotating segmented luminous arcs (astrolabe optical lens)
      ctx.rotate(sec * 0.14);
      for (let i = 0; i < 3; i += 1) {
        const r = baseRadius * (0.76 + i * 0.24);
        const startA = i * 2.1 + sec * (i % 2 === 0 ? 0.18 : -0.14);
        const span = 1.35 + i * 0.3;
        ctx.strokeStyle = rgba(i === 1 ? secRgb : accentRgb, (0.34 - i * 0.07) * ringReveal);
        ctx.lineWidth = i === 0 ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.arc(0, 0, r, startA, startA + span);
        ctx.stroke();
      }

      // Precision calibrated 72-tick counter-rotating astrolabe ring + target lock-on brackets
      const tickCount = 72;
      const tickR = baseRadius * 1.06;
      ctx.rotate(-sec * 0.22);
      ctx.beginPath();
      for (let t = 0; t < tickCount; t += 1) {
        const ang = (t / tickCount) * Math.PI * 2;
        const major = t % 9 === 0;
        const len = major ? 12 : 4.5;
        ctx.strokeStyle = rgba(major ? accentRgb : inkRgb, (major ? 0.48 : 0.16) * ringReveal);
        ctx.lineWidth = major ? 1.4 : 0.8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * tickR, Math.sin(ang) * tickR);
        ctx.lineTo(Math.cos(ang) * (tickR + len), Math.sin(ang) * (tickR + len));
        ctx.stroke();
      }
      // Corner lock-on caliper brackets around astrolabe
      const bR = baseRadius * 1.24;
      ctx.strokeStyle = rgba(secRgb, 0.42 * ringReveal);
      ctx.lineWidth = 1.4;
      for (let q = 0; q < 4; q += 1) {
        const qa = (q * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(0, 0, bR, qa - 0.16, qa + 0.16);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Three slow volumetric orbital bokeh light orbs
    for (let i = 0; i < 3; i += 1) {
      const ang = sec * (0.28 + i * 0.09) + i * 2.09;
      const ox = cx + Math.cos(ang) * vw * (0.20 + i * 0.06);
      const oy = cy + Math.sin(ang * 0.85) * vh * (0.14 + i * 0.05);
      const orad = Math.min(vw, vh) * (0.11 + i * 0.03);
      const og = ctx.createRadialGradient(ox, oy, 1, ox, oy, orad);
      const col = i === 1 ? secRgb : accentRgb;
      og.addColorStop(0, rgba(col, (theme.dark ? 0.18 : 0.11) * releaseFade));
      og.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(ox, oy, orad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Depth-layered luminous dust motes
    const moteAlphaBase = (theme.dark ? 0.52 : 0.32) * smoothstep(0.02, 0.24, p) * releaseFade;
    for (let i = 0; i < motes.length; i += 1) {
      const m = motes[i];
      const mx = ((m.nx * vw + sec * 12 * m.depth) % (vw + 20)) - 10;
      const my = m.ny * vh + Math.sin(sec * 0.7 + m.phase) * 14 * m.depth;
      const twinkle = 0.55 + 0.45 * Math.sin(sec * 1.9 + m.phase);
      ctx.fillStyle = rgba(m.warm ? accentRgb : inkRgb, moteAlphaBase * twinkle * m.depth);
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (elapsed >= TOTAL_DURATION_MS) {
      finish();
      return;
    }
    bootRaf = window.requestAnimationFrame(drawFrame);
  };

  bootRaf = window.requestAnimationFrame(drawFrame);
}

