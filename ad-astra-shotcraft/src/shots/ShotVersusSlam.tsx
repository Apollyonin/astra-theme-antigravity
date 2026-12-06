import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { PALETTE } from '../tokens';
import {
  AstraMark,
  EASE,
  FONT_HEAD,
  FONT_MONO,
  FONT_UI,
  Grain,
  SafeWordRise,
  SpeedBlur,
  StageBackdrop,
  alpha,
  mix,
  ramp,
  springAt,
  velocity,
} from '../lib/motion';

export const VERSUS_SLAM_DURATION = 105;

const RUSH = 18;
const IMPACT = 28;
const PAPER = PALETTE.paper;
const INK = PALETTE.ink;
const CRIMSON = PALETTE.crimson;

const SEAM_TOP_X = 1075;
const SEAM_BOT_X = 845;
const SEAM_DEG = (Math.atan2(SEAM_TOP_X - SEAM_BOT_X, 1080) * 180) / Math.PI;
const SEAM_GAP = 'linear-gradient(180deg, #000 0%, #000 35%, transparent 37.5%, transparent 53%, #000 55.5%, #000 100%)';

const leftXAt = (f: number) => -1240 * (1 - Math.pow(ramp(f, RUSH, IMPACT - RUSH, EASE.linear), 3));

const SidePanel: React.FC<{ side: 'L' | 'R'; f: number }> = ({ side, f }) => {
  const left = side === 'L';
  const x0 = left ? 110 : 1180;
  const settle = springAt(f, IMPACT + 2, { damping: 14, stiffness: 220 });
  const numScale = f < IMPACT ? 1 : mix(1.05, 1, settle);
  const d = left ? 0 : 4;
  const cap = ramp(f, IMPACT + 8 + d, 16, EASE.snappy);
  const list = ramp(f, IMPACT + 14 + d, 16, EASE.snappy);
  const items = left ? ['无开屏', '无动效', '千篇一律'] : ['6套孤星配色', '6.0s开屏', '零代理原生'];

  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: x0,
          top: 138,
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          fontFamily: FONT_MONO,
          fontSize: 32,
          fontWeight: 700,
          letterSpacing: '0.14em',
          color: left ? alpha(PAPER, 0.72) : '#14161b',
        }}
      >
        <span style={{ width: 16, height: 16, background: left ? alpha(PAPER, 0.72) : '#14161b', borderRadius: left ? 0 : 8 }} />
        {left ? 'DEFAULT IDE THEME' : 'AD ASTRA // LONE TRAIL'}
      </div>

      <div
        style={{
          position: 'absolute',
          left: x0 - 10,
          top: 204,
          display: 'flex',
          alignItems: 'baseline',
          gap: 18,
          transform: `scale(${numScale.toFixed(4)})`,
          transformOrigin: 'left bottom',
        }}
      >
        <span
          style={{
            fontFamily: FONT_HEAD,
            fontSize: 320,
            fontWeight: 800,
            letterSpacing: '-0.06em',
            lineHeight: 0.9,
            color: PAPER,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {left ? '1' : '6'}
        </span>
        <span style={{ fontFamily: FONT_UI, fontSize: 82, fontWeight: 800, color: PAPER }}>
          {left ? '套默认暗黑' : '大孤星相位'}
        </span>
      </div>

      <div
        style={{
          position: 'absolute',
          left: x0,
          top: 560,
          width: left ? 630 : 620,
          fontFamily: FONT_UI,
          fontSize: 56,
          fontWeight: 700,
          lineHeight: 1.2,
          color: PAPER,
          opacity: cap,
          transform: `translateY(${((1 - cap) * 24).toFixed(2)}px)`,
        }}
      >
        {left ? '冰冷工具箱质感，写一天代码毫无氛围感。' : '一比一还原莱茵生命与孤星工业仪表盘美学。'}
      </div>

      <div
        style={{
          position: 'absolute',
          left: x0,
          top: 760,
          display: 'flex',
          gap: 28,
          opacity: list,
          transform: `translateY(${((1 - list) * 18).toFixed(2)}px)`,
        }}
      >
        {items.map((it, i) => (
          <span
            key={it}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontFamily: FONT_UI,
              fontSize: 32,
              fontWeight: 700,
              color: left ? alpha(PAPER, 0.65) : '#14161b',
            }}
          >
            <span style={{ fontFamily: FONT_MONO, fontSize: 28 }}>{left ? `0${i + 1}` : '◆'}</span>
            <span style={{ textDecoration: left ? 'line-through' : undefined, textDecorationThickness: 2 }}>{it}</span>
          </span>
        ))}
      </div>
    </>
  );
};

export const ShotVersusSlam: React.FC<{ vertical?: boolean }> = ({ vertical = false }) => {
  const frame = useCurrentFrame();

  if (vertical) {
    // 9:16 1080x1920 vertical slam hook inside y=248..1656 safe zone
    const vRush = 12;
    const vImpact = 22;
    const dy = (f: number) => -1100 * (1 - Math.pow(ramp(f, vRush, vImpact - vRush, EASE.linear), 3));
    const topY = dy(frame);
    const hit = frame >= vImpact;
    const since = frame - vImpact;
    const env = since >= 0 ? 18 * Math.exp(-since / 1.7) : 0;
    const sy = env * Math.sin(since * 3.5);
    const sx = env * 0.45 * Math.cos(since * 4.1);
    const stamp = springAt(frame, vImpact, { damping: 12, stiffness: 260 });
    const flash = hit ? 0.85 * (1 - ramp(frame, vImpact, 3, EASE.linear)) : 0;
    const pill = ramp(frame, vImpact + 18, 16, EASE.snappy);

    return (
      <AbsoluteFill style={{ background: PAPER, overflow: 'hidden', fontFamily: FONT_UI }}>
        <div style={{ position: 'absolute', inset: 0, transform: `translate(${sx.toFixed(2)}px, ${sy.toFixed(2)}px)` }}>
          {!hit && (
            <>
              <StageBackdrop tone="light" accent={CRIMSON} vignette={0.18} />
              <div style={{ position: 'absolute', left: 70, right: 70, top: 760, textAlign: 'center' }}>
                <div style={{ fontFamily: FONT_MONO, fontSize: 32, fontWeight: 700, letterSpacing: '0.16em', color: CRIMSON, marginBottom: 22 }}>
                  AI IDE VISUAL UPGRADE
                </div>
                <div style={{ fontSize: 84, fontWeight: 800, color: INK, lineHeight: 1.15 }}>
                  <SafeWordRise words={['默认界面', '还在凑合用？']} start={1} gap={4} />
                </div>
              </div>
            </>
          )}

          {/* Top Dark Slab (BEFORE) */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              transform: `translateY(${topY.toFixed(2)}px)`,
              clipPath: 'polygon(0px 0px, 1080px 0px, 1080px 880px, 0px 1040px)',
              background: 'radial-gradient(ellipse 80% 70% at 50% 20%, #262930 0%, #131313 70%)',
            }}
          >
            <div style={{ position: 'absolute', left: 80, right: 80, top: 280 }}>
              <div style={{ fontFamily: FONT_MONO, fontSize: 32, color: '#9ca3af', letterSpacing: '0.12em' }}>BEFORE · DEFAULT THEME</div>
              <div style={{ fontSize: 108, fontWeight: 800, color: '#e5e7eb', marginTop: 18, lineHeight: 1.05 }}>千篇一律</div>
              <div style={{ fontSize: 56, fontWeight: 600, color: '#9ca3af', marginTop: 22 }}>无开屏 · 零动效 · 冰冷暗黑</div>
            </div>
          </div>

          {/* Bottom Crimson Slab (AFTER) */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              transform: `translateY(${(-topY).toFixed(2)}px)`,
              clipPath: 'polygon(0px 1040px, 1080px 880px, 1080px 1920px, 0px 1920px)',
              background: 'radial-gradient(ellipse 80% 70% at 50% 80%, #e75c4f 0%, #d6493f 55%, #a82e25 100%)',
            }}
          >
            <div style={{ position: 'absolute', left: 80, right: 80, top: 1060 }}>
              <div style={{ fontFamily: FONT_MONO, fontSize: 32, color: '#14161b', fontWeight: 700, letterSpacing: '0.12em' }}>AFTER · AD ASTRA v4.2</div>
              <div style={{ fontSize: 102, fontWeight: 800, color: PAPER, marginTop: 14, lineHeight: 1.05 }}>孤星六相位</div>
              <div style={{ fontSize: 56, fontWeight: 700, color: PAPER, marginTop: 22 }}>6.0s开屏 · 60fps CRT · 开源</div>
            </div>
          </div>

          {hit && (
            <>
              <div
                style={{
                  position: 'absolute',
                  left: 540 - 115,
                  top: 960 - 115,
                  width: 230,
                  height: 230,
                  borderRadius: '50%',
                  background: PAPER,
                  border: `8px solid ${INK}`,
                  transform: `rotate(${(-8 + 8 * stamp).toFixed(2)}deg) scale(${mix(1.85, 1, stamp).toFixed(4)})`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 24px 60px rgba(0,0,0,0.55)',
                }}
              >
                <span style={{ fontFamily: FONT_HEAD, fontSize: 108, fontWeight: 800, fontStyle: 'italic', color: INK }}>VS</span>
              </div>
              <div
                style={{
                  position: 'absolute',
                  left: 80,
                  right: 80,
                  top: 1520,
                  height: 92,
                  borderRadius: 46,
                  background: PAPER,
                  color: INK,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 16,
                  fontSize: 36,
                  fontWeight: 800,
                  opacity: pill,
                  transform: `translateY(${((1 - pill) * 30).toFixed(2)}px)`,
                  boxShadow: '0 18px 40px rgba(0,0,0,0.45)',
                }}
              >
                <AstraMark size={38} color={CRIMSON} ringColor={INK} />
                100% 原生零代理 · 一键无损还原
              </div>
            </>
          )}
        </div>
        <AbsoluteFill style={{ background: PAPER, opacity: flash, pointerEvents: 'none' }} />
        <Grain opacity={0.05} />
      </AbsoluteFill>
    );
  }

  // 16:9 Bilibili Landscape VersusSlam
  const leftX = leftXAt(frame);
  const v = velocity(leftXAt, frame);
  const impacted = frame >= IMPACT;
  const since = frame - IMPACT;
  const env = since >= 0 ? 16 * Math.exp(-since / 1.7) : 0;
  const shakeX = env * Math.sin(since * 3.3);
  const shakeY = env * 0.55 * Math.sin(since * 4.2 + 0.8);
  const push = 1 + 0.015 * ramp(frame, IMPACT + 10, VERSUS_SLAM_DURATION - IMPACT - 10, EASE.smooth);

  const flash = impacted ? 0.85 * (1 - ramp(frame, IMPACT, 3, EASE.linear)) : 0;
  const stamp = springAt(frame, IMPACT, { damping: 12, stiffness: 260 });
  const wave = ramp(frame, IMPACT, 16, EASE.out);
  const lines = ramp(frame, IMPACT, 7, EASE.out);
  const preGrow = ramp(frame, 2, 14, EASE.snappy);
  const preW = mix(2, 6, ramp(frame, RUSH, IMPACT - RUSH, EASE.exit));
  const verdict = ramp(frame, IMPACT + 24, 16, EASE.snappy);

  const renderHalf = (side: 'L' | 'R') => (
    <SpeedBlur vx={side === 'L' ? v : -v} amount={0.1} max={32}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `translateX(${(side === 'L' ? leftX : -leftX).toFixed(2)}px)`,
          clipPath:
            side === 'L'
              ? `polygon(0px 0px, ${SEAM_TOP_X}px 0px, ${SEAM_BOT_X}px 1080px, 0px 1080px)`
              : `polygon(${SEAM_TOP_X}px 0px, 1920px 0px, 1920px 1080px, ${SEAM_BOT_X}px 1080px)`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              side === 'L'
                ? 'radial-gradient(ellipse 70% 80% at 18% 10%, #242730 0%, #131313 60%, #0b0c0e 100%)'
                : `radial-gradient(ellipse 70% 80% at 85% 10%, #e96254 0%, ${CRIMSON} 55%, #a82d24 100%)`,
          }}
        />
        <SidePanel side={side} f={frame} />
      </div>
    </SpeedBlur>
  );

  return (
    <AbsoluteFill style={{ background: PAPER, overflow: 'hidden', fontFamily: FONT_UI }}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `translate(${shakeX.toFixed(2)}px, ${shakeY.toFixed(2)}px) scale(${push.toFixed(5)})`,
        }}
      >
        {!impacted && (
          <>
            <StageBackdrop tone="light" accent={CRIMSON} vignette={0.15} />
            <div style={{ position: 'absolute', left: 0, right: 0, top: 374, textAlign: 'center' }}>
              <div style={{ fontFamily: FONT_MONO, fontSize: 32, fontWeight: 700, letterSpacing: '0.2em', color: CRIMSON, marginBottom: 28 }}>
                PRODUCT LAUNCH OVERHAUL
              </div>
              <div style={{ fontSize: 112, fontWeight: 800, color: INK }}>
                <SafeWordRise words={['默认界面', '还在凑合用？']} start={1} gap={4} />
              </div>
            </div>
            <div
              style={{
                position: 'absolute',
                left: 960 - preW / 2,
                top: 540 - 700,
                width: preW,
                height: 1400,
                background: INK,
                transform: `rotate(${SEAM_DEG}deg) scaleY(${preGrow.toFixed(4)})`,
                WebkitMaskImage: SEAM_GAP,
                maskImage: SEAM_GAP,
              }}
            />
          </>
        )}

        {renderHalf('L')}
        {renderHalf('R')}

        {impacted && (
          <>
            <div
              style={{
                position: 'absolute',
                left: 960 - 22,
                top: 540 - 700,
                width: 44,
                height: 1400,
                transform: `rotate(${SEAM_DEG}deg)`,
                background: `linear-gradient(90deg, transparent 0%, rgba(10,6,4,0.35) 38%, ${PAPER} 43%, ${PAPER} 57%, rgba(10,6,4,0.35) 62%, transparent 100%)`,
              }}
            />
            {wave < 1 && (
              <div
                style={{
                  position: 'absolute',
                  left: 960 - mix(130, 640, wave),
                  top: 540 - mix(130, 640, wave),
                  width: mix(260, 1280, wave),
                  height: mix(260, 1280, wave),
                  borderRadius: '50%',
                  border: `${mix(14, 1, wave).toFixed(2)}px solid ${alpha(PAPER, 0.85 * (1 - wave))}`,
                }}
              />
            )}
            {lines < 1 && (
              <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
                {Array.from({ length: 12 }, (_, i) => {
                  const a = (i / 12) * Math.PI * 2 + 0.26;
                  const r0 = mix(170, 420, lines);
                  const r1 = mix(260, 720, lines);
                  return (
                    <line
                      key={i}
                      x1={960 + Math.cos(a) * r0}
                      y1={540 + Math.sin(a) * r0}
                      x2={960 + Math.cos(a) * r1}
                      y2={540 + Math.sin(a) * r1}
                      stroke={PAPER}
                      strokeWidth={mix(8, 2, lines)}
                      strokeLinecap="round"
                      opacity={1 - lines}
                    />
                  );
                })}
              </svg>
            )}
            <div
              style={{
                position: 'absolute',
                left: 960 - 125,
                top: 540 - 125,
                width: 250,
                height: 250,
                borderRadius: '50%',
                transform: `rotate(${(SEAM_DEG - 8 * (1 - stamp)).toFixed(3)}deg) scale(${mix(1.9, 1, stamp).toFixed(4)})`,
                opacity: Math.min(1, stamp * 4),
                background: PAPER,
                border: `8px solid ${INK}`,
                boxSizing: 'border-box',
                boxShadow: `0 4px 0 ${alpha(INK, 0.9)}, 0 30px 60px -12px rgba(10,6,4,0.6)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span style={{ fontFamily: FONT_HEAD, fontSize: 118, fontWeight: 800, fontStyle: 'italic', letterSpacing: '-0.05em', color: INK }}>
                VS
              </span>
            </div>
            <div
              style={{
                position: 'absolute',
                left: 960,
                top: 930,
                transform: `translate(-50%, ${((1 - verdict) * 38).toFixed(2)}px)`,
                opacity: verdict,
                height: 82,
                padding: '0 44px',
                borderRadius: 41,
                background: PAPER,
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                whiteSpace: 'nowrap',
                boxShadow: '0 20px 44px -14px rgba(10,6,4,0.55)',
                fontSize: 38,
                fontWeight: 800,
                color: INK,
              }}
            >
              <AstraMark size={40} color={CRIMSON} ringColor={INK} />
              100% 原生无代理 · 一键无损还原
            </div>
          </>
        )}
      </div>
      <AbsoluteFill style={{ background: PAPER, opacity: flash, pointerEvents: 'none' }} />
      <Grain opacity={0.05} />
    </AbsoluteFill>
  );
};
