import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { PALETTE, PHASES } from '../tokens';
import { AstraMark, FONT_HEAD, FONT_MONO, FONT_UI, FontLoader, Grain, StageBackdrop, alpha } from '../lib/motion';

export const BilibiliCover: React.FC = () => (
  <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
    <FontLoader />
    <StageBackdrop tone="dark" accent={PALETTE.crimson} vignette={0.55} />

    {/* Subtle architectural grid lines */}
    <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, opacity: 0.14 }}>
      <line x1={88} y1={0} x2={88} y2={1080} stroke={PALETTE.ochre} strokeWidth={1.5} />
      <line x1={1832} y1={0} x2={1832} y2={1080} stroke={PALETTE.ochre} strokeWidth={1.5} />
      <line x1={0} y1={84} x2={1920} y2={84} stroke={PALETTE.muted} strokeWidth={1} />
      <line x1={0} y1={996} x2={1920} y2={996} stroke={PALETTE.muted} strokeWidth={1} />
    </svg>

    {/* Left Column: High-CTR Hero Hook */}
    <div style={{ position: 'absolute', left: 104, top: 132, width: 820 }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 14,
          padding: '10px 22px',
          borderRadius: 10,
          background: PALETTE.crimson,
          color: '#f4f2ea',
          fontFamily: FONT_MONO,
          fontSize: 30,
          fontWeight: 700,
          letterSpacing: '0.1em',
        }}
      >
        <AstraMark size={30} color="#f4f2ea" ringColor={PALETTE.ochre} />
        OPEN SOURCE · LONE TRAIL v4.2
      </div>

      <div style={{ marginTop: 34, fontSize: 88, fontWeight: 800, color: PALETTE.cream, lineHeight: 1.12, letterSpacing: '-0.02em' }}>
        <span style={{ whiteSpace: 'nowrap' }}>把《明日方舟：孤星》</span>
        <br />
        <span style={{ color: PALETTE.ochre }}>装进 AI IDE</span>
      </div>

      <div style={{ marginTop: 32, fontSize: 48, fontWeight: 700, color: '#dad6ca', lineHeight: 1.25 }}>
        6套双极配色 · 6.0秒开机动画
        <br />
        60fps CRT 冲击波 · 独立中控台
      </div>

      {/* Bottom Trust & Zero-Proxy Badges */}
      <div style={{ marginTop: 46, display: 'flex', gap: 18, flexWrap: 'wrap' }}>
        {['100% 原生通信', '零本地代理', '一键无损还原'].map((txt, idx) => (
          <div
            key={txt}
            style={{
              padding: '14px 26px',
              borderRadius: 12,
              background: idx === 0 ? alpha(PALETTE.ochre, 0.16) : alpha('#1f232c', 0.92),
              border: `1.5px solid ${idx === 0 ? PALETTE.ochre : alpha(PALETTE.cream, 0.25)}`,
              fontSize: 34,
              fontWeight: 800,
              color: idx === 0 ? PALETTE.ochre : PALETTE.cream,
            }}
          >
            {txt}
          </div>
        ))}
      </div>
    </div>

    {/* Right Showcase Stack: All 6 Phase Previews + Live Studio */}
    <div style={{ position: 'absolute', left: 956, top: 124, width: 860, height: 830 }}>
      {/* Hero Ad Astra Studio Window */}
      <div
        style={{
          position: 'relative',
          width: 860,
          height: 484,
          borderRadius: 18,
          overflow: 'hidden',
          border: `2.5px solid ${PALETTE.ochre}`,
          boxShadow: `0 30px 70px -18px rgba(0,0,0,0.88), 0 0 50px ${alpha(PALETTE.ochre, 0.22)}`,
        }}
      >
        <Img src={staticFile('textures/02-flight-control-studio.png')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        <div
          style={{
            position: 'absolute',
            right: 18,
            top: 16,
            padding: '8px 18px',
            borderRadius: 8,
            background: 'rgba(17,19,23,0.92)',
            border: `1px solid ${PALETTE.ochre}`,
            fontFamily: FONT_MONO,
            fontSize: 26,
            fontWeight: 700,
            color: PALETTE.ochre,
          }}
        >
          TRACK B · AD ASTRA STUDIO
        </div>
      </div>

      {/* 6 Mini Phase Swatch Cards directly underneath */}
      <div style={{ marginTop: 22, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
        {PHASES.map((p) => (
          <div
            key={p.id}
            style={{
              height: 152,
              borderRadius: 12,
              overflow: 'hidden',
              position: 'relative',
              border: `2px solid ${p.stageAccent}`,
              boxShadow: '0 14px 30px rgba(0,0,0,0.65)',
            }}
          >
            <Img src={staticFile(p.texBoot)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(180deg, transparent 40%, rgba(12,14,18,0.88) 100%)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: 12,
                bottom: 10,
                fontFamily: FONT_MONO,
                fontSize: 22,
                fontWeight: 700,
                color: p.stageAccent,
              }}
            >
              {p.code} · {p.enName}
            </div>
          </div>
        ))}
      </div>
    </div>

    {/* Big Crisp Version Watermark Top-Right */}
    <div style={{ position: 'absolute', right: 112, top: 38, fontFamily: FONT_HEAD, fontSize: 32, fontWeight: 800, color: PALETTE.muted }}>
      AD ASTRA // 6 PHASES · 60FPS
    </div>
    <Grain opacity={0.04} />
  </AbsoluteFill>
);
