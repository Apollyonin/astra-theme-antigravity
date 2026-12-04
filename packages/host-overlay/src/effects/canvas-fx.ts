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
  private mouseX = 0;
  private mouseY = 0;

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

      const { w, h } = resize();
      const cur = getPreset();
      const dark = cur.polarity === 'dark';
      if (this.mode !== cur.polarity) {
        this.mode = cur.polarity;
        seed(w, h, dark);
      }

      ctx.clearRect(0, 0, w, h);

      ctx.save();
      ctx.beginPath();
      ctx.arc(
        w * 0.78 + this.mouseX * 8,
        h * 1.48 + this.mouseY * 6,
        h * 0.86,
        Math.PI * 1.08,
        Math.PI * 1.92
      );
      ctx.strokeStyle = dark ? 'rgba(126, 197, 186, 0.14)' : 'rgba(22, 24, 28, 0.08)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();

      for (let i = 0; i < this.particles.length; i += 1) {
        const p = this.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.phase += 0.03;
        if (p.y < -12) p.y = h + 12;
        if (p.x < -12) p.x = w + 12;
        if (p.x > w + 12) p.x = -12;

        const px = p.x + this.mouseX * 14 * p.depth;
        const py = p.y + this.mouseY * 10 * p.depth;
        const alpha = p.a * (0.65 + 0.35 * Math.sin(p.phase));

        if (dark) {
          ctx.fillStyle = `${i % 7 === 0 ? 'rgba(235, 176, 76, ' : 'rgba(244, 242, 234, '}${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = `${i % 5 === 0 ? 'rgba(185, 58, 50, ' : 'rgba(22, 24, 28, '}${(alpha * 0.38).toFixed(2)})`;
          ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.45).toFixed(2)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      if (dark && Math.random() < 0.012 && this.meteors.length < 2) {
        this.meteors.push({
          x: Math.random() * w * 0.8 + w * 0.1,
          y: Math.random() * h * 0.35,
          vx: 5.5 + Math.random() * 3,
          vy: 2.2 + Math.random() * 1.5,
          life: 1.0,
        });
      }

      for (let m = this.meteors.length - 1; m >= 0; m -= 1) {
        const mt = this.meteors[m];
        ctx.strokeStyle = `rgba(235, 176, 76, ${(mt.life * 0.55).toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(mt.x, mt.y);
        ctx.lineTo(mt.x - mt.vx * 6, mt.y - mt.vy * 6);
        ctx.stroke();
        mt.x += mt.vx;
        mt.y += mt.vy;
        mt.life -= 0.04;
        if (mt.life <= 0) this.meteors.splice(m, 1);
      }
    };

    this.rafId = window.requestAnimationFrame(frame);
  }
}
