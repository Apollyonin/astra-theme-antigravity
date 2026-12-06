import React from 'react';
import { AbsoluteFill, OffthreadVideo, staticFile, useCurrentFrame } from 'remotion';
import { PALETTE, PHASES } from '../tokens';
import { AstraMark, EASE, FONT_MONO, FONT_UI, Grain, StageBackdrop, alpha, ramp } from '../lib/motion';

export const BOOT_MATRIX_DURATION = 180;

const COLS = 3;
const CARD_W = 584;
const CARD_H = 328;
const GAP_X = 28;
const GAP_Y = 26;
const GRID_LEFT = (1920 - (CARD_W * COLS + GAP_X * (COLS - 1))) / 2; // 56
const GRID_TOP = 216;

export const ShotBootMatrix: React.FC = () => {
  const frame = useCurrentFrame();
  const hdrIn = ramp(frame, 0, 14, EASE.snappy);
  const scalePush = 1 + 0.014 * ramp(frame, 20, BOOT_MATRIX_DURATION - 20, EASE.smooth);

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <StageBackdrop tone="dark" accent={PALETTE.ochre} vignette={0.6} />

      <AbsoluteFill style={{ transform: `scale(${scalePush.toFixed(4)})` }}>
        {/* Header Bar */}
        <div
          style={{
            position: 'absolute',
            left: GRID_LEFT,
            right: GRID_LEFT,
            top: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            opacity: hdrIn,
            transform: `translateY(${((1 - hdrIn) * 16).toFixed(2)}px)`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <AstraMark size={46} color={PALETTE.ochre} ringColor={PALETTE.crimson} />
            <div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 28, fontWeight: 700, letterSpacing: '0.16em', color: PALETTE.ochre }}>
                SIX TELEMETRY BOOT SPLASHES · 6.0S LIVE CAPTURE
              </div>
              <div style={{ fontSize: 58, fontWeight: 800, color: PALETTE.cream, letterSpacing: '-0.02em', lineHeight: 1.08, marginTop: 4 }}>
                六大孤星相位 · 六套 6.0 秒开屏全开
              </div>
            </div>
          </div>

          <div
            style={{
              padding: '14px 26px',
              borderRadius: 12,
              background: alpha('#1f232c', 0.9),
              border: `1px solid ${alpha(PALETTE.ochre, 0.35)}`,
              fontFamily: FONT_MONO,
              fontSize: 32,
              fontWeight: 700,
              color: PALETTE.cream,
            }}
          >
            01–06 SYNC
          </div>
        </div>

        {/* 3x2 Live Simultaneous Video Grid */}
        {PHASES.map((phase, i) => {
          const col = i % COLS;
          const row = Math.floor(i / COLS);
          const x = GRID_LEFT + col * (CARD_W + GAP_X);
          const y = GRID_TOP + row * (CARD_H + 54 + GAP_Y);
          const delay = i * 3;
          const cardIn = ramp(frame, delay, 12, EASE.snappy);
          const comet = ramp(frame, delay + 4, 14, EASE.out);
          const cometAlpha = Math.max(0, 1 - ramp(frame, delay + 18, 12, EASE.out));

          return (
            <div
              key={phase.id}
              style={{
                position: 'absolute',
                left: x,
                top: y,
                width: CARD_W,
                opacity: cardIn,
                transform: `translateY(${((1 - cardIn) * 20).toFixed(2)}px) scale(${(0.95 + 0.05 * cardIn).toFixed(4)})`,
              }}
            >
              {/* Video Frame */}
              <div
                style={{
                  position: 'relative',
                  width: CARD_W,
                  height: CARD_H,
                  borderRadius: 14,
                  overflow: 'hidden',
                  background: '#0d0f13',
                  border: `1.5px solid ${alpha(phase.stageAccent, 0.45)}`,
                  boxShadow: `0 18px 40px -16px rgba(0,0,0,0.75), 0 0 28px ${alpha(phase.stageAccent, 0.12)}`,
                }}
              >
                <OffthreadVideo
                  src={staticFile(phase.clipBoot)}
                  muted
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />

                {/* Top corner pill */}
                <div
                  style={{
                    position: 'absolute',
                    left: 14,
                    top: 12,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '5px 12px',
                    borderRadius: 8,
                    background: 'rgba(12,14,18,0.82)',
                    border: `1px solid ${alpha(phase.stageAccent, 0.5)}`,
                  }}
                >
                  <span style={{ width: 9, height: 9, borderRadius: 5, background: phase.stageAccent }} />
                  <span style={{ fontFamily: FONT_MONO, fontSize: 22, fontWeight: 700, color: '#f4f2ea' }}>
                    {phase.code} · {phase.polarity}
                  </span>
                </div>

                {/* Comet Perimeter Stroke on entry */}
                {cometAlpha > 0.01 && (
                  <svg
                    width={CARD_W}
                    height={CARD_H}
                    viewBox={`0 0 ${CARD_W} ${CARD_H}`}
                    style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: cometAlpha }}
                  >
                    <rect
                      x={1.5}
                      y={1.5}
                      width={CARD_W - 3}
                      height={CARD_H - 3}
                      rx={14}
                      fill="none"
                      stroke={phase.stageAccent}
                      strokeWidth={3}
                      strokeLinecap="round"
                      pathLength={100}
                      strokeDasharray="24 76"
                      strokeDashoffset={24 - comet * 100}
                    />
                  </svg>
                )}
              </div>

              {/* Clean legible label strip below each card */}
              <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px' }}>
                <div style={{ fontSize: 32, fontWeight: 700, color: phase.stageAccent, letterSpacing: '-0.01em' }}>
                  {phase.zhName}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[phase.bg, phase.accent, phase.ochre, phase.teal].map((sw, k) => (
                    <span
                      key={k}
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 4,
                        background: sw,
                        border: '1px solid rgba(255,255,255,0.22)',
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </AbsoluteFill>
      <Grain opacity={0.04} />
    </AbsoluteFill>
  );
};
