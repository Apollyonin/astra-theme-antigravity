import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { PALETTE } from '../tokens';
import { AstraMark, FONT_MONO, FONT_UI, FontLoader, Grain, StageBackdrop, alpha } from '../lib/motion';

export const DouyinCoverV2: React.FC = () => (
  <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
    <FontLoader />
    <StageBackdrop tone="dark" accent={PALETTE.crimson} vignette={0.58} />

    {/* Safe Zone y = 248..1656 */}
    <div style={{ position: 'absolute', left: 60, right: 60, top: 248 }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 14,
          padding: '10px 22px',
          borderRadius: 12,
          background: PALETTE.crimson,
          color: '#f4f2ea',
          fontFamily: FONT_MONO,
          fontSize: 30,
          fontWeight: 700,
          letterSpacing: '0.1em',
        }}
      >
        <AstraMark size={30} color="#f4f2ea" ringColor={PALETTE.ochre} />
        开源主题 · LONE TRAIL v1.1.2.5
      </div>

      <div style={{ marginTop: 26, fontSize: 90, fontWeight: 800, color: PALETTE.cream, lineHeight: 1.08, letterSpacing: '-0.02em' }}>
        数据底栏 × <span style={{ color: PALETTE.teal }}>黑曜棱镜</span>
        <br />
        <span style={{ color: PALETTE.ochre }}>双生态全风格兼容</span>
      </div>

      <div style={{ marginTop: 20, fontSize: 40, fontWeight: 700, color: '#dad6ca', lineHeight: 1.3 }}>
        2K 60FPS 实机实录 · 六套孤星配色无损接管
      </div>
    </div>

    {/* Stacked 2 Preview Plates */}
    <div style={{ position: 'absolute', left: 60, right: 60, top: 690, display: 'flex', flexDirection: 'column', gap: 26 }}>
      <div
        style={{
          height: 416,
          borderRadius: 20,
          overflow: 'hidden',
          position: 'relative',
          border: `3px solid ${PALETTE.ochre}`,
          boxShadow: '0 26px 60px rgba(0,0,0,0.85)',
        }}
      >
        <Img src={staticFile('textures/real_dp_2.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 96%' }} />
        <div
          style={{
            position: 'absolute',
            left: 18,
            top: 16,
            padding: '8px 16px',
            borderRadius: 8,
            background: 'rgba(13,15,20,0.94)',
            border: `1.5px solid ${PALETTE.ochre}`,
            fontFamily: FONT_MONO,
            fontSize: 25,
            fontWeight: 700,
            color: PALETTE.ochre,
          }}
        >
          01 · 《数据显示优化》拓展包下边栏适配
        </div>
      </div>

      <div
        style={{
          height: 416,
          borderRadius: 20,
          overflow: 'hidden',
          position: 'relative',
          border: `3px solid ${PALETTE.teal}`,
          boxShadow: '0 26px 60px rgba(0,0,0,0.85)',
        }}
      >
        <Img src={staticFile('textures/real_prism_2.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 58%' }} />
        <div
          style={{
            position: 'absolute',
            left: 18,
            top: 16,
            padding: '8px 16px',
            borderRadius: 8,
            background: 'rgba(13,15,20,0.94)',
            border: `1.5px solid ${PALETTE.teal}`,
            fontFamily: FONT_MONO,
            fontSize: 25,
            fontWeight: 700,
            color: PALETTE.teal,
          }}
        >
          02 · OBSIDIAN PRISM 无拓展包独立共存
        </div>
      </div>
    </div>

    {/* Bottom Badge inside y<=1656 */}
    <div
      style={{
        position: 'absolute',
        left: 60,
        right: 60,
        top: 1580,
        padding: '14px 22px',
        borderRadius: 12,
        background: alpha('#1b1f27', 0.94),
        border: `1.5px solid ${alpha(PALETTE.ochre, 0.48)}`,
        fontFamily: FONT_MONO,
        fontSize: 26,
        fontWeight: 700,
        color: PALETTE.cream,
        textAlign: 'center',
      }}
    >
      GITHUB.COM/APOLLYONIN/ASTRA-THEME-ANTIGRAVITY
    </div>

    <Grain opacity={0.03} />
  </AbsoluteFill>
);
