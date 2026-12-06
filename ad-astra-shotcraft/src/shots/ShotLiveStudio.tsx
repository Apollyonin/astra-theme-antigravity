import React from 'react';
import { AbsoluteFill, OffthreadVideo, staticFile, useCurrentFrame } from 'remotion';
import { PALETTE } from '../tokens';
import { AstraMark, EASE, FONT_MONO, FONT_UI, Grain, HudCorners, StageBackdrop, alpha, mix, ramp } from '../lib/motion';

export const LIVE_STUDIO_DURATION = 105;
export const DOUYIN_LIVE_STUDIO_DURATION = 170;

const SPECS = [
  { code: '01', title: '100% 原生 Zero Proxy', desc: '直连 Antigravity 原生指令集，无需本地代理与重签名', accent: PALETTE.crimson },
  { code: '02', title: '昼夜节律自动换肤', desc: '随日升月落智能切换 TRIMOUNT / STARFIELD 相位', accent: PALETTE.ochre },
  { code: '03', title: '4K 60FPS 硬件加速', desc: '全矢量 SVG 与 GPU 合成动效，流畅零掉帧', accent: PALETTE.teal },
  { code: '04', title: '一键无损备份还原', desc: '完整快照留存，随时秒速退回原貌', accent: '#f4f2ea' },
];

export const ShotLiveStudio: React.FC<{ vertical?: boolean }> = ({ vertical = false }) => {
  const frame = useCurrentFrame();
  const hdrIn = ramp(frame, 0, 14, EASE.snappy);
  const monIn = ramp(frame, 4, 14, EASE.snappy);
  const push = 1 + 0.015 * ramp(frame, 18, 84, EASE.smooth);

  if (vertical) {
    // 9:16 1080x1920 Safe Zone (y = 248..1656): Top Studio Video + 2x2 Bento Feature Tiles
    const monW = 944;
    const monH = 531;
    const monLeft = (1080 - monW) / 2;
    const monTop = 384;

    return (
      <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
        <StageBackdrop tone="dark" accent={PALETTE.teal} vignette={0.58} />

        <AbsoluteFill style={{ transform: `scale(${push.toFixed(4)})` }}>
          {/* Safe-zone Header */}
          <div
            style={{
              position: 'absolute',
              left: 68,
              right: 68,
              top: 238,
              opacity: hdrIn,
              transform: `translateY(${((1 - hdrIn) * 16).toFixed(2)}px)`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <AstraMark size={40} color={PALETTE.teal} ringColor={PALETTE.ochre} />
              <span style={{ fontFamily: FONT_MONO, fontSize: 30, fontWeight: 700, letterSpacing: '0.14em', color: PALETTE.teal }}>
                TRACK B // AD ASTRA STUDIO
              </span>
            </div>
            <div style={{ fontSize: 58, fontWeight: 800, color: PALETTE.cream, marginTop: 6, lineHeight: 1.08 }}>
              独立可视化中控台 · 即点即换
            </div>
          </div>

          {/* Live Studio Recording Window */}
          <div
            style={{
              position: 'absolute',
              left: monLeft,
              top: monTop,
              width: monW,
              height: monH,
              borderRadius: 18,
              overflow: 'hidden',
              background: '#0c0e12',
              border: `2px solid ${alpha(PALETTE.teal, 0.55)}`,
              boxShadow: '0 26px 56px -18px rgba(0,0,0,0.85)',
              opacity: monIn,
              transform: `translateY(${((1 - monIn) * 24).toFixed(2)}px)`,
            }}
          >
            <OffthreadVideo
              src={staticFile('clips/studio_live.mp4')}
              muted
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
            <HudCorners color={PALETTE.teal} inset={14} />
            <div
              style={{
                position: 'absolute',
                left: 18,
                bottom: 16,
                padding: '6px 14px',
                borderRadius: 8,
                background: 'rgba(12,14,18,0.88)',
                border: `1px solid ${alpha(PALETTE.teal, 0.5)}`,
                fontFamily: FONT_MONO,
                fontSize: 24,
                fontWeight: 700,
                color: PALETTE.teal,
              }}
            >
              ● LIVE CONTROL DECK
            </div>
          </div>

          {/* 2x2 Sequential Lit Bento Spec Cards */}
          {SPECS.map((sp, i) => {
            const col = i % 2;
            const row = Math.floor(i / 2);
            const cw = 456;
            const ch = 290;
            const cx = 68 + col * (cw + 32);
            const cy = 956 + row * (ch + 28);
            const start = 14 + i * 11;
            const lit = ramp(frame, start, 12, EASE.snappy);
            const draw = ramp(frame, start - 2, 10, EASE.out);
            const opacity = mix(0.22, 1, lit);
            const ty = (1 - lit) * 18;

            return (
              <div
                key={sp.code}
                style={{
                  position: 'absolute',
                  left: cx,
                  top: cy,
                  width: cw,
                  height: ch,
                  borderRadius: 16,
                  padding: '24px 26px',
                  boxSizing: 'border-box',
                  background: '#171a20',
                  border: `1.5px solid ${alpha(sp.accent, 0.35 * lit)}`,
                  opacity,
                  transform: `translateY(${ty.toFixed(2)}px)`,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontFamily: FONT_MONO, fontSize: 28, fontWeight: 700, color: sp.accent }}>{sp.code}</span>
                  <span style={{ width: 12, height: 12, borderRadius: 6, background: sp.accent, opacity: lit }} />
                </div>
                <div>
                  <div style={{ fontSize: 38, fontWeight: 800, color: PALETTE.cream, lineHeight: 1.15 }}>{sp.title}</div>
                  <div style={{ fontSize: 28, fontWeight: 500, color: '#9ca3af', marginTop: 10, lineHeight: 1.3 }}>{sp.desc}</div>
                </div>
                <div style={{ height: 3, width: `${(draw * 100).toFixed(1)}%`, borderRadius: 2, background: sp.accent }} />
              </div>
            );
          })}
        </AbsoluteFill>
        <Grain opacity={0.045} />
      </AbsoluteFill>
    );
  }

  // 16:9 Bilibili Layout: Left large live Studio Deck + Right stacked 4 Telemetry Spec Modules
  const leftW = 1220;
  const leftH = 686;

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <StageBackdrop tone="dark" accent={PALETTE.teal} vignette={0.55} />

      <AbsoluteFill style={{ transform: `scale(${push.toFixed(4)})` }}>
        <div
          style={{
            position: 'absolute',
            left: 64,
            right: 64,
            top: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            opacity: hdrIn,
            transform: `translateY(${((1 - hdrIn) * 16).toFixed(2)}px)`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <AstraMark size={44} color={PALETTE.teal} ringColor={PALETTE.ochre} />
            <div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 28, fontWeight: 700, letterSpacing: '0.16em', color: PALETTE.teal }}>
                TRACK B // AD ASTRA STUDIO FLIGHT CONTROL
              </div>
              <div style={{ fontSize: 58, fontWeight: 800, color: PALETTE.cream, lineHeight: 1.08, marginTop: 4 }}>
                独立可视化中控台 · 全项实时热切换
              </div>
            </div>
          </div>

          <div
            style={{
              padding: '12px 24px',
              borderRadius: 12,
              background: alpha('#1e232d', 0.9),
              border: `1px solid ${alpha(PALETTE.teal, 0.45)}`,
              fontFamily: FONT_MONO,
              fontSize: 32,
              fontWeight: 700,
              color: PALETTE.teal,
            }}
          >
            ZERO-PROXY
          </div>
        </div>

        {/* Left Monitor: studio_live.mp4 */}
        <div
          style={{
            position: 'absolute',
            left: 64,
            top: 236,
            width: leftW,
            height: leftH,
            borderRadius: 18,
            overflow: 'hidden',
            background: '#0b0d11',
            border: `2px solid ${alpha(PALETTE.teal, 0.55)}`,
            boxShadow: `0 28px 64px -20px rgba(0,0,0,0.85), 0 0 36px ${alpha(PALETTE.teal, 0.14)}`,
            opacity: monIn,
            transform: `translateY(${((1 - monIn) * 20).toFixed(2)}px)`,
          }}
        >
          <OffthreadVideo
            src={staticFile('clips/studio_live.mp4')}
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          <HudCorners color={PALETTE.teal} inset={16} />
          <div
            style={{
              position: 'absolute',
              left: 20,
              bottom: 18,
              padding: '6px 14px',
              borderRadius: 8,
              background: 'rgba(12,14,18,0.88)',
              border: `1px solid ${alpha(PALETTE.teal, 0.55)}`,
              fontFamily: FONT_MONO,
              fontSize: 24,
              fontWeight: 700,
              color: PALETTE.teal,
            }}
          >
            ● LIVE · 1440P→1080P CAPTURE
          </div>
        </div>

        {/* Right Stack: 4 Interactive Architecture Cards */}
        {SPECS.map((sp, i) => {
          const cardTop = 236 + i * (152 + 26);
          const start = 8 + i * 9;
          const lit = ramp(frame, start, 12, EASE.snappy);
          const ty = (1 - lit) * 18;
          return (
            <div
              key={sp.code}
              style={{
                position: 'absolute',
                left: 1320,
                top: cardTop,
                width: 536,
                height: 152,
                borderRadius: 16,
                padding: '18px 24px',
                boxSizing: 'border-box',
                background: '#171a20',
                border: `1.5px solid ${alpha(sp.accent, 0.35 * lit)}`,
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 16px 36px -14px rgba(0,0,0,0.7)',
                opacity: mix(0.24, 1, lit),
                transform: `translateY(${ty.toFixed(2)}px)`,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 34, fontWeight: 800, color: PALETTE.cream }}>{sp.title}</span>
                <span style={{ fontFamily: FONT_MONO, fontSize: 24, fontWeight: 700, color: sp.accent }}>{sp.code}</span>
              </div>
              <div style={{ fontSize: 24, fontWeight: 500, color: '#9ca3af' }}>{sp.desc}</div>
              <div style={{ height: 3, width: `${(lit * 100).toFixed(1)}%`, borderRadius: 2, background: sp.accent }} />
            </div>
          );
        })}
      </AbsoluteFill>
      <Grain opacity={0.045} />
    </AbsoluteFill>
  );
};
