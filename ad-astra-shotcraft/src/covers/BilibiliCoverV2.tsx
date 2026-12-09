import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { PALETTE } from '../tokens';
import { AstraMark, FONT_MONO, FONT_UI, FontLoader, Grain, StageBackdrop, alpha } from '../lib/motion';

export const BilibiliCoverV2: React.FC = () => (
  <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
    <FontLoader />
    <StageBackdrop tone="dark" accent={PALETTE.crimson} vignette={0.55} />

    <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, opacity: 0.14 }}>
      <line x1={84} y1={0} x2={84} y2={1080} stroke={PALETTE.ochre} strokeWidth={1.5} />
      <line x1={1836} y1={0} x2={1836} y2={1080} stroke={PALETTE.ochre} strokeWidth={1.5} />
      <line x1={0} y1={76} x2={1920} y2={76} stroke={PALETTE.muted} strokeWidth={1} />
      <line x1={0} y1={1004} x2={1920} y2={1004} stroke={PALETTE.muted} strokeWidth={1} />
    </svg>

    {/* Left Hook Typography */}
    <div style={{ position: 'absolute', left: 100, top: 120, width: 830 }}>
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
        OPEN SOURCE · LONE TRAIL v1.1.2.5
      </div>

      <div style={{ marginTop: 34, fontSize: 82, fontWeight: 800, color: PALETTE.cream, lineHeight: 1.12, letterSpacing: '-0.02em' }}>
        数据底栏 + <span style={{ color: PALETTE.teal }}>黑曜棱镜</span>
        <br />
        <span style={{ color: PALETTE.ochre }}>六风格无侵入全适配</span>
      </div>

      <div style={{ marginTop: 32, fontSize: 42, fontWeight: 700, color: '#dad6ca', lineHeight: 1.32 }}>
        1. AGY Capsule + Pulse 统一底栏融合
        <br />
        2. Obsidian Prism 无拓展包独立共存
      </div>

      <div style={{ marginTop: 46, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        {[
          { txt: '2K 60FPS 实机实录', c: PALETTE.ochre },
          { txt: 'Shadow DOM 桥接', c: PALETTE.cream },
          { txt: '零本地代理', c: PALETTE.teal },
        ].map((b, idx) => (
          <div
            key={b.txt}
            style={{
              padding: '14px 24px',
              borderRadius: 12,
              background: idx === 0 ? alpha(PALETTE.ochre, 0.16) : alpha('#1f232c', 0.94),
              border: `1.5px solid ${idx === 0 ? PALETTE.ochre : alpha(b.c, 0.45)}`,
              fontSize: 32,
              fontWeight: 800,
              color: b.c,
            }}
          >
            {b.txt}
          </div>
        ))}
      </div>
    </div>

    {/* Right Dual-Focus Stack */}
    <div style={{ position: 'absolute', left: 966, top: 118, width: 854, display: 'flex', flexDirection: 'column', gap: 26 }}>
      <div
        style={{
          height: 410,
          borderRadius: 18,
          overflow: 'hidden',
          position: 'relative',
          border: `2.5px solid ${PALETTE.ochre}`,
          boxShadow: '0 26px 60px rgba(0,0,0,0.85)',
        }}
      >
        <Img src={staticFile('textures/real_dp_2.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 96%' }} />
        <div
          style={{
            position: 'absolute',
            left: 18,
            top: 16,
            padding: '8px 18px',
            borderRadius: 8,
            background: 'rgba(13,15,20,0.94)',
            border: `1.5px solid ${PALETTE.ochre}`,
            fontFamily: FONT_MONO,
            fontSize: 24,
            fontWeight: 700,
            color: PALETTE.ochre,
          }}
        >
          FOCUS 01 · 数据显示优化拓展包 · 下边栏自适应
        </div>
      </div>

      <div
        style={{
          height: 410,
          borderRadius: 18,
          overflow: 'hidden',
          position: 'relative',
          border: `2.5px solid ${PALETTE.teal}`,
          boxShadow: '0 26px 60px rgba(0,0,0,0.85)',
        }}
      >
        <Img src={staticFile('textures/real_prism_2.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 58%' }} />
        <div
          style={{
            position: 'absolute',
            left: 18,
            top: 16,
            padding: '8px 18px',
            borderRadius: 8,
            background: 'rgba(13,15,20,0.94)',
            border: `1.5px solid ${PALETTE.teal}`,
            fontFamily: FONT_MONO,
            fontSize: 24,
            fontWeight: 700,
            color: PALETTE.teal,
          }}
        >
          FOCUS 02 · OBSIDIAN PRISM 独立兼容（无拓展包）
        </div>
      </div>
    </div>

    <Grain opacity={0.03} />
  </AbsoluteFill>
);
