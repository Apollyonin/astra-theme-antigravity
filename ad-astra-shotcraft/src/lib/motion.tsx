import React from 'react';
import { AbsoluteFill, Easing, interpolate, spring, staticFile, useCurrentFrame } from 'remotion';
import { FONT_STACK, PALETTE } from '../tokens';

export const EASE = {
  linear: (t: number) => t,
  out: Easing.out(Easing.cubic),
  snappy: Easing.bezier(0.22, 1, 0.36, 1),
  swift: Easing.bezier(0.32, 0.94, 0.6, 1),
  smooth: Easing.bezier(0.33, 0, 0.2, 1),
  overshoot: Easing.bezier(0.3, 1.4, 0.45, 1),
  exit: Easing.in(Easing.cubic),
} as const;

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const ramp = (frame: number, start: number, dur: number, ease: (t: number) => number = EASE.out) =>
  dur <= 0 ? (frame >= start ? 1 : 0) : interpolate(frame, [start, start + dur], [0, 1], { ...CLAMP, easing: ease });

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const springAt = (frame: number, at: number, cfg: { damping: number; stiffness: number; mass?: number }) =>
  frame < at
    ? 0
    : spring({
        frame: frame - at,
        fps: 30,
        config: { damping: cfg.damping, stiffness: cfg.stiffness, mass: cfg.mass ?? 1 },
      });

export const velocity = (fn: (f: number) => number, f: number, dt = 0.5) => (fn(f + dt) - fn(f - dt)) / (2 * dt);

export const alpha = (hex: string, a: number) => {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
};

export const FontLoader: React.FC = () => (
  <style>{`
    @font-face {
      font-family: 'AdAstraArchivo';
      src: url('${staticFile('fonts/archivo-latin-700-normal.woff2')}') format('woff2');
      font-weight: 700;
      font-style: normal;
    }
    @font-face {
      font-family: 'AdAstraArchivo';
      src: url('${staticFile('fonts/archivo-latin-800-normal.woff2')}') format('woff2');
      font-weight: 800;
      font-style: normal;
    }
    @font-face {
      font-family: 'AdAstraSpace';
      src: url('${staticFile('fonts/space-grotesk-latin-500-normal.woff2')}') format('woff2');
      font-weight: 500;
      font-style: normal;
    }
    @font-face {
      font-family: 'AdAstraSpace';
      src: url('${staticFile('fonts/space-grotesk-latin-700-normal.woff2')}') format('woff2');
      font-weight: 700;
      font-style: normal;
    }
    @font-face {
      font-family: 'AdAstraMono';
      src: url('${staticFile('fonts/ibm-plex-mono-latin-400-normal.woff2')}') format('woff2');
      font-weight: 400;
      font-style: normal;
    }
    @font-face {
      font-family: 'AdAstraMono';
      src: url('${staticFile('fonts/ibm-plex-mono-latin-600-normal.woff2')}') format('woff2');
      font-weight: 600;
      font-style: normal;
    }
    @font-face {
      font-family: 'AdAstraMono';
      src: url('${staticFile('fonts/ibm-plex-mono-latin-700-normal.woff2')}') format('woff2');
      font-weight: 700;
      font-style: normal;
    }
    @font-face {
      font-family: 'AdAstraShare';
      src: url('${staticFile('fonts/share-tech-mono-latin-400-normal.woff2')}') format('woff2');
      font-weight: 400;
      font-style: normal;
    }
  `}</style>
);

export const AstraMark: React.FC<{ size?: number; color?: string; ringColor?: string }> = ({
  size = 44,
  color = PALETTE.ochre,
  ringColor = PALETTE.crimson,
}) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none" style={{ flexShrink: 0 }}>
    <circle cx={32} cy={32} r={26} stroke={color} strokeWidth={2.2} strokeDasharray="130 28" />
    <ellipse cx={32} cy={32} rx={29} ry={11} transform="rotate(-24 32 32)" stroke={ringColor} strokeWidth={2} />
    <path d="M32 10 L35.5 28.5 L54 32 L35.5 35.5 L32 54 L28.5 35.5 L10 32 L28.5 28.5 Z" fill={color} />
  </svg>
);

export const SpeedBlur: React.FC<{
  vx?: number;
  vy?: number;
  amount?: number;
  max?: number;
  children: React.ReactNode;
}> = ({ vx = 0, vy = 0, amount = 0.08, max = 28, children }) => {
  const spd = Math.hypot(vx, vy) * amount;
  const clamped = Math.min(max, spd);
  if (clamped < 0.6) return <>{children}</>;
  const filter = `blur(${clamped.toFixed(2)}px)`;
  return <div style={{ position: 'absolute', inset: 0, filter }}>{children}</div>;
};

export const Grain: React.FC<{ opacity?: number; blend?: React.CSSProperties['mixBlendMode'] }> = ({
  opacity = 0.045,
  blend = 'overlay',
}) => {
  const f = useCurrentFrame();
  const ox = ((f * 37) % 120) - 60;
  const oy = ((f * 53) % 120) - 60;
  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        opacity,
        mixBlendMode: blend,
        backgroundImage:
          'repeating-radial-gradient(circle at 17% 32%, rgba(255,255,255,0.16) 0, rgba(0,0,0,0.12) 1px, transparent 2px)',
        backgroundSize: '4px 4px',
        backgroundPosition: `${ox}px ${oy}px`,
      }}
    />
  );
};

export const StageBackdrop: React.FC<{
  tone?: 'dark' | 'light';
  accent?: string;
  vignette?: number;
}> = ({ tone = 'dark', accent = PALETTE.ochre, vignette = 0.5 }) => {
  const base = tone === 'dark' ? PALETTE.dark : PALETTE.paper;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', backgroundColor: base }}>
      <AbsoluteFill
        style={{
          background:
            tone === 'dark'
              ? `radial-gradient(ellipse 80% 55% at 50% 8%, ${alpha(accent, 0.14)} 0%, transparent 65%)`
              : `radial-gradient(ellipse 80% 60% at 50% 10%, rgba(255,255,255,0.75) 0%, ${alpha(accent, 0.07)} 55%, transparent 80%)`,
        }}
      />
      <AbsoluteFill
        style={{
          background:
            tone === 'dark'
              ? `radial-gradient(ellipse 95% 95% at 50% 50%, transparent 50%, rgba(6,8,10,${vignette}) 100%)`
              : `radial-gradient(ellipse 95% 95% at 50% 50%, transparent 58%, rgba(30,24,18,${vignette * 0.25}) 100%)`,
        }}
      />
    </AbsoluteFill>
  );
};

export const DustMotes: React.FC<{ count?: number; color?: string; opacityScale?: number; seed?: number }> = ({
  count = 24,
  color = '#ffeec8',
  opacityScale = 1,
  seed = 1,
}) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {Array.from({ length: count }, (_, i) => {
        const x0 = ((i * 439 + seed * 173) % 1920);
        const y0 = ((i * 613 + seed * 271) % 1920);
        const rise = 0.35 + (i % 5) * 0.14;
        const y = (((y0 - f * rise) % 1920) + 1920) % 1920;
        const x = x0 + Math.sin(f * (0.02 + (i % 3) * 0.008) + i) * (8 + (i % 4) * 4);
        const size = 2.4 + (i % 3) * 1.1;
        const tw = 0.65 + 0.35 * Math.sin(f * 0.19 + i * 1.7);
        const op = (0.3 + ((i * 7) % 5) * 0.09) * tw * opacityScale;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: size,
              height: size,
              borderRadius: '50%',
              background: color,
              opacity: op,
              boxShadow: `0 0 ${size * 3}px ${alpha(color, 0.65)}`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

export const HudCorners: React.FC<{ color?: string; inset?: number }> = ({
  color = PALETTE.ochre,
  inset = 24,
}) => (
  <div style={{ position: 'absolute', inset, pointerEvents: 'none', opacity: 0.72 }}>
    {[
      { top: 0, left: 0, borderTop: `2px solid ${color}`, borderLeft: `2px solid ${color}` },
      { top: 0, right: 0, borderTop: `2px solid ${color}`, borderRight: `2px solid ${color}` },
      { bottom: 0, left: 0, borderBottom: `2px solid ${color}`, borderLeft: `2px solid ${color}` },
      { bottom: 0, right: 0, borderBottom: `2px solid ${color}`, borderRight: `2px solid ${color}` },
    ].map((s, idx) => (
      <div key={idx} style={{ position: 'absolute', width: 22, height: 22, ...s }} />
    ))}
  </div>
);

export const SafeWordRise: React.FC<{
  words: string[];
  start?: number;
  gap?: number;
  each?: number;
  style?: React.CSSProperties;
}> = ({ words, start = 0, gap = 3, each = 12, style }) => {
  const f = useCurrentFrame();
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.18em', ...style }}>
      {words.map((w, i) => {
        const t = ramp(f, start + i * gap, each, EASE.snappy);
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              opacity: t,
              transform: `translateY(${((1 - t) * 24).toFixed(2)}px)`,
              filter: t < 0.99 ? `blur(${((1 - t) * 5).toFixed(2)}px)` : undefined,
            }}
          >
            {w}
          </span>
        );
      })}
    </span>
  );
};

export const FONT_UI = FONT_STACK.sans;
export const FONT_HEAD = FONT_STACK.display;
export const FONT_MONO = FONT_STACK.mono;
