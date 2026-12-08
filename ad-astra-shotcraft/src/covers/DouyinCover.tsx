import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { PALETTE, PHASES } from '../tokens';
import { AstraMark, FONT_MONO, FONT_UI, FontLoader, Grain, StageBackdrop, alpha } from '../lib/motion';

export const DouyinCover: React.FC = () => (
  <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
    <FontLoader />
    <StageBackdrop tone="dark" accent={PALETTE.crimson} vignette={0.58} />

    {/* Safe Zone Vertical Cover (y = 248..1656) */}
    <div style={{ position: 'absolute', left: 68, right: 68, top: 248 }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 14,
          padding: '10px 24px',
          borderRadius: 12,
          background: PALETTE.crimson,
          color: '#f4f2ea',
          fontFamily: FONT_MONO,
          fontSize: 32,
          fontWeight: 700,
          letterSpacing: '0.1em',
        }}
      >
        <AstraMark size={32} color="#f4f2ea" ringColor={PALETTE.ochre} />
        开源免费 · LONE TRAIL v1.0
      </div>

      <div style={{ marginTop: 28, fontSize: 108, fontWeight: 800, color: PALETTE.cream, lineHeight: 1.06, letterSpacing: '-0.02em' }}>
        孤星工业美学
        <br />
        <span style={{ color: PALETTE.ochre }}>装进 AI IDE</span>
      </div>

      <div style={{ marginTop: 22, fontSize: 48, fontWeight: 700, color: '#dad6ca', lineHeight: 1.25 }}>
        6套双极配色 × 6秒开屏 × 独立中控台
      </div>
    </div>

    {/* Stacked Pair 1/2 Showcase + Live Studio Card */}
    <div style={{ position: 'absolute', left: 68, right: 68, top: 750 }}>
      {/* Upper Feature Deck: Starfield Nocturne */}
      <div
        style={{
          position: 'relative',
          width: 944,
          height: 360,
          borderRadius: 20,
          overflow: 'hidden',
          border: `3px solid ${PALETTE.crimson}`,
          boxShadow: `0 28px 60px rgba(0,0,0,0.85), 0 0 42px ${alpha(PALETTE.crimson, 0.25)}`,
        }}
      >
        <Img src={staticFile(PHASES[1].texBoot)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        <div
          style={{
            position: 'absolute',
            left: 20,
            top: 18,
            padding: '8px 18px',
            borderRadius: 8,
            background: 'rgba(17,19,23,0.9)',
            border: `1.5px solid ${PALETTE.crimson}`,
            fontFamily: FONT_MONO,
            fontSize: 28,
            fontWeight: 700,
            color: PALETTE.ochre,
          }}
        >
          6.0S TELEMETRY BOOT · RL-02 AD ASTRA
        </div>
      </div>

      {/* Bottom Split: Daylight Trimount + Ad Astra Studio */}
      <div style={{ marginTop: 22, display: 'flex', gap: 20 }}>
        <div
          style={{
            flex: 1,
            height: 290,
            borderRadius: 18,
            overflow: 'hidden',
            position: 'relative',
            border: `2.5px solid ${PALETTE.ochre}`,
          }}
        >
          <Img src={staticFile(PHASES[0].texBoot)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          <div
            style={{
              position: 'absolute',
              left: 14,
              bottom: 14,
              padding: '6px 14px',
              borderRadius: 8,
              background: 'rgba(17,19,23,0.9)',
              fontFamily: FONT_MONO,
              fontSize: 24,
              fontWeight: 700,
              color: PALETTE.ochre,
            }}
          >
            RL-01 · 白昼穹顶
          </div>
        </div>

        <div
          style={{
            flex: 1,
            height: 290,
            borderRadius: 18,
            overflow: 'hidden',
            position: 'relative',
            border: `2.5px solid ${PALETTE.teal}`,
          }}
        >
          <Img src={staticFile('textures/02-flight-control-studio.png')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          <div
            style={{
              position: 'absolute',
              left: 14,
              bottom: 14,
              padding: '6px 14px',
              borderRadius: 8,
              background: 'rgba(17,19,23,0.9)',
              fontFamily: FONT_MONO,
              fontSize: 24,
              fontWeight: 700,
              color: PALETTE.teal,
            }}
          >
            TRACK B · 中控台
          </div>
        </div>
      </div>
    </div>

    {/* Bottom Safe-Zone Callout Strip */}
    <div
      style={{
        position: 'absolute',
        left: 68,
        right: 68,
        top: 1500,
        height: 108,
        borderRadius: 54,
        background: PALETTE.paper,
        color: PALETTE.ink,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 18,
        fontSize: 40,
        fontWeight: 800,
        boxShadow: '0 22px 48px rgba(0,0,0,0.65)',
      }}
    >
      <AstraMark size={44} color={PALETTE.crimson} ringColor={PALETTE.ink} />
      100% 原生零代理 · 一键无损还原
    </div>
    <Grain opacity={0.04} />
  </AbsoluteFill>
);
