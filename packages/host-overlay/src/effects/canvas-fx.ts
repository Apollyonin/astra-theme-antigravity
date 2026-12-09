import type { PhasePreset } from '@ad-astra/design-tokens';

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  a: number;
  phase: number;
  depth: number;
}

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  colorKind: 'primary' | 'secondary';
}

interface TelemetryMarker {
  xRatio: number;
  yRatio: number;
  kind: 'cross' | 'diamond';
  phase: number;
  speed: number;
  depth: number;
  size: number;
}

const ORBITAL_TICK_COUNT = 24;
const ORBITAL_TICK_COS = Array.from({ length: ORBITAL_TICK_COUNT }, (_, i) =>
  Math.cos((i / ORBITAL_TICK_COUNT) * Math.PI * 2)
);
const ORBITAL_TICK_SIN = Array.from({ length: ORBITAL_TICK_COUNT }, (_, i) =>
  Math.sin((i / ORBITAL_TICK_COUNT) * Math.PI * 2)
);

const SURVEY_TICK_COUNT = 36;
const IDLE_SLEEP_MS = 12000;
const ACTIVE_FRAME_MS = 52;

function isOfflineRender(): boolean {
  try {
    return (window as unknown as { __AD_ASTRA_OFFLINE__?: boolean }).__AD_ASTRA_OFFLINE__ === true;
  } catch {
    return false;
  }
}

function createMulberry32(seedVal: number): () => number {
  let a = seedVal >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const SURVEY_TICK_COS = Array.from({ length: SURVEY_TICK_COUNT }, (_, i) =>
  Math.cos((i / SURVEY_TICK_COUNT) * Math.PI * 2)
);
const SURVEY_TICK_SIN = Array.from({ length: SURVEY_TICK_COUNT }, (_, i) =>
  Math.sin((i / SURVEY_TICK_COUNT) * Math.PI * 2)
);

function createTelemetryMarkers(): TelemetryMarker[] {
  const specs: Array<[number, number, 'cross' | 'diamond', number]> = [
    [0.14, 0.19, 'cross', 4.5],
    [0.28, 0.72, 'diamond', 3.5],
    [0.44, 0.16, 'diamond', 3.2],
    [0.58, 0.84, 'cross', 4.2],
    [0.69, 0.42, 'cross', 4.8],
    [0.86, 0.68, 'diamond', 3.8],
    [0.22, 0.48, 'cross', 3.8],
    [0.91, 0.18, 'diamond', 4.0],
  ];
  return specs.map(([xRatio, yRatio, kind, size], idx) => ({
    xRatio,
    yRatio,
    kind,
    phase: idx * 0.9,
    speed: 0.018 + (idx % 3) * 0.006,
    depth: 0.45 + (idx % 4) * 0.22,
    size,
  }));
}

export function isPrefersReducedMotion(): boolean {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

export class CanvasFxController {
  private rafId = 0;
  private lastFrame = 0;
  private particles: Particle[] = [];
  private meteors: Meteor[] = [];
  private mode: '' | 'light' | 'dark' = '';
  private presetId: PhasePreset['id'] | '' = '';
  private mouseX = 0;
  private mouseY = 0;
  private smoothMouseX = 0;
  private smoothMouseY = 0;
  private sweepAngle = -Math.PI * 0.35;
  private streamFactor = 1;
  private markers: TelemetryMarker[] = createTelemetryMarkers();
  private posX: number[] = [];
  private posY: number[] = [];
  private windowFocused = true;
  private pauseUntilTs = 0;
  private timerId = 0;
  private sleeping = false;
  private running = false;
  private lastActivityTs = Date.now();
  private activeTick: (() => void) | null = null;

  public setMouseOffset(nx: number, ny: number): void {
    this.mouseX = nx;
    this.mouseY = ny;
  }

  public wake(): void {
    this.lastActivityTs = Date.now();
    if (this.running && this.sleeping && !document.hidden && this.windowFocused && this.activeTick) {
      this.sleeping = false;
      this.activeTick();
    }
  }

  public setWindowFocused(focused: boolean): void {
    this.windowFocused = focused;
    if (focused) {
      this.wake();
    } else {
      if (this.timerId) {
        window.clearTimeout(this.timerId);
        this.timerId = 0;
      }
      if (this.rafId) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      if (this.running) {
        this.sleeping = true;
      }
    }
  }

  public pauseFor(ms: number): void {
    const until = Date.now() + Math.max(0, ms);
    if (until > this.pauseUntilTs) {
      this.pauseUntilTs = until;
    }
  }

  public stop(releaseBuffer = false): void {
    this.running = false;
    this.sleeping = false;
    this.activeTick = null;
    if (this.timerId) {
      window.clearTimeout(this.timerId);
      this.timerId = 0;
    }
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (releaseBuffer) {
      const canvas = document.getElementById('adastra-fx-canvas') as HTMLCanvasElement | null;
      if (canvas && (canvas.width !== 0 || canvas.height !== 0)) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
  }

  public start(
    enabled: boolean,
    motion: boolean,
    getPreset: () => PhasePreset
  ): void {
    this.stop(false);
    if (!enabled || !motion || (!isOfflineRender() && (isPrefersReducedMotion() || document.hidden))) return;

    const canvas = document.getElementById('adastra-fx-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    this.running = true;
    this.sleeping = false;
    this.lastActivityTs = Date.now();

    let cachedW = 0;
    let cachedH = 0;
    let cachedDpr = 0;
    const resize = (): { w: number; h: number } => {
      const offline = isOfflineRender();
      const dpr = Math.min(window.devicePixelRatio || 1, offline ? 2 : 1);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (w !== cachedW || h !== cachedH || dpr !== cachedDpr) {
        cachedW = w;
        cachedH = h;
        cachedDpr = dpr;
        const targetW = Math.floor(w * dpr);
        const targetH = Math.floor(h * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return { w, h };
    };

    const seed = (w: number, h: number, dark: boolean): void => {
      const offline = isOfflineRender();
      const rng = offline ? createMulberry32(dark ? 0x5f3759df : 0x20261209) : Math.random;
      const count = dark ? 40 : 18;
      this.particles = [];
      this.posX = new Array(count).fill(0);
      this.posY = new Array(count).fill(0);
      for (let i = 0; i < count; i += 1) {
        this.particles.push({
          x: rng() * w,
          y: rng() * h,
          r: dark ? 0.7 + rng() * 1.5 : 1.8 + rng() * 4.4,
          vx: (rng() - 0.5) * (dark ? 0.14 : 0.22),
          vy: dark ? -(0.04 + rng() * 0.12) : -(0.12 + rng() * 0.28),
          a: 0.2 + rng() * 0.55,
          phase: rng() * Math.PI * 2,
          depth: 0.4 + rng() * 0.8,
        });
      }
      this.meteors = [];
    };

    const init = resize();
    const initialPreset = getPreset();
    if (this.mode !== initialPreset.polarity || this.particles.length === 0) {
      this.mode = initialPreset.polarity;
      seed(init.w, init.h, initialPreset.polarity === 'dark');
    }

    const scheduleNext = (delayMs = ACTIVE_FRAME_MS): void => {
      if (!this.running || this.timerId || this.rafId) return;
      if (isOfflineRender()) {
        this.rafId = window.requestAnimationFrame(frame);
        return;
      }
      this.timerId = window.setTimeout(() => {
        this.timerId = 0;
        if (!this.running || this.sleeping || document.hidden || !this.windowFocused) return;
        this.rafId = window.requestAnimationFrame(frame);
      }, delayMs);
    };

    this.activeTick = () => {
      if (!this.running || this.timerId || this.rafId) return;
      this.rafId = window.requestAnimationFrame(frame);
    };

    const frame = (ts: number): void => {
      this.rafId = 0;
      const offline = isOfflineRender();
      if (!this.running || (!offline && document.hidden) || (!offline && isPrefersReducedMotion()) || !canvas.isConnected) {
        this.stop(false);
        return;
      }
      if (!offline && !this.windowFocused) {
        this.sleeping = true;
        return;
      }

      const now = Date.now();
      const streaming = document.documentElement.getAttribute('data-astra-streaming') === '1';
      if (offline || streaming) {
        this.lastActivityTs = now;
      } else if (now - this.lastActivityTs > IDLE_SLEEP_MS) {
        this.sleeping = true;
        return;
      }

      if (!offline && now < this.pauseUntilTs) {
        scheduleNext(80);
        return;
      }
      if (!offline && document.documentElement.classList.contains('adastra-booting')) {
        scheduleNext(120);
        return;
      }
      if (!offline && ts - this.lastFrame < ACTIVE_FRAME_MS - 4) {
        scheduleNext(ACTIVE_FRAME_MS);
        return;
      }
      this.lastFrame = ts;

      const { w, h } = resize();
      const cur = getPreset();
      const dark = cur.polarity === 'dark';
      const pid = cur.id;
      this.presetId = pid;
      if (this.mode !== cur.polarity) {
        this.mode = cur.polarity;
        seed(w, h, dark);
      }

      // Smoothly scale kinetic speed & glow ~1.8x while AI is actively streaming
      this.streamFactor += ((streaming ? 1.8 : 1.0) - this.streamFactor) * 0.08;
      const speedScale = this.streamFactor;
      const glowBoost = (1 + (this.streamFactor - 1) * 0.45) * 1.28;

      // Spring-lerp parallax coordinates for fluid, weighty cursor response
      this.smoothMouseX += (this.mouseX - this.smoothMouseX) * 0.14;
      this.smoothMouseY += (this.mouseY - this.smoothMouseY) * 0.14;

      ctx.clearRect(0, 0, w, h);

      if (pid === 'rhine' || pid === 'stasis') {
        this.drawConcentricSurveyCanvas(ctx, w, h, pid === 'stasis', speedScale, glowBoost);
        scheduleNext();
        return;
      }

      if (pid === 'monochrome' || pid === 'cathode') {
        this.drawVintageTvCanvas(ctx, w, h, pid === 'cathode', speedScale, glowBoost);
        scheduleNext();
        return;
      }

      // Horizon arc + off-center architectural orbital radar sweep with delicate degree ticks
      this.drawOrbitalRadar(ctx, w, h, dark, speedScale, glowBoost);

      // Retro-futurist celestial meridians & orbiting satellite node
      this.drawCelestialMeridians(ctx, w, h, dark, glowBoost);

      // Floating architectural telemetry crosshairs & hollow diamond reticles
      this.drawTelemetryMarkers(ctx, w, h, dark, speedScale, glowBoost);

      // Advance particles & store screen coordinates for constellation tether pass
      for (let i = 0; i < this.particles.length; i += 1) {
        const p = this.particles[i];
        p.x += p.vx * speedScale;
        p.y += p.vy * speedScale;
        p.phase += 0.03 * speedScale;
        if (p.y < -12) p.y = h + 12;
        if (p.y > h + 12) p.y = -12;
        if (p.x < -12) p.x = w + 12;
        if (p.x > w + 12) p.x = -12;

        this.posX[i] = p.x + this.smoothMouseX * 34 * p.depth;
        this.posY[i] = p.y + this.smoothMouseY * 26 * p.depth;
      }

      // Constellation proximity tether lines (strictly capped alpha for foreground readability)
      this.drawConstellationTethers(ctx, dark, glowBoost);

      // Particle droplets / stars (static palette strings + globalAlpha avoids per-frame rgba allocations)
      if (dark) {
        for (let i = 0; i < this.particles.length; i += 1) {
          const p = this.particles[i];
          const px = this.posX[i];
          const py = this.posY[i];
          const alpha = Math.min(0.88, p.a * (0.65 + 0.35 * Math.sin(p.phase)) * glowBoost);
          const isAccent = i % 7 === 0;
          ctx.fillStyle = isAccent ? '#ebb04c' : '#f4f2ea';
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
          if (isAccent && this.streamFactor > 1.15) {
            ctx.globalAlpha = alpha * 0.22;
            ctx.beginPath();
            ctx.arc(px, py, p.r * 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.lineWidth = 0.9;
        for (let i = 0; i < this.particles.length; i += 1) {
          const p = this.particles[i];
          const px = this.posX[i];
          const py = this.posY[i];
          const alpha = Math.min(0.88, p.a * (0.65 + 0.35 * Math.sin(p.phase)) * glowBoost);
          ctx.strokeStyle = i % 5 === 0 ? '#b93a32' : '#16181c';
          ctx.globalAlpha = alpha * 0.56;
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = alpha * 0.52;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // Periodic luminous telemetry meteors (both dark starlight & light optical drafting streaks)
      this.stepAndDrawMeteors(ctx, w, h, dark, streaming, speedScale, glowBoost);
      scheduleNext();
    };

    this.rafId = window.requestAnimationFrame(frame);
  }

  private drawOrbitalRadar(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dark: boolean,
    speedScale: number,
    glowBoost: number
  ): void {
    this.sweepAngle = (this.sweepAngle + 0.0045 * speedScale) % (Math.PI * 2);

    ctx.save();
    // Subtle planetary horizon arc (counter-parallax depth)
    ctx.beginPath();
    ctx.arc(
      w * 0.78 - this.smoothMouseX * 14,
      h * 1.48 - this.smoothMouseY * 10,
      h * 0.86,
      Math.PI * 1.08,
      Math.PI * 1.92
    );
    ctx.strokeStyle =
      this.presetId === 'stasis'
        ? `rgba(235, 118, 38, ${Math.min(0.36, 0.22 * glowBoost).toFixed(3)})`
        : this.presetId === 'rhine'
          ? `rgba(227, 107, 34, ${Math.min(0.30, 0.18 * glowBoost).toFixed(3)})`
          : dark
            ? `rgba(126, 197, 186, ${Math.min(0.36, 0.20 * glowBoost).toFixed(3)})`
            : `rgba(22, 24, 28, ${Math.min(0.24, 0.145 * glowBoost).toFixed(3)})`;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Multi-concentric Rhine Survey rings for RL-03 Rhine & RL-04 Stasis
    const fx = w * 0.82 + this.smoothMouseX * 22;
    const fy = h * 0.25 + this.smoothMouseY * 16;
    const fr = Math.max(110, Math.min(w, h) * 0.26);
    const isSurveyPreset = this.presetId === 'rhine' || this.presetId === 'stasis';

    if (isSurveyPreset) {
      const orangeRgb = this.presetId === 'stasis' ? '235, 118, 38' : '227, 107, 34';
      const vermilionRgb = this.presetId === 'stasis' ? '217, 77, 44' : '212, 76, 46';
      const grayRgb = this.presetId === 'stasis' ? '173, 166, 154' : '99, 92, 82';
      const tealRgb = this.presetId === 'stasis' ? '120, 172, 162' : '122, 169, 159';

      ctx.beginPath();
      ctx.arc(fx, fy, fr * 1.14, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${vermilionRgb}, 0.20)`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.setLineDash([42, 12, 26, 10]);
      ctx.arc(fx, fy, fr * 0.92, this.sweepAngle * 0.5, this.sweepAngle * 0.5 + Math.PI * 1.85);
      ctx.strokeStyle = `rgba(${tealRgb}, 0.24)`;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(fx, fy, fr * 0.52, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${grayRgb}, 0.18)`;
      ctx.lineWidth = 6.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(fx, fy, fr * 0.34, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${orangeRgb}, 0.24)`;
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }

    // Off-center celestial focus radar
    ctx.beginPath();
    ctx.setLineDash([4, 8]);
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.strokeStyle =
      this.presetId === 'stasis'
        ? 'rgba(235, 118, 38, 0.20)'
        : this.presetId === 'rhine'
          ? 'rgba(99, 92, 82, 0.16)'
          : dark
            ? 'rgba(126, 197, 186, 0.15)'
            : 'rgba(22, 24, 28, 0.115)';
    ctx.lineWidth = 0.85;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(fx, fy, fr * 0.66, 0, Math.PI * 2);
    ctx.strokeStyle = dark ? 'rgba(244, 242, 234, 0.10)' : 'rgba(22, 24, 28, 0.085)';
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Batched major/minor degree ticks around orbital focus (2 draw calls instead of 24)
    ctx.strokeStyle =
      this.presetId === 'monochrome'
        ? 'rgba(0, 0, 0, 0.20)'
        : dark
          ? 'rgba(235, 176, 76, 0.22)'
          : 'rgba(185, 58, 50, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let t = 0; t < ORBITAL_TICK_COUNT; t += 3) {
      const c = ORBITAL_TICK_COS[t];
      const s = ORBITAL_TICK_SIN[t];
      const innerR = fr - 7;
      ctx.moveTo(fx + c * innerR, fy + s * innerR);
      ctx.lineTo(fx + c * fr, fy + s * fr);
    }
    ctx.stroke();

    ctx.strokeStyle =
      this.presetId === 'monochrome'
        ? 'rgba(0, 0, 0, 0.11)'
        : dark
          ? 'rgba(126, 197, 186, 0.14)'
          : 'rgba(22, 24, 28, 0.11)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let t = 0; t < ORBITAL_TICK_COUNT; t += 1) {
      if (t % 3 === 0) continue;
      const c = ORBITAL_TICK_COS[t];
      const s = ORBITAL_TICK_SIN[t];
      const innerR = fr - 3.5;
      ctx.moveTo(fx + c * innerR, fy + s * innerR);
      ctx.lineTo(fx + c * fr, fy + s * fr);
    }
    ctx.stroke();

    // Fading trailing orbital sweep arc segments
    const trailSteps = 4;
    const stepSpan = 0.16;
    for (let s = 0; s < trailSteps; s += 1) {
      const endA = this.sweepAngle - s * stepSpan;
      const startA = endA - stepSpan;
      const segAlpha = Math.min(
        dark ? 0.25 : 0.18,
        (0.155 - s * 0.03) * glowBoost
      );
      if (segAlpha <= 0) continue;
      ctx.beginPath();
      ctx.arc(fx, fy, fr * 0.84, startA, endA);
      ctx.strokeStyle =
        this.presetId === 'monochrome'
          ? `rgba(0, 0, 0, ${segAlpha.toFixed(3)})`
          : dark
            ? `rgba(126, 197, 186, ${segAlpha.toFixed(3)})`
            : `rgba(88, 156, 148, ${segAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Leading radar radial vector + focus crosshair
    const leadX = fx + Math.cos(this.sweepAngle) * fr;
    const leadY = fy + Math.sin(this.sweepAngle) * fr;
    ctx.beginPath();
    ctx.moveTo(fx + Math.cos(this.sweepAngle) * (fr * 0.24), fy + Math.sin(this.sweepAngle) * (fr * 0.24));
    ctx.lineTo(leadX, leadY);
    ctx.strokeStyle =
      this.presetId === 'monochrome'
        ? `rgba(0, 0, 0, ${Math.min(0.20, 0.13 * glowBoost).toFixed(3)})`
        : dark
          ? `rgba(126, 197, 186, ${Math.min(0.25, 0.155 * glowBoost).toFixed(3)})`
          : `rgba(185, 58, 50, ${Math.min(0.19, 0.125 * glowBoost).toFixed(3)})`;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(fx - 5, fy);
    ctx.lineTo(fx + 5, fy);
    ctx.moveTo(fx, fy - 5);
    ctx.lineTo(fx, fy + 5);
    ctx.strokeStyle = dark ? 'rgba(235, 176, 76, 0.25)' : 'rgba(22, 24, 28, 0.18)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }

  private drawCelestialMeridians(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dark: boolean,
    glowBoost: number
  ): void {
    ctx.save();
    const cx = w * 0.44 + this.smoothMouseX * 18;
    const cy = h * 0.52 + this.smoothMouseY * 14;
    const rx = Math.max(180, Math.min(w, h) * 0.42);

    ctx.beginPath();
    ctx.setLineDash([6, 12]);
    ctx.ellipse(cx, cy, rx, rx * 0.44, -0.26, 0, Math.PI * 2);
    ctx.strokeStyle = dark
      ? `rgba(126, 197, 186, ${Math.min(0.26, 0.15 * glowBoost).toFixed(3)})`
      : `rgba(22, 24, 28, ${Math.min(0.22, 0.13 * glowBoost).toFixed(3)})`;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.setLineDash([]);

    // Orbiting telemetry node along elliptical transfer meridian
    const satAng = this.sweepAngle * 0.7;
    const sx = cx + Math.cos(satAng) * rx * Math.cos(-0.26) - Math.sin(satAng) * (rx * 0.44) * Math.sin(-0.26);
    const sy = cy + Math.cos(satAng) * rx * Math.sin(-0.26) + Math.sin(satAng) * (rx * 0.44) * Math.cos(-0.26);
    ctx.fillStyle =
      this.presetId === 'monochrome'
        ? `rgba(0, 0, 0, ${Math.min(0.52, 0.34 * glowBoost).toFixed(3)})`
        : dark
          ? `rgba(235, 176, 76, ${Math.min(0.62, 0.42 * glowBoost).toFixed(3)})`
          : `rgba(185, 58, 50, ${Math.min(0.52, 0.34 * glowBoost).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(sx, sy, 6.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawTelemetryMarkers(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dark: boolean,
    speedScale: number,
    glowBoost: number
  ): void {
    ctx.save();
    ctx.lineWidth = 0.95;
    for (let i = 0; i < this.markers.length; i += 1) {
      const m = this.markers[i];
      m.phase += m.speed * speedScale;
      const mx = m.xRatio * w + Math.cos(m.phase * 0.5) * 7 + this.smoothMouseX * 28 * m.depth;
      const my = m.yRatio * h + Math.sin(m.phase * 0.65) * 7 + this.smoothMouseY * 22 * m.depth;
      const pulse = 0.48 + 0.52 * (0.5 + 0.5 * Math.sin(m.phase));
      const baseAlpha = Math.min(dark ? 0.46 : 0.36, (dark ? 0.28 : 0.22) * pulse * glowBoost);

      if (dark) {
        ctx.strokeStyle =
          m.kind === 'diamond'
            ? `rgba(235, 176, 76, ${baseAlpha.toFixed(3)})`
            : `rgba(126, 197, 186, ${baseAlpha.toFixed(3)})`;
      } else if (this.presetId === 'monochrome') {
        ctx.strokeStyle =
          m.kind === 'diamond'
            ? `rgba(0, 0, 0, ${baseAlpha.toFixed(3)})`
            : `rgba(64, 64, 64, ${baseAlpha.toFixed(3)})`;
      } else {
        ctx.strokeStyle =
          m.kind === 'diamond'
            ? `rgba(185, 58, 50, ${baseAlpha.toFixed(3)})`
            : `rgba(22, 24, 28, ${baseAlpha.toFixed(3)})`;
      }

      const s = m.size;
      ctx.beginPath();
      if (m.kind === 'cross') {
        ctx.moveTo(mx - s, my);
        ctx.lineTo(mx + s, my);
        ctx.moveTo(mx, my - s);
        ctx.lineTo(mx, my + s);
      } else {
        ctx.moveTo(mx, my - s);
        ctx.lineTo(mx + s, my);
        ctx.lineTo(mx, my + s);
        ctx.lineTo(mx - s, my);
        ctx.closePath();
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawConstellationTethers(
    ctx: CanvasRenderingContext2D,
    dark: boolean,
    glowBoost: number
  ): void {
    const len = this.particles.length;
    if (len < 2) return;
    const maxDist = dark ? 118 : 142;
    const maxDistSq = maxDist * maxDist;
    const maxEdges = 42;
    let edgeCount = 0;

    const baseVerts: number[] = [];
    const warmVerts: number[] = [];

    for (let i = 0; i < len && edgeCount < maxEdges; i += 1) {
      const x1 = this.posX[i];
      const y1 = this.posY[i];
      for (let j = i + 1; j < len && edgeCount < maxEdges; j += 1) {
        const dx = this.posX[j] - x1;
        if (dx > maxDist || dx < -maxDist) continue;
        const dy = this.posY[j] - y1;
        if (dy > maxDist || dy < -maxDist) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 >= maxDistSq || d2 < 4) continue;

        edgeCount += 1;
        const isWarm = dark ? i % 7 === 0 || j % 7 === 0 : i % 5 === 0 || j % 5 === 0;
        const bucket = isWarm ? warmVerts : baseVerts;
        bucket.push(x1, y1, this.posX[j], this.posY[j]);
      }
    }

    if (edgeCount === 0) return;

    ctx.save();
    ctx.lineWidth = dark ? 0.72 : 0.65;
    const batchAlpha = Math.min(dark ? 0.13 : 0.10, (dark ? 0.11 : 0.085) * glowBoost);

    if (baseVerts.length > 0) {
      ctx.strokeStyle = dark
        ? this.presetId === 'stasis'
          ? 'rgba(173, 166, 154, 1)'
          : 'rgba(126, 197, 186, 1)'
        : this.presetId === 'rhine'
          ? 'rgba(99, 92, 82, 1)'
          : this.presetId === 'monochrome'
            ? 'rgba(82, 82, 82, 1)'
            : 'rgba(22, 24, 28, 1)';
      ctx.globalAlpha = batchAlpha;
      ctx.beginPath();
      for (let k = 0; k < baseVerts.length; k += 4) {
        ctx.moveTo(baseVerts[k], baseVerts[k + 1]);
        ctx.lineTo(baseVerts[k + 2], baseVerts[k + 3]);
      }
      ctx.stroke();
    }

    if (warmVerts.length > 0) {
      ctx.strokeStyle = dark
        ? this.presetId === 'stasis'
          ? 'rgba(235, 118, 38, 1)'
          : 'rgba(235, 176, 76, 1)'
        : this.presetId === 'rhine'
          ? 'rgba(227, 107, 34, 1)'
          : this.presetId === 'monochrome'
            ? 'rgba(0, 0, 0, 1)'
            : 'rgba(185, 58, 50, 1)';
      ctx.globalAlpha = batchAlpha * 1.15;
      ctx.beginPath();
      for (let k = 0; k < warmVerts.length; k += 4) {
        ctx.moveTo(warmVerts[k], warmVerts[k + 1]);
        ctx.lineTo(warmVerts[k + 2], warmVerts[k + 3]);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  private stepAndDrawMeteors(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dark: boolean,
    streaming: boolean,
    speedScale: number,
    glowBoost: number
  ): void {
    const maxMeteors = streaming ? 4 : 2;
    const spawnProb = (dark ? 0.013 : 0.0085) * speedScale;
    if (Math.random() < spawnProb && this.meteors.length < maxMeteors) {
      const baseSpeed = 5.2 + Math.random() * 3.0;
      this.meteors.push({
        x: Math.random() * w * 0.8 + w * 0.1,
        y: Math.random() * h * 0.38,
        vx: baseSpeed,
        vy: 2.0 + Math.random() * 1.5,
        life: 1.0,
        colorKind: Math.random() < 0.5 ? 'primary' : 'secondary',
      });
    }

    for (let m = this.meteors.length - 1; m >= 0; m -= 1) {
      const mt = this.meteors[m];
      const tailX = mt.x - mt.vx * 7.5;
      const tailY = mt.y - mt.vy * 7.5;
      const rgb = dark
        ? mt.colorKind === 'primary'
          ? '235, 176, 76'
          : '126, 197, 186'
        : this.presetId === 'monochrome'
          ? mt.colorKind === 'primary'
            ? '17, 17, 17'
            : '110, 110, 110'
          : mt.colorKind === 'primary'
            ? '185, 58, 50'
            : '220, 144, 44';

      const headAlpha = Math.min(dark ? 0.68 : 0.42, mt.life * (dark ? 0.52 : 0.34) * glowBoost);
      const grad = ctx.createLinearGradient(tailX, tailY, mt.x, mt.y);
      grad.addColorStop(0, `rgba(${rgb}, 0)`);
      grad.addColorStop(1, `rgba(${rgb}, ${headAlpha.toFixed(3)})`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = dark ? 1.35 : 1.05;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(mt.x, mt.y);
      ctx.stroke();

      // Tiny luminous telemetry head / drafting optical reticle
      ctx.fillStyle = `rgba(${rgb}, ${Math.min(0.85, headAlpha * 1.35).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(mt.x, mt.y, dark ? 1.3 : 1.0, 0, Math.PI * 2);
      ctx.fill();

      const stepMult = 0.72 + 0.28 * speedScale;
      mt.x += mt.vx * stepMult;
      mt.y += mt.vy * stepMult;
      mt.life -= 0.034 * (0.85 + 0.15 * speedScale);
      if (mt.life <= 0) this.meteors.splice(m, 1);
    }
  }

  private drawConcentricSurveyCanvas(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    isDark: boolean,
    speedScale: number,
    glowBoost: number
  ): void {
    this.sweepAngle = (this.sweepAngle + 0.0038 * speedScale) % (Math.PI * 2);
    const orangePrimary = isDark ? '235, 118, 38' : '224, 100, 30';
    const orangeLight = isDark ? '244, 168, 83' : '240, 156, 70';
    const orangeDeep = isDark ? '194, 73, 29' : '184, 66, 26';
    const stoneGray = isDark ? '173, 166, 154' : '94, 87, 78';

    ctx.save();
    const cx = w * 0.80 - this.smoothMouseX * 16;
    const cy = h * 0.76 - this.smoothMouseY * 12;
    const baseR = Math.max(150, Math.min(w, h) * 0.30);

    const rings: Array<[number, string, number, number[]]> = [
      [baseR * 1.18, orangeDeep, 1.3, []],
      [baseR * 1.02, orangeLight, 1.4, [48, 14, 24, 12]],
      [baseR * 0.84, stoneGray, 1.1, []],
      [baseR * 0.66, orangePrimary, 1.5, [86, 18, 36, 14]],
      [baseR * 0.42, orangeLight, 1.0, [4, 8]],
    ];

    for (let idx = 0; idx < rings.length; idx += 1) {
      const [rad, rgb, lw, dash] = rings[idx];
      ctx.beginPath();
      ctx.setLineDash(dash);
      const rot = idx % 2 === 0 ? this.sweepAngle * 0.28 : -this.sweepAngle * 0.22;
      ctx.arc(cx, cy, rad, rot, rot + Math.PI * 2);
      ctx.strokeStyle = `rgba(${rgb}, ${Math.min(0.24, (isDark ? 0.16 : 0.14) * glowBoost).toFixed(3)})`;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Batched major/minor degree tick belt around outer survey ring (2 draw calls instead of 36)
    const rotDelta = this.sweepAngle * 0.18;
    const cosD = Math.cos(rotDelta);
    const sinD = Math.sin(rotDelta);
    const rOut = baseR * 1.02;

    ctx.strokeStyle = `rgba(${orangePrimary}, 0.22)`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    const rMajIn = baseR * 0.94;
    for (let t = 0; t < SURVEY_TICK_COUNT; t += 3) {
      const ca = SURVEY_TICK_COS[t] * cosD - SURVEY_TICK_SIN[t] * sinD;
      const sa = SURVEY_TICK_SIN[t] * cosD + SURVEY_TICK_COS[t] * sinD;
      ctx.moveTo(cx + ca * rMajIn, cy + sa * rMajIn);
      ctx.lineTo(cx + ca * rOut, cy + sa * rOut);
    }
    ctx.stroke();

    ctx.strokeStyle = `rgba(${stoneGray}, 0.12)`;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    const rMinIn = baseR * 0.98;
    for (let t = 0; t < SURVEY_TICK_COUNT; t += 1) {
      if (t % 3 === 0) continue;
      const ca = SURVEY_TICK_COS[t] * cosD - SURVEY_TICK_SIN[t] * sinD;
      const sa = SURVEY_TICK_SIN[t] * cosD + SURVEY_TICK_COS[t] * sinD;
      ctx.moveTo(cx + ca * rMinIn, cy + sa * rMinIn);
      ctx.lineTo(cx + ca * rOut, cy + sa * rOut);
    }
    ctx.stroke();

    // Secondary counter-ring focal anchor upper-left
    const sx = w * 0.28 + this.smoothMouseX * 14;
    const sy = h * 0.22 + this.smoothMouseY * 12;
    const sr = Math.max(72, Math.min(w, h) * 0.13);
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${orangePrimary}, 0.15)`;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.beginPath();
    ctx.setLineDash([16, 10]);
    ctx.arc(sx, sy, sr * 1.24, -this.sweepAngle * 0.3, -this.sweepAngle * 0.3 + Math.PI * 1.65);
    ctx.strokeStyle = `rgba(${orangeDeep}, 0.16)`;
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawVintageTvCanvas(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    isDark: boolean,
    speedScale: number,
    glowBoost: number
  ): void {
    this.sweepAngle = (this.sweepAngle + 0.005 * speedScale) % (Math.PI * 2);
    ctx.save();
    const inkRgb = isDark ? '240, 240, 240' : '20, 20, 20';

    // Subtle monochrome CRT phosphorus snow flecks (strictly grayscale, low opacity)
    const count = Math.min(28, this.particles.length);
    for (let i = 0; i < count; i += 1) {
      const p = this.particles[i];
      p.phase += 0.08 * speedScale;
      const gx = ((p.x + Math.sin(p.phase) * 14 + w) % w);
      const gy = ((p.y + Math.cos(p.phase * 0.7) * 6 + h) % h);
      const a = Math.min(isDark ? 0.095 : 0.085, (0.03 + 0.04 * (0.5 + 0.5 * Math.sin(p.phase * 2.1))) * glowBoost);
      ctx.fillStyle = `rgba(${inkRgb}, ${a.toFixed(3)})`;
      ctx.fillRect(gx, gy, i % 3 === 0 ? 3 : 2, 1);
    }

    // Two subtle horizontal CRT vertical-hold sync hairlines
    const syncY1 = ((this.sweepAngle / (Math.PI * 2)) * h) % h;
    const syncY2 = (syncY1 + h * 0.5) % h;
    ctx.strokeStyle = `rgba(${inkRgb}, ${isDark ? 0.075 : 0.065})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, syncY1);
    ctx.lineTo(w, syncY1);
    ctx.moveTo(0, syncY2);
    ctx.lineTo(w, syncY2);
    ctx.stroke();

    // Gentle monochrome broadcast deflection target corner ticks
    const tx = w * 0.84 - this.smoothMouseX * 8;
    const ty = h * 0.80 - this.smoothMouseY * 8;
    ctx.strokeStyle = `rgba(${inkRgb}, ${isDark ? 0.11 : 0.09})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(tx, ty, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
