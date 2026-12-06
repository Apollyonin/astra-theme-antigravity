import React from 'react';
import { AbsoluteFill, OffthreadVideo, staticFile, useCurrentFrame } from 'remotion';
import { PALETTE, PHASES } from '../tokens';
import { AstraMark, EASE, FONT_MONO, FONT_UI, Grain, StageBackdrop, alpha, ramp } from '../lib/motion';

export const PAIR_STAGE_DURATION = 110;

// Strict Douyin 9:16 Safe Zone: y = 248..1656px (clears top 12% & bottom 13% UI overlays)
const FRAME_W = 944;
const FRAME_H = 531; // strict 16:9 native crop, zero clipping distortion

export const ShotPairDecks: React.FC<{ pairIndex: 0 | 1 | 2 }> = ({ pairIndex }) => {
  const frame = useCurrentFrame();
  const pA = PHASES[pairIndex * 2];     // 0 -> RL-01, 2 -> RL-03, 4 -> RL-05
  const pB = PHASES[pairIndex * 2 + 1]; // 1 -> RL-02, 3 -> RL-04, 5 -> RL-06

  const hdrIn = ramp(frame, 0, 12, EASE.snappy);
  const topIn = ramp(frame, 4, 14, EASE.snappy);
  const botIn = ramp(frame, 10, 14, EASE.snappy);
  const push = 1 + 0.015 * ramp(frame, 20, PAIR_STAGE_DURATION - 20, EASE.smooth);

  const pairLabels = [
    { group: 'PHASE 01 / 02', sub: '白昼特里蒙 × 星荚破穹' },
    { group: 'PHASE 03 / 04', sub: '莱茵先驱 × 静止大厅' },
    { group: 'PHASE 05 / 06', sub: '单色保存者 × 弗里斯顿石棺' },
  ][pairIndex];

  const renderDeck = (phase: (typeof PHASES)[number], progress: number, delay: number, topY: number) => {
    const comet = ramp(frame, delay + 4, 16, EASE.out);
    const cometFade = 1 - ramp(frame, delay + 18, 12, EASE.out);

    return (
      <div
        style={{
          position: 'absolute',
          left: (1080 - FRAME_W) / 2,
          top: topY,
          width: FRAME_W,
          opacity: progress,
          transform: `translateY(${((1 - progress) * 28).toFixed(2)}px) scale(${(0.96 + 0.04 * progress).toFixed(4)})`,
        }}
      >
        {/* Top Metadata Strip above video */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span
              style={{
                padding: '6px 14px',
                borderRadius: 8,
                background: phase.stageAccent,
                color: '#111317',
                fontFamily: FONT_MONO,
                fontSize: 30,
                fontWeight: 700,
              }}
            >
              {phase.code}
            </span>
            <span style={{ fontSize: 40, fontWeight: 800, color: '#f4f2ea' }}>{phase.zhName}</span>
          </div>
          <span
            style={{
              padding: '6px 14px',
              borderRadius: 8,
              background: alpha('#1d212a', 0.9),
              border: `1px solid ${alpha(phase.stageAccent, 0.45)}`,
              fontFamily: FONT_MONO,
              fontSize: 28,
              fontWeight: 700,
              color: phase.stageAccent,
            }}
          >
            {phase.polarity}
          </span>
        </div>

        {/* Live 16:9 OffthreadVideo Boot Splash */}
        <div
          style={{
            position: 'relative',
            width: FRAME_W,
            height: FRAME_H,
            borderRadius: 18,
            overflow: 'hidden',
            background: '#0b0c10',
            border: `2px solid ${alpha(phase.stageAccent, 0.55)}`,
            boxShadow: `0 22px 48px -18px rgba(0,0,0,0.85), 0 0 34px ${alpha(phase.stageAccent, 0.16)}`,
          }}
        >
          <OffthreadVideo
            src={staticFile(phase.clipBoot)}
            muted
            startFrom={36}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          {cometFade > 0.01 && (
            <svg
              width={FRAME_W}
              height={FRAME_H}
              viewBox={`0 0 ${FRAME_W} ${FRAME_H}`}
              style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: cometFade }}
            >
              <rect
                x={2}
                y={2}
                width={FRAME_W - 4}
                height={FRAME_H - 4}
                rx={18}
                fill="none"
                stroke={phase.stageAccent}
                strokeWidth={4}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="24 76"
                strokeDashoffset={24 - comet * 100}
              />
            </svg>
          )}
        </div>

        {/* Epigraph + Token Swatch Bar */}
        <div
          style={{
            marginTop: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div
            style={{
              fontSize: 27,
              fontWeight: 600,
              color: '#c9c6bc',
              whiteSpace: 'nowrap',
              maxWidth: 760,
            }}
          >
            {phase.epigraph}
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            {[phase.bg, phase.accent, phase.ochre, phase.teal].map((c, idx) => (
              <span
                key={idx}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  background: c,
                  border: '1px solid rgba(255,255,255,0.28)',
                }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <StageBackdrop tone="dark" accent={pB.stageAccent} vignette={0.62} />

      <AbsoluteFill style={{ transform: `scale(${push.toFixed(4)})` }}>
        {/* Top Safe-Zone Group Title (y = 248) */}
        <div
          style={{
            position: 'absolute',
            left: 68,
            right: 68,
            top: 238,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            opacity: hdrIn,
            transform: `translateY(${((1 - hdrIn) * 16).toFixed(2)}px)`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <AstraMark size={44} color={pB.stageAccent} ringColor={pA.stageAccent} />
            <div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 30, fontWeight: 700, color: PALETTE.ochre, letterSpacing: '0.14em' }}>
                {pairLabels.group} · 6.0S BOOT
              </div>
              <div style={{ fontSize: 56, fontWeight: 800, color: PALETTE.cream, lineHeight: 1.08 }}>
                {pairLabels.sub}
              </div>
            </div>
          </div>
        </div>

        {/* Strictly Two Simultaneous Decks inside Safe Zone (y = 356 .. 1656) */}
        {renderDeck(pA, topIn, 4, 356)}
        {renderDeck(pB, botIn, 10, 1044)}
      </AbsoluteFill>
      <Grain opacity={0.045} />
    </AbsoluteFill>
  );
};
