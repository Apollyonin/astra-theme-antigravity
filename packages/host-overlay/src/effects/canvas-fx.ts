import type { PhaseId, PhasePreset } from '@ad-astra/design-tokens';

export function isPrefersReducedMotion(): boolean {
  try {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

const IDLE_SLEEP_MS = 14000;
const ACTIVE_FRAME_MS = 33; // ~30fps cap for cool GPU/CPU budget

interface PresetShaderPalette {
  bg: [number, number, number];
  bg2: [number, number, number];
  accent: [number, number, number];
  secondary: [number, number, number];
  mote: [number, number, number];
  isDark: number;
}

const PRESET_SHADERS: Record<PhaseId, PresetShaderPalette> = {
  lunar: {
    bg: [0.955, 0.938, 0.896],
    bg2: [0.912, 0.888, 0.836],
    accent: [0.745, 0.275, 0.215],
    secondary: [0.875, 0.625, 0.295],
    mote: [0.46, 0.40, 0.34],
    isDark: 0.0,
  },
  starfield: {
    bg: [0.048, 0.074, 0.125],
    bg2: [0.084, 0.122, 0.195],
    accent: [0.895, 0.675, 0.325],
    secondary: [0.425, 0.720, 0.680],
    mote: [0.86, 0.91, 0.96],
    isDark: 1.0,
  },
  rhine: {
    bg: [0.938, 0.914, 0.862],
    bg2: [0.888, 0.854, 0.785],
    accent: [0.865, 0.395, 0.155],
    secondary: [0.915, 0.615, 0.245],
    mote: [0.42, 0.34, 0.26],
    isDark: 0.0,
  },
  stasis: {
    bg: [0.068, 0.065, 0.062],
    bg2: [0.112, 0.092, 0.080],
    accent: [0.920, 0.455, 0.150],
    secondary: [0.950, 0.690, 0.355],
    mote: [0.95, 0.82, 0.66],
    isDark: 1.0,
  },
  monochrome: {
    bg: [0.905, 0.905, 0.894],
    bg2: [0.842, 0.842, 0.828],
    accent: [0.32, 0.33, 0.35],
    secondary: [0.56, 0.57, 0.58],
    mote: [0.22, 0.23, 0.24],
    isDark: 0.0,
  },
  cathode: {
    bg: [0.058, 0.062, 0.068],
    bg2: [0.102, 0.108, 0.118],
    accent: [0.84, 0.84, 0.80],
    secondary: [0.56, 0.58, 0.62],
    mote: [0.90, 0.90, 0.88],
    isDark: 1.0,
  },
};

const VERT_SRC = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Volumetric FBM atmospheric field + curved orbital horizon caustics + 3 bokeh light orbs + parallax dust motes + temporal anti-banding grain
const FRAG_SRC = `
precision mediump float;
uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uMouse;
uniform vec3 uBg;
uniform vec3 uBg2;
uniform vec3 uAccent;
uniform vec3 uSecondary;
uniform vec3 uMote;
uniform float uIsDark;
uniform float uStream;
uniform float uMoteStrength;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += amp * noise(p);
    p = rot * p * 2.02 + vec2(4.3, 1.7);
    amp *= 0.5;
  }
  return v;
}

float moteLayer(vec2 uv, float scale, float speed, float t) {
  vec2 gv = uv * scale + vec2(t * speed, -t * speed * 0.45);
  vec2 id = floor(gv);
  vec2 f = fract(gv) - 0.5;
  float rnd = hash21(id);
  vec2 offs = vec2(rnd - 0.5, fract(rnd * 34.17) - 0.5) * 0.68;
  float d = length(f - offs);
  float twinkle = 0.55 + 0.45 * sin(t * (1.2 + rnd * 2.4) + rnd * 19.0);
  float spark = smoothstep(0.065, 0.008, d) * step(0.82, rnd) * twinkle;
  return spark;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 q = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 pq = q + uMouse * 0.045;

  float t = uTime * 0.075;
  float streamBoost = 1.0 + (uStream - 1.0) * 0.55;

  // Base vertical + diagonal atmospheric tone
  float gradT = clamp(uv.y * 0.72 + uv.x * 0.28, 0.0, 1.0);
  vec3 col = mix(uBg2, uBg, gradT);

  // Layered FBM atmospheric clouds / mineral wash
  float f1 = fbm(pq * 1.45 + vec2(t, -t * 0.62));
  float f2 = fbm(pq * 2.75 - vec2(t * 0.85, t * 0.45) + f1 * 0.65);
  float mist = smoothstep(0.24, 0.88, f1 * 0.6 + f2 * 0.4);
  float mistStrength = mix(0.075, 0.16, uIsDark) * streamBoost;
  col = mix(col, mix(uSecondary, uAccent, f2), mist * mistStrength);

  // Curved orbital horizon caustic glow
  float arcY = pq.y + 0.22 - 0.18 * cos(pq.x * 1.35 + t * 0.45);
  float horizon = exp(-pow(arcY * 3.8, 2.0));
  float caustic = exp(-pow((arcY - 0.05 * sin(pq.x * 3.1 - t * 1.2)) * 9.5, 2.0));
  col = mix(col, uSecondary, horizon * mix(0.085, 0.17, uIsDark) * streamBoost);
  col += (uAccent - uBg) * caustic * mix(0.055, 0.13, uIsDark) * streamBoost;

  // Three drifting volumetric bokeh / orbital light orbs
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 center = vec2(
      sin(t * (0.48 + fi * 0.15) + fi * 2.15) * (0.36 * aspect * 0.65),
      cos(t * (0.36 + fi * 0.12) + fi * 1.40) * 0.30
    );
    float dist = length(pq - center);
    float orb = exp(-dist * dist * (7.5 + fi * 3.2));
    vec3 orbTint = (i == 1) ? uSecondary : uAccent;
    float orbAmp = mix(0.075, 0.16, uIsDark) * (1.0 - fi * 0.18) * streamBoost;
    col = mix(col, orbTint, clamp(orb * orbAmp, 0.0, 0.35));
  }

  // Procedural parallax dust / star motes
  if (uMoteStrength > 0.01) {
    float mFar = moteLayer(pq + uMouse * 0.02, 7.5, 0.04, uTime);
    float mNear = moteLayer(pq + uMouse * 0.06, 4.5, 0.08, uTime);
    float motes = (mFar * 0.55 + mNear * 0.9) * uMoteStrength * mix(0.24, 0.68, uIsDark);
    col = mix(col, uMote, clamp(motes, 0.0, 0.85));
  }

  // Polarity-aware optical framing (never darkens light themes into muddy gray)
  float radial = length(q * vec2(0.75, 1.0));
  float edge = smoothstep(0.42, 1.18, radial);
  vec3 edgeTarget = mix(uBg2 * 0.965, uBg * 0.68, uIsDark);
  col = mix(col, edgeTarget, edge * mix(0.22, 0.38, uIsDark));

  // Subtle temporal film grain dither to eliminate 8-bit gradient banding
  float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 61.7) - 0.5) * mix(0.014, 0.022, uIsDark);
  col += grain;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 0.72);
}
`;

interface GlLocations {
  aPos: number;
  uResolution: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uMouse: WebGLUniformLocation | null;
  uBg: WebGLUniformLocation | null;
  uBg2: WebGLUniformLocation | null;
  uAccent: WebGLUniformLocation | null;
  uSecondary: WebGLUniformLocation | null;
  uMote: WebGLUniformLocation | null;
  uIsDark: WebGLUniformLocation | null;
  uStream: WebGLUniformLocation | null;
  uMoteStrength: WebGLUniformLocation | null;
}

function lerp3(cur: [number, number, number], target: [number, number, number], k: number): void {
  cur[0] += (target[0] - cur[0]) * k;
  cur[1] += (target[1] - cur[1]) * k;
  cur[2] += (target[2] - cur[2]) * k;
}

export class CanvasFxController {
  private timerId = 0;
  private resizeTimerId = 0;
  private running = false;
  private sleeping = false;
  private windowFocused = true;
  private lowPowerStatic = false;
  private staticPreset: PhaseId | null = null;
  private lastActivityTs = performance.now();
  private pauseUntilTs = 0;
  private mouseX = 0;
  private mouseY = 0;
  private smoothX = 0;
  private smoothY = 0;
  private streamSmooth = 1.0;

  private canvas: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private locs: GlLocations | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private contextLost = false;
  private getPresetFn: (() => PhasePreset) | null = null;

  // Smooth interpolated palette state for buttery theme crossfades
  private curBg: [number, number, number] = [...PRESET_SHADERS.lunar.bg];
  private curBg2: [number, number, number] = [...PRESET_SHADERS.lunar.bg2];
  private curAccent: [number, number, number] = [...PRESET_SHADERS.lunar.accent];
  private curSec: [number, number, number] = [...PRESET_SHADERS.lunar.secondary];
  private curMote: [number, number, number] = [...PRESET_SHADERS.lunar.mote];
  private curDark = 0.0;
  private paletteInitialized = false;

  private onContextLostBound = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.releaseGl();
  };

  private onContextRestoredBound = () => {
    this.contextLost = false;
    this.initGl();
    this.wake();
  };

  private onResizeBound = () => {
    if (this.resizeTimerId) window.clearTimeout(this.resizeTimerId);
    this.resizeTimerId = window.setTimeout(() => {
      this.resizeTimerId = 0;
      this.resize();
      if (this.running && this.getPresetFn) {
        this.renderOnce(this.getPresetFn(), true);
      }
    }, 120);
  };

  public setMouseOffset(x: number, y: number): void {
    this.mouseX = Math.max(-1, Math.min(1, x));
    this.mouseY = Math.max(-1, Math.min(1, y));
    this.wake();
  }

  public wake(): void {
    this.lastActivityTs = performance.now();
    if (this.running && this.sleeping && !this.lowPowerStatic && !document.hidden && this.windowFocused) {
      this.sleeping = false;
      this.tick();
    }
  }

  public setWindowFocused(focused: boolean): void {
    this.windowFocused = focused;
    if (focused) {
      this.wake();
    } else if (this.timerId) {
      window.clearTimeout(this.timerId);
      this.timerId = 0;
      this.sleeping = true;
    }
  }

  public pauseFor(ms: number): void {
    this.pauseUntilTs = Math.max(this.pauseUntilTs, performance.now() + Math.max(0, ms));
  }

  private detachListeners(): void {
    window.removeEventListener('resize', this.onResizeBound);
    if (this.canvas) {
      this.canvas.removeEventListener('webglcontextlost', this.onContextLostBound);
      this.canvas.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    }
  }

  private releaseGl(): void {
    if (this.gl) {
      if (this.buffer) this.gl.deleteBuffer(this.buffer);
      if (this.program) this.gl.deleteProgram(this.program);
    }
    this.buffer = null;
    this.program = null;
    this.locs = null;
    this.gl = null;
  }

  public stop(releaseBuffer = false): void {
    this.running = false;
    this.sleeping = false;
    this.lowPowerStatic = false;
    this.staticPreset = null;
    this.getPresetFn = null;
    if (this.timerId) {
      window.clearTimeout(this.timerId);
      this.timerId = 0;
    }
    if (this.resizeTimerId) {
      window.clearTimeout(this.resizeTimerId);
      this.resizeTimerId = 0;
    }
    this.detachListeners();
    this.releaseGl();
    this.ctx2d = null;
    if (releaseBuffer && this.canvas) {
      this.canvas.width = 0;
      this.canvas.height = 0;
    }
    this.canvas = null;
  }

  public start(
    enabled: boolean,
    motion: boolean,
    getPreset: () => PhasePreset,
    lowPower = false
  ): void {
    if (!enabled) {
      this.stop(true);
      return;
    }

    const c = document.getElementById('adastra-fx-canvas') as HTMLCanvasElement | null;
    if (!c) return;

    const isStaticMode = !motion || lowPower || isPrefersReducedMotion();

    // If already running on the same canvas, just update mode & trigger an immediate wake/render
    if (this.running && this.canvas === c) {
      this.getPresetFn = getPreset;
      if (isStaticMode && this.lowPowerStatic && this.staticPreset === getPreset().id) return;
      this.lowPowerStatic = isStaticMode;
      this.lastActivityTs = performance.now();
      if (isStaticMode) {
        if (this.timerId) {
          window.clearTimeout(this.timerId);
          this.timerId = 0;
        }
        this.sleeping = true;
        this.renderOnce(getPreset(), true);
      } else {
        this.sleeping = false;
        if (!this.timerId) this.tick();
      }
      return;
    }

    this.stop(false);
    this.canvas = c;
    this.getPresetFn = getPreset;
    this.running = true;
    this.lowPowerStatic = isStaticMode;
    this.lastActivityTs = performance.now();

    c.addEventListener('webglcontextlost', this.onContextLostBound);
    c.addEventListener('webglcontextrestored', this.onContextRestoredBound);
    window.addEventListener('resize', this.onResizeBound, { passive: true });

    // Keep the effect surface genuinely transparent. Canvas 2D gives us crisp
    // high-DPI drafting geometry and avoids a full-frame opaque shader wash.
    this.ctx2d = c.getContext('2d', { alpha: true, desynchronized: true });
    this.resize();
    if (!this.ctx2d) {
      this.initGl();
    }

    this.renderOnce(getPreset(), true);
    if (!isStaticMode && !document.hidden && this.windowFocused) {
      this.scheduleNext();
    } else {
      this.sleeping = true;
    }
  }

  private resize(): void {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, this.gl ? 1.25 : 1.5);
    const w = Math.max(320, window.innerWidth || 1280);
    const h = Math.max(240, window.innerHeight || 800);
    const pw = Math.floor(w * dpr);
    const ph = Math.floor(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }
    if (this.ctx2d) {
      this.ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  private initGl(): void {
    if (!this.canvas) return;
    const gl = this.canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    });
    if (!gl) return;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const compile = (type: number, src: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return;
    }

    const buf = gl.createBuffer();
    if (!buf) {
      gl.deleteProgram(prog);
      return;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    this.gl = gl;
    this.program = prog;
    this.buffer = buf;
    this.locs = {
      aPos: gl.getAttribLocation(prog, 'aPos'),
      uResolution: gl.getUniformLocation(prog, 'uResolution'),
      uTime: gl.getUniformLocation(prog, 'uTime'),
      uMouse: gl.getUniformLocation(prog, 'uMouse'),
      uBg: gl.getUniformLocation(prog, 'uBg'),
      uBg2: gl.getUniformLocation(prog, 'uBg2'),
      uAccent: gl.getUniformLocation(prog, 'uAccent'),
      uSecondary: gl.getUniformLocation(prog, 'uSecondary'),
      uMote: gl.getUniformLocation(prog, 'uMote'),
      uIsDark: gl.getUniformLocation(prog, 'uIsDark'),
      uStream: gl.getUniformLocation(prog, 'uStream'),
      uMoteStrength: gl.getUniformLocation(prog, 'uMoteStrength'),
    };
  }

  private tick(): void {
    if (!this.running || !this.canvas || !this.getPresetFn) return;
    if (this.lowPowerStatic) {
      this.sleeping = true;
      return;
    }
    const now = performance.now();
    if (document.hidden || !this.windowFocused) {
      this.sleeping = true;
      return;
    }
    if (now < this.pauseUntilTs) {
      this.scheduleNext();
      return;
    }
    if (document.documentElement.getAttribute('data-astra-streaming') === '1') this.lastActivityTs = now;
    if (now - this.lastActivityTs > IDLE_SLEEP_MS) {
      this.sleeping = true;
      return;
    }

    this.renderOnce(this.getPresetFn(), false);
    this.scheduleNext();
  }

  private renderOnce(preset: PhasePreset, snapPalette: boolean): void {
    if (!this.canvas) return;
    this.staticPreset = this.lowPowerStatic ? preset.id : null;
    const now = this.lowPowerStatic ? 0 : performance.now();
    const target = PRESET_SHADERS[preset.id] ?? PRESET_SHADERS.lunar;

    if (snapPalette || !this.paletteInitialized) {
      this.curBg = [...target.bg];
      this.curBg2 = [...target.bg2];
      this.curAccent = [...target.accent];
      this.curSec = [...target.secondary];
      this.curMote = [...target.mote];
      this.curDark = target.isDark;
      this.paletteInitialized = true;
    } else {
      const k = 0.085;
      lerp3(this.curBg, target.bg, k);
      lerp3(this.curBg2, target.bg2, k);
      lerp3(this.curAccent, target.accent, k);
      lerp3(this.curSec, target.secondary, k);
      lerp3(this.curMote, target.mote, k);
      this.curDark += (target.isDark - this.curDark) * k;
    }

    this.smoothX += (this.mouseX - this.smoothX) * 0.08;
    this.smoothY += (this.mouseY - this.smoothY) * 0.08;
    const isStreaming = document.documentElement?.hasAttribute('data-astra-streaming') ? 1.75 : 1.0;
    this.streamSmooth += (isStreaming - this.streamSmooth) * 0.1;

    if (this.lowPowerStatic) {
      this.smoothX = this.smoothY = 0;
      this.streamSmooth = 1;
    }
    if (this.ctx2d) {
      this.renderFallback2D(now * 0.001, preset.id);
    } else if (this.gl && this.program && this.locs && !this.contextLost) {
      const gl = this.gl;
      const L = this.locs;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.useProgram(this.program);
      gl.uniform2f(L.uResolution, this.canvas.width, this.canvas.height);
      gl.uniform1f(L.uTime, now * 0.001);
      gl.uniform2f(L.uMouse, this.smoothX, this.smoothY);
      gl.uniform3f(L.uBg, this.curBg[0], this.curBg[1], this.curBg[2]);
      gl.uniform3f(L.uBg2, this.curBg2[0], this.curBg2[1], this.curBg2[2]);
      gl.uniform3f(L.uAccent, this.curAccent[0], this.curAccent[1], this.curAccent[2]);
      gl.uniform3f(L.uSecondary, this.curSec[0], this.curSec[1], this.curSec[2]);
      gl.uniform3f(L.uMote, this.curMote[0], this.curMote[1], this.curMote[2]);
      gl.uniform1f(L.uIsDark, this.curDark);
      gl.uniform1f(L.uStream, this.streamSmooth);
      gl.uniform1f(L.uMoteStrength, this.lowPowerStatic ? 0.35 : 1.0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.enableVertexAttribArray(L.aPos);
      gl.vertexAttribPointer(L.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  private renderFallback2D(sec: number, presetId: PhaseId): void {
    if (!this.ctx2d) return;
    const ctx = this.ctx2d;
    const w = Math.max(320, window.innerWidth || 1280);
    const h = Math.max(240, window.innerHeight || 800);
    const rgbStr = (c: [number, number, number], a: number) =>
      `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a.toFixed(3)})`;
    // Transparent NASA-punk instrument plate composited behind #root (z-index: -1).
    ctx.clearRect(0, 0, w, h);

    const isDark = this.curDark > 0.5;
    const pxOff = this.smoothX * 14;
    const pyOff = this.smoothY * 10;
    const streamBoost = this.streamSmooth;
    const accent = rgbStr(this.curAccent, isDark ? 0.56 : 0.46);
    const secondary = rgbStr(this.curSec, isDark ? 0.44 : 0.34);
    const ink = rgbStr(this.curMote, isDark ? 0.40 : 0.28);
    const muted = rgbStr(this.curMote, isDark ? 0.18 : 0.14);

    // 1. Subtle directional instrument illumination (pure transparent radial glow — never opaque)
    const cx = w * 0.58 + pxOff;
    const cy = h * 0.50 + pyOff;
    const haloR = Math.min(w, h) * 0.56;
    const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, haloR);
    halo.addColorStop(0, rgbStr(this.curAccent, (isDark ? 0.11 : 0.055) * streamBoost));
    halo.addColorStop(0.45, rgbStr(this.curSec, (isDark ? 0.055 : 0.03) * streamBoost));
    halo.addColorStop(1, rgbStr(this.curSec, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);

    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';

    // 2. Batched calibrated vernier perimeter ticks & corner fiducial crosses
    ctx.strokeStyle = muted;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let x = 24; x < w - 24; x += 28) {
      const major = (x - 24) % 140 === 0;
      const len = major ? 9 : 4.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, len);
      ctx.moveTo(x, h);
      ctx.lineTo(x, h - len);
    }
    for (let y = 24; y < h - 24; y += 28) {
      const major = (y - 24) % 140 === 0;
      const len = major ? 9 : 4.5;
      ctx.moveTo(0, y);
      ctx.lineTo(len, y);
      ctx.moveTo(w, y);
      ctx.lineTo(w - len, y);
    }
    ctx.stroke();

    ctx.strokeStyle = secondary;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [fx, fy] of [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22]]) {
      ctx.moveTo(fx - 7, fy);
      ctx.lineTo(fx + 7, fy);
      ctx.moveTo(fx, fy - 7);
      ctx.lineTo(fx, fy + 7);
    }
    ctx.stroke();

    // 3. Sweeping collimator radar fan + calibrated orbital azimuth ring
    const colR = Math.min(w, h) * 0.29;
    const sweepA = sec * 0.16;
    ctx.save();
    ctx.translate(cx, cy);
    const fanGrad = ctx.createRadialGradient(0, 0, colR * 0.15, 0, 0, colR);
    fanGrad.addColorStop(0, rgbStr(this.curAccent, 0));
    fanGrad.addColorStop(0.7, rgbStr(this.curAccent, (isDark ? 0.08 : 0.045) * streamBoost));
    fanGrad.addColorStop(1, rgbStr(this.curSec, 0));
    ctx.fillStyle = fanGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, colR, sweepA - 0.55, sweepA);
    ctx.closePath();
    ctx.fill();

    // Precision 48-tick azimuth collar (batched single path)
    ctx.strokeStyle = muted;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let t = 0; t < 48; t += 1) {
      const ang = (t / 48) * Math.PI * 2 + sec * 0.012;
      const major = t % 12 === 0;
      const r0 = colR * (major ? 0.94 : 0.975);
      const r1 = colR * (major ? 1.04 : 1.01);
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
    }
    ctx.stroke();

    // Engraved inserts share the azimuth origin and leave the host surface transparent.
    ctx.save();
    ctx.lineWidth = 1;
    if (presetId === 'lunar' || presetId === 'rhine') {
      const pitch = colR / (presetId === 'rhine' ? 8 : 5);
      ctx.beginPath();
      ctx.arc(0, 0, colR * .92, 0, Math.PI * 2);
      ctx.clip();
      ctx.beginPath();
      for (let i = -8; i <= 8; i++) {
        ctx.moveTo(i * pitch, -colR);
        ctx.lineTo(i * pitch, colR);
        ctx.moveTo(-colR, i * pitch);
        ctx.lineTo(colR, i * pitch);
      }
      ctx.setLineDash(presetId === 'lunar' ? [2, 5] : [9, 3]);
      ctx.stroke();
    } else if (presetId === 'stasis') {
      ctx.strokeStyle = secondary;
      for (let i = 0; i < 3; i++) {
        ctx.lineWidth = i === 1 ? 3 : 1;
        ctx.beginPath();
        for (let j = 0; j < 6; j++) {
          const angle = j * Math.PI / 3 + i * .15;
          const radius = colR * (.42 + .09 * i);
          ctx.moveTo(radius * Math.cos(angle), radius * Math.sin(angle));
          ctx.arc(0, 0, radius, angle, angle + .94);
        }
        ctx.stroke();
      }
    } else if (presetId === 'starfield') {
      ctx.strokeStyle = 'rgba(235,185,99,.52)';
      ctx.rotate(-.29);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w * .30, 0);
      ctx.lineTo(w * .30 - 8, -4);
      ctx.moveTo(w * .30, 0);
      ctx.lineTo(w * .30 - 8, 4);
      ctx.stroke();
    } else {
      // Seven luminance steps and inverse registration strip for the 525i plate.
      const step = Math.max(5, Math.round(colR / 9));
      ctx.translate(-3.5 * step, -colR * .72);
      ctx.fillStyle = ink;
      for (let i = 0; i < 7; i++) {
        ctx.globalAlpha = 1 - i / 8;
        ctx.fillRect(i * step, 0, step - 1, step * 1.4);
        ctx.globalAlpha = (i + 1) / 8;
        ctx.fillRect(i * step, step * 1.4 + 2, step - 1, 3);
      }
    }
    ctx.restore();

    // 4. Dual inclined orbital trajectories + phosphor wake arcs + moving telemetry relay pips
    ctx.rotate(-0.18);
    for (let i = 0; i < 2; i += 1) {
      const rx = w * (0.30 + i * 0.06);
      const ry = h * (0.125 + i * 0.032);
      const rot = i ? 0.28 : -0.11;
      ctx.save();
      ctx.rotate(rot);
      ctx.strokeStyle = i === 0 ? accent : secondary;
      ctx.globalAlpha = isDark ? 0.42 : 0.34;
      ctx.lineWidth = i === 0 ? 1.05 : 0.8;
      ctx.setLineDash(i === 0 ? [] : [5, 7]);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Orbiting telemetry relay pip + fading phosphor wake
      const a = sec * (i ? -0.26 : 0.34) + i * 2.4;
      ctx.strokeStyle = i === 0 ? accent : secondary;
      ctx.globalAlpha = isDark ? 0.65 : 0.48;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, a - (i ? -0.35 : 0.35), a, i === 1);
      ctx.stroke();

      const px = Math.cos(a) * rx;
      const py = Math.sin(a) * ry;
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      ctx.arc(px, py, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = i === 0 ? accent : secondary;
      ctx.fillRect(px - 2.2, py - 2.2, 4.4, 4.4);
      ctx.restore();
    }
    ctx.restore();

    // 5. Preset-specific depth micro-stars (starfield / stasis) or batched CRT phosphor scanlines (cathode / monochrome)
    ctx.globalAlpha = 1;
    if (presetId === 'starfield' || presetId === 'stasis') {
      const count = presetId === 'starfield' ? 42 : 26;
      for (let i = 0; i < count; i += 1) {
        const sx = (((i * 197 + 43) % 1000) / 1000) * w + pxOff * (0.3 + (i % 3) * 0.25);
        const sy = (((i * 311 + 89) % 1000) / 1000) * h + pyOff * (0.3 + (i % 3) * 0.25);
        const tw = 0.55 + 0.45 * Math.sin(sec * (0.9 + (i % 4) * 0.35) + i * 1.7);
        ctx.fillStyle = rgbStr(i % 4 === 0 ? this.curAccent : this.curMote, (isDark ? 0.48 : 0.22) * tw);
        ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1.3, i % 5 === 0 ? 2 : 1.3);
      }
    } else if (presetId === 'cathode' || presetId === 'monochrome') {
      ctx.strokeStyle = rgbStr(this.curMote, presetId === 'cathode' ? 0.075 : 0.045);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let y = 2; y < h; y += 4) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
      // Traveling subtle electron-beam scan bar on cathode
      if (presetId === 'cathode' && !this.lowPowerStatic) {
        const barY = ((sec * 42) % (h + 80)) - 40;
        const barGrad = ctx.createLinearGradient(0, barY - 28, 0, barY + 28);
        barGrad.addColorStop(0, 'rgba(226,224,216,0)');
        barGrad.addColorStop(0.5, 'rgba(226,224,216,0.065)');
        barGrad.addColorStop(1, 'rgba(226,224,216,0)');
        ctx.fillStyle = barGrad;
        ctx.fillRect(0, barY - 28, w, 56);
      }
    }

    // 6. Crisp resolved monospace instrument callouts (no CSS var() inside Canvas ctx.font!)
    ctx.font = '600 10px "JetBrains Mono Variable", "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = ink;
    const legend = {
      lunar: 'SELENE // SURVEY GRID', rhine: 'RHINE // DATUM 08',
      starfield: 'APOGEE SYNC // INC 51.6°', stasis: 'CORE // CONTAINMENT',
      monochrome: 'SMPTE // 525i · LUMA', cathode: '525i // PHOSPHOR SYNC',
    }[presetId];
    ctx.fillText(legend, Math.min(w - 180, cx + w * 0.18), Math.max(42, cy - h * 0.16));
    ctx.fillText('RHINE LAB · TRM-01 // ORBITAL PLATE', Math.max(24, cx - w * 0.30), Math.min(h - 46, cy + h * 0.22));
    ctx.fillText(`SEC-04  ·  359°N  ·  ALT 408.2 KM  ·  ${presetId.toUpperCase()}`, 26, h - 22);
    ctx.globalAlpha = 1;
  }

  private scheduleNext(): void {
    if (!this.running || this.sleeping || this.lowPowerStatic) return;
    if (this.timerId) return;
    this.timerId = window.setTimeout(() => {
      this.timerId = 0;
      this.tick();
    }, ACTIVE_FRAME_MS);
  }
}

