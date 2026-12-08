import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { PALETTE, PHASES } from '../tokens';
import { AstraMark, EASE, FONT_MONO, FONT_UI, Grain, StageBackdrop, alpha, ramp } from '../lib/motion';

export const BENTO_DESIGN_DURATION = 118;

const AMBER = PALETTE.ochre;
const FIRST = 10;
const GAP = 9;
const CELL_H = 342;
const GUT = 28;
const U = 500;
const ROW_W = U * 3 + GUT * 2;
const LEFT = (1920 - ROW_W) / 2;
const TOP = 232;
const WIDTHS = [
  [1.22, 0.89, 0.89],
  [0.89, 0.89, 1.22],
];

const CELLS = WIDTHS.flatMap((row, r) => {
  let x = LEFT;
  return row.map((k) => {
    const w = Math.round(k * U);
    const c = { x, y: TOP + r * (CELL_H + GUT), w };
    x += w + GUT;
    return c;
  });
});

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const ShotBentoDesign: React.FC = () => {
  const frame = useCurrentFrame();
  const push = interpolate(frame, [74, 106], [1, 1.032], { ...CLAMP, easing: Easing.bezier(0.33, 0, 0.2, 1) });
  const titleLit = interpolate(frame, [2, 18], [0.3, 1], { ...CLAMP, easing: Easing.out(Easing.quad) });
  const allLit = interpolate(frame, [FIRST + 5 * GAP + 6, FIRST + 5 * GAP + 26], [0, 1], { ...CLAMP, easing: Easing.out(Easing.quad) });

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <StageBackdrop tone="dark" accent={AMBER} vignette={0.55} />
      <AbsoluteFill
        style={{
          background: 'radial-gradient(ellipse 52% 42% at 50% 62%, rgba(235,176,76,0.11), rgba(235,176,76,0) 70%)',
          opacity: 0.3 + 0.7 * allLit,
        }}
      />

      <div style={{ position: 'absolute', inset: 0, transform: `scale(${push.toFixed(5)})`, transformOrigin: '960px 540px' }}>
        {/* Header */}
        <div style={{ position: 'absolute', left: LEFT, right: LEFT, top: 62, opacity: titleLit }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <AstraMark size={40} color={AMBER} ringColor={PALETTE.crimson} />
            <span style={{ fontFamily: FONT_MONO, fontSize: 32, fontWeight: 700, letterSpacing: '0.14em', color: AMBER }}>
              DIETER RAMS × NASA-PUNK DESIGN SYSTEM
            </span>
          </div>
          <div style={{ marginTop: 8, fontSize: 60, fontWeight: 800, letterSpacing: '-0.02em', color: PALETTE.cream, lineHeight: 1.08 }}>
            双极六相位色彩体系 · 精密工业质感
          </div>
        </div>

        {/* 6 Bento Cells with comet stroke & ZERO epigraph truncation */}
        {PHASES.map((phase, i) => {
          const start = FIRST + i * GAP;
          const { x, y, w } = CELLS[i];
          const draw = interpolate(frame, [start, start + 8], [0, 1], { ...CLAMP, easing: EASE.out });
          const strokeFade = interpolate(frame, [start + 12, start + 24], [1, 0.42], { ...CLAMP, easing: EASE.out });
          const ring = interpolate(frame, [start + 2, start + 10], [0, 1], { ...CLAMP, easing: EASE.out });
          const lit = interpolate(frame, [start + 5, start + 13], [0, 1], { ...CLAMP, easing: EASE.out });
          const rise = interpolate(frame, [start + 5, start + 13], [0, 1], { ...CLAMP, easing: EASE.overshoot });
          const opacity = 0.18 + 0.82 * lit;
          const ty = 18 * (1 - rise);
          const pulse = lit * (1 - lit) * 4;
          const head = 100 * draw;
          const strokeClr = phase.stageAccent;

          return (
            <div key={phase.id} style={{ position: 'absolute', left: x, top: y, width: w, height: CELL_H }}>
              <div
                style={{
                  position: 'relative',
                  width: w,
                  height: CELL_H,
                  borderRadius: 16,
                  overflow: 'hidden',
                  opacity,
                  transform: `translateY(${ty.toFixed(2)}px)`,
                  background: '#171a20',
                  border: `1px solid ${alpha(strokeClr, 0.25)}`,
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08), 0 20px 44px -18px rgba(0,0,0,0.75)',
                }}
              >
                <Img
                  src={staticFile(phase.texFx)}
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 0,
                    width: '50%',
                    height: '100%',
                    objectFit: 'cover',
                    opacity: 0.36,
                    maskImage: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.8) 42%, black 100%)',
                    WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.8) 42%, black 100%)',
                  }}
                />

                <div
                  style={{
                    position: 'relative',
                    padding: '22px 26px',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    boxSizing: 'border-box',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span
                      style={{
                        padding: '5px 12px',
                        borderRadius: 6,
                        background: strokeClr,
                        color: '#111317',
                        fontFamily: FONT_MONO,
                        fontSize: 22,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {phase.code} // {phase.enName}
                    </span>
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: 6,
                        background: 'rgba(17,19,23,0.88)',
                        fontFamily: FONT_MONO,
                        fontSize: 26,
                        fontWeight: 700,
                        color: strokeClr,
                      }}
                    >
                      {phase.polarity}
                    </span>
                  </div>

                  <div>
                    <div style={{ fontSize: 38, fontWeight: 800, color: '#f4f2ea', letterSpacing: '-0.01em' }}>
                      {phase.zhName}
                    </div>
                    <div
                      style={{
                        fontSize: 28,
                        fontWeight: 500,
                        color: '#d4d7df',
                        marginTop: 8,
                        lineHeight: 1.28,
                        maxWidth: '96%',
                      }}
                    >
                      {phase.epigraph}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {[phase.bg, phase.bg2, phase.accent, phase.ochre, phase.teal].map((hex, k) => (
                      <div
                        key={k}
                        style={{
                          width: 32,
                          height: 20,
                          borderRadius: 5,
                          background: hex,
                          border: '1px solid rgba(255,255,255,0.28)',
                        }}
                      />
                    ))}
                    <span
                      style={{
                        marginLeft: 8,
                        padding: '4px 10px',
                        borderRadius: 6,
                        background: 'rgba(17,19,23,0.88)',
                        fontFamily: FONT_MONO,
                        fontSize: 24,
                        fontWeight: 700,
                        color: strokeClr,
                      }}
                    >
                      {phase.accent.toUpperCase()}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: 16,
                    pointerEvents: 'none',
                    background: `radial-gradient(90% 70% at 50% 0%, ${alpha(strokeClr, 0.18 * pulse)}, transparent 70%)`,
                  }}
                />
              </div>

              {draw > 0 && (
                <svg
                  width={w}
                  height={CELL_H}
                  viewBox={`0 0 ${w} ${CELL_H}`}
                  style={{ position: 'absolute', left: 0, top: ty, overflow: 'visible', pointerEvents: 'none' }}
                >
                  <rect
                    x={1}
                    y={1}
                    width={w - 2}
                    height={CELL_H - 2}
                    rx={16}
                    fill="none"
                    stroke={strokeClr}
                    strokeWidth={1.6}
                    pathLength={100}
                    strokeDasharray={100}
                    strokeDashoffset={100 * (1 - draw)}
                    opacity={ring * strokeFade}
                  />
                  <rect
                    x={1.5}
                    y={1.5}
                    width={w - 3}
                    height={CELL_H - 3}
                    rx={16}
                    fill="none"
                    stroke="#ffeec8"
                    strokeWidth={3}
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray="22 78"
                    strokeDashoffset={22 - head}
                    opacity={1 - ramp(frame, start + 8, 9, EASE.linear)}
                  />
                </svg>
              )}
            </div>
          );
        })}
      </div>
      <Grain opacity={0.045} />
    </AbsoluteFill>
  );
};
