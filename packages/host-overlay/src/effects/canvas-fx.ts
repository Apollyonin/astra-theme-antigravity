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

  public setMouseOffset(nx: number, ny: number): void {
    this.mouseX = nx;
    this.mouseY = ny;
  }

  public stop(): void {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  public start(
    enabled: boolean,
    motion: boolean,
    getPreset: () => PhasePreset
  ): void {
    this.stop();
    if (!enabled || !motion || isPrefersReducedMotion() || document.hidden) return;

    const canvas = document.getElementById('adastra-fx-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = (): { w: number; h: number } => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    };

    const seed = (w: number, h: number, dark: boolean): void => {
      const count = dark ? 76 : 28;
      this.particles = [];
      this.posX = new Array(count).fill(0);
      this.posY = new Array(count).fill(0);
      for (let i = 0; i < count; i += 1) {
        this.particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: dark ? 0.7 + Math.random() * 1.5 : 1.8 + Math.random() * 4.4,
          vx: (Math.random() - 0.5) * (dark ? 0.14 : 0.22),
          vy: dark ? -(0.04 + Math.random() * 0.12) : -(0.12 + Math.random() * 0.28),
          a: 0.2 + Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2,
          depth: 0.4 + Math.random() * 0.8,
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

    const frame = (ts: number): void => {
      if (document.hidden || isPrefersReducedMotion() || !canvas.isConnected) {
        this.rafId = 0;
        return;
      }
      this.rafId = window.requestAnimationFrame(frame);
      if (ts - this.lastFrame < 32) return;
      this.lastFrame = ts;
      if (document.documentElement.classList.contains('adastra-booting')) return;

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
      const streaming = document.documentElement.getAttribute('data-astra-streaming') === '1';
      this.streamFactor += ((streaming ? 1.8 : 1.0) - this.streamFactor) * 0.08;
      const speedScale = this.streamFactor;
      const glowBoost = (1 + (this.streamFactor - 1) * 0.45) * 1.28;

      // Spring-lerp parallax coordinates for fluid, weighty cursor response
      this.smoothMouseX += (this.mouseX - this.smoothMouseX) * 0.14;
      this.smoothMouseY += (this.mouseY - this.smoothMouseY) * 0.14;

      ctx.clearRect(0, 0, w, h);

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

      // Particle droplets / stars
      for (let i = 0; i < this.particles.length; i += 1) {
        const p = this.particles[i];
        const px = this.posX[i];
        const py = this.posY[i];
        const alpha = Math.min(0.88, p.a * (0.65 + 0.35 * Math.sin(p.phase)) * glowBoost);

        if (dark) {
          const isStasis = pid === 'stasis';
          const isAccent = i % 7 === 0;
          const isTealParticle = i % 11 === 0;
          ctx.fillStyle = isStasis
            ? `${isAccent ? 'rgba(235, 118, 38, ' : isTealParticle ? 'rgba(120, 172, 162, ' : 'rgba(173, 166, 154, '}${alpha.toFixed(2)})`
            : `${isAccent ? 'rgba(235, 176, 76, ' : 'rgba(244, 242, 234, '}${alpha.toFixed(2)})`;
          ctx.beginPath();
          if (isStasis && i % 4 === 0) {
            ctx.rect(px - p.r, py - p.r, p.r * 2, p.r * 2);
          } else {
            ctx.arc(px, py, p.r, 0, Math.PI * 2);
          }
          ctx.fill();
          if (isAccent && (this.streamFactor > 1.15 || isStasis)) {
            ctx.fillStyle = isStasis
              ? `rgba(235, 118, 38, ${(alpha * 0.24).toFixed(2)})`
              : `rgba(235, 176, 76, ${(alpha * 0.22).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(px, py, p.r * 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (pid === 'rhine') {
          ctx.strokeStyle = `${i % 4 === 0 ? 'rgba(227, 107, 34, ' : i % 7 === 0 ? 'rgba(122, 169, 159, ' : 'rgba(99, 92, 82, '}${(alpha * 0.56).toFixed(2)})`;
          ctx.fillStyle = `rgba(242, 236, 223, ${(alpha * 0.58).toFixed(2)})`;
          ctx.lineWidth = 0.95;
          const sz = p.r * 1.45;
          ctx.strokeRect(px - sz * 0.5, py - sz * 0.5, sz, sz);
        } else if (pid === 'monochrome') {
          ctx.strokeStyle = `${i % 5 === 0 ? 'rgba(0, 0, 0, ' : 'rgba(64, 64, 64, '}${(alpha * 0.52).toFixed(2)})`;
          ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.62).toFixed(2)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.strokeStyle = `${i % 5 === 0 ? 'rgba(185, 58, 50, ' : 'rgba(22, 24, 28, '}${(alpha * 0.52).toFixed(2)})`;
          ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.56).toFixed(2)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Periodic luminous telemetry meteors (both dark starlight & light optical drafting streaks)
      this.stepAndDrawMeteors(ctx, w, h, dark, streaming, speedScale, glowBoost);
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

    // Delicate degree ticks around orbital focus
    const tickCount = 24;
    for (let t = 0; t < tickCount; t += 1) {
      const ang = (t / tickCount) * Math.PI * 2;
      const major = t % 3 === 0;
      const innerR = fr - (major ? 7 : 3.5);
      ctx.beginPath();
      ctx.moveTo(fx + Math.cos(ang) * innerR, fy + Math.sin(ang) * innerR);
      ctx.lineTo(fx + Math.cos(ang) * fr, fy + Math.sin(ang) * fr);
      ctx.strokeStyle = major
        ? this.presetId === 'monochrome'
          ? 'rgba(0, 0, 0, 0.20)'
          : dark
            ? 'rgba(235, 176, 76, 0.22)'
            : 'rgba(185, 58, 50, 0.18)'
        : this.presetId === 'monochrome'
          ? 'rgba(0, 0, 0, 0.11)'
          : dark
            ? 'rgba(126, 197, 186, 0.14)'
            : 'rgba(22, 24, 28, 0.11)';
      ctx.lineWidth = major ? 1 : 0.7;
      ctx.stroke();
    }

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
    const alphaCap = dark ? 0.18 : 0.14;

    ctx.save();
    ctx.lineWidth = dark ? 0.72 : 0.65;
    for (let i = 0; i < len; i += 1) {
      const x1 = this.posX[i];
      const y1 = this.posY[i];
      for (let j = i + 1; j < len; j += 1) {
        const dx = this.posX[j] - x1;
        if (dx > maxDist || dx < -maxDist) continue;
        const dy = this.posY[j] - y1;
        if (dy > maxDist || dy < -maxDist) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 >= maxDistSq || d2 < 4) continue;

        const factor = 1 - Math.sqrt(d2) / maxDist;
        const lineAlpha = Math.min(alphaCap, factor * factor * (dark ? 0.145 : 0.11) * glowBoost);
        if (lineAlpha < 0.012) continue;

        if (dark) {
          const isStasis = this.presetId === 'stasis';
          const warm = i % 7 === 0 || j % 7 === 0;
          ctx.strokeStyle = isStasis
            ? `${warm ? 'rgba(235, 118, 38, ' : 'rgba(173, 166, 154, '}${lineAlpha.toFixed(3)})`
            : `${warm ? 'rgba(235, 176, 76, ' : 'rgba(126, 197, 186, '}${lineAlpha.toFixed(3)})`;
        } else if (this.presetId === 'rhine') {
          const orange = i % 5 === 0 || j % 5 === 0;
          ctx.strokeStyle = `${orange ? 'rgba(227, 107, 34, ' : 'rgba(99, 92, 82, '}${lineAlpha.toFixed(3)})`;
        } else if (this.presetId === 'monochrome') {
          const heavy = i % 5 === 0 || j % 5 === 0;
          ctx.strokeStyle = `${heavy ? 'rgba(0, 0, 0, ' : 'rgba(82, 82, 82, '}${lineAlpha.toFixed(3)})`;
        } else {
          const vermilion = i % 5 === 0 || j % 5 === 0;
          ctx.strokeStyle = `${vermilion ? 'rgba(185, 58, 50, ' : 'rgba(22, 24, 28, '}${lineAlpha.toFixed(3)})`;
        }
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(this.posX[j], this.posY[j]);
        ctx.stroke();
      }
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
}
