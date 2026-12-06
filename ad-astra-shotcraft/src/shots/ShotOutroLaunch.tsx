import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { PALETTE, REPO_SHORT } from '../tokens';
import { AstraMark, EASE, FONT_HEAD, FONT_MONO, FONT_UI, Grain, SpeedBlur, ramp, velocity } from '../lib/motion';

export const OUTRO_LAUNCH_DURATION = 105;
export const DOUYIN_OUTRO_LAUNCH_DURATION = 160;

const FLY_EASE = Easing.bezier(0.34, 1.4, 0.44, 1);
const CRANE_EASE = Easing.bezier(0.3, 0, 0.2, 1);
const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

type FlyPlate = {
  key: string;
  file: string;
  w: number;
  h: number;
  cx: number;
  cy: number;
  rot: number;
  dx: number;
  dy: number;
  cue: number;
};

// 9 real product plates framing center wordmark (16:9 horizontal, zero overlap)
const LAND_ELS: FlyPlate[] = [
  { key: 's1', file: 'textures/boot_1.jpg', w: 320, h: 180, cx: 240, cy: 170, rot: -4, dx: -480, dy: -160, cue: 4 },
  { key: 's6', file: 'textures/boot_6.jpg', w: 300, h: 168, cx: 615, cy: 155, rot: -1.8, dx: -220, dy: -260, cue: 7 },
  { key: 'ui1', file: 'textures/01-mission-control-lunar.png', w: 340, h: 190, cx: 1020, cy: 150, rot: 1.5, dx: 0, dy: -260, cue: 10 },
  { key: 's2', file: 'textures/boot_2.jpg', w: 320, h: 180, cx: 1640, cy: 175, rot: 4.5, dx: 480, dy: -150, cue: 13 },
  { key: 's3', file: 'textures/boot_3.jpg', w: 320, h: 180, cx: 215, cy: 540, rot: -3, dx: -540, dy: 0, cue: 16 },
  { key: 'ui2', file: 'textures/02-flight-control-studio.png', w: 340, h: 190, cx: 1685, cy: 545, rot: 3, dx: 540, dy: 0, cue: 19 },
  { key: 's4', file: 'textures/boot_4.jpg', w: 320, h: 180, cx: 280, cy: 900, rot: 3.5, dx: -440, dy: 240, cue: 22 },
  { key: 'ui3', file: 'textures/03-mission-control-starfield.png', w: 340, h: 190, cx: 960, cy: 925, rot: -1.2, dx: 0, dy: 280, cue: 25 },
  { key: 'fx2', file: 'textures/fx_2.jpg', w: 320, h: 180, cx: 1620, cy: 895, rot: -3.5, dx: 460, dy: 240, cue: 28 },
];

// 9 real product plates framing vertical safe zone (9:16 1080x1920, clean staggered collage)
const VERT_ELS: FlyPlate[] = [
  { key: 'vui1', file: 'textures/01-mission-control-lunar.png', w: 340, h: 190, cx: 540, cy: 265, rot: 0, dx: 0, dy: -320, cue: 4 },
  { key: 'vs1', file: 'textures/boot_1.jpg', w: 300, h: 168, cx: 220, cy: 430, rot: -4, dx: -380, dy: -220, cue: 7 },
  { key: 'vs2', file: 'textures/boot_2.jpg', w: 300, h: 168, cx: 860, cy: 435, rot: 4, dx: 380, dy: -220, cue: 10 },
  { key: 'vs3', file: 'textures/boot_3.jpg', w: 300, h: 168, cx: 220, cy: 650, rot: -2.5, dx: -420, dy: -40, cue: 13 },
  { key: 'vs4', file: 'textures/boot_4.jpg', w: 300, h: 168, cx: 860, cy: 650, rot: 2.5, dx: 420, dy: -40, cue: 16 },
  { key: 'vs5', file: 'textures/boot_5.jpg', w: 300, h: 168, cx: 220, cy: 1300, rot: 3, dx: -420, dy: 120, cue: 19 },
  { key: 'vs6', file: 'textures/boot_6.jpg', w: 300, h: 168, cx: 860, cy: 1300, rot: -3, dx: 420, dy: 120, cue: 22 },
  { key: 'vui2', file: 'textures/02-flight-control-studio.png', w: 340, h: 190, cx: 300, cy: 1525, rot: -2.2, dx: -260, dy: 300, cue: 25 },
  { key: 'vui3', file: 'textures/03-mission-control-starfield.png', w: 340, h: 190, cx: 780, cy: 1525, rot: 2.2, dx: 260, dy: 300, cue: 28 },
];

const DUST = Array.from({ length: 20 }, (_, i) => ({
  x: (i * 439 + 137) % 1920,
  y0: (i * 613 + 271) % 1920,
  rise: 0.35 + (i % 5) * 0.12,
  swayAmp: 9 + (i % 4) * 5,
  swayFreq: 0.022 + (i % 3) * 0.008,
  phase: (i * 0.83) % (Math.PI * 2),
  size: 2.8 + (i % 3) * 1.1,
  opacity: 0.4 + ((i * 7) % 5) * 0.09,
}));

const BOKEH = Array.from({ length: 6 }, (_, i) => ({
  x: (i * 701 + 260) % 1920,
  y0: (i * 389 + 640) % 1920,
  rise: 0.55 + (i % 3) * 0.2,
  size: 16 + (i % 3) * 8,
  opacity: 0.12 + (i % 2) * 0.06,
}));

const LETTERS = 'AD ASTRA'.split('');

export const ShotOutroLaunch: React.FC<{ vertical?: boolean }> = ({ vertical = false }) => {
  const frame = useCurrentFrame();
  const duration = vertical ? DOUYIN_OUTRO_LAUNCH_DURATION : OUTRO_LAUNCH_DURATION;
  const W = vertical ? 1080 : 1920;
  const H = vertical ? 1920 : 1080;
  const els = vertical ? VERT_ELS : LAND_ELS;

  const blurBg = interpolate(frame, [0, 22], [0, 12], { ...CLAMP, easing: Easing.bezier(0.4, 0, 0.4, 1) });
  const rule = interpolate(frame, [52, 64], [0, 1], { ...CLAMP, easing: Easing.bezier(0.3, 0, 0.2, 1) });
  const ruleExt = interpolate(frame, [58, 72], [0, 1], { ...CLAMP, easing: EASE.out });
  const ruleExtFade = 1 - interpolate(frame, [72, 92], [0, 1], CLAMP);
  const tag = ramp(frame, 58, 14, EASE.out);
  const recede = interpolate(frame, [38, 48], [0, 1], CLAMP);

  // Crane camera descent -> smooth gentle push
  const craneT = interpolate(frame, [0, 38], [0, 1], { ...CLAMP, easing: CRANE_EASE });
  const pushT = ramp(frame, 36, duration - 36, EASE.smooth);
  const camScale = 1.06 - 0.06 * craneT + 0.03 * pushT;
  const craneTilt = (1 - craneT) * 3.5;

  const sweepX = interpolate(frame, [0, 28], [-600, W + 400], CLAMP);
  const sweepOp = interpolate(frame, [0, 10, 28], [0, 0.36, 0], CLAMP);
  const stageLight = ramp(frame, 34, 18, EASE.out);

  return (
    <AbsoluteFill style={{ background: PALETTE.paper, fontFamily: FONT_UI, overflow: 'hidden' }}>
      {/* Gently Blurred Real Product Backdrop */}
      <Img
        src={staticFile('textures/01-mission-control-lunar.png')}
        style={{
          position: 'absolute',
          inset: 0,
          width: W,
          height: H,
          objectFit: 'cover',
          opacity: 0.16,
          filter: `blur(${(blurBg + 8).toFixed(1)}px)`,
        }}
      />
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(1400px 1100px at 50% 48%, rgba(243,241,232,0.95), rgba(243,241,232,0.84) 62%, rgba(234,231,220,0.72))',
          pointerEvents: 'none',
        }}
      />

      {/* Crane Layer for 9-Element Group Photo */}
      <AbsoluteFill
        style={{
          transform: `perspective(1600px) rotateX(${craneTilt.toFixed(2)}deg) scale(${camScale.toFixed(4)})`,
          transformOrigin: `${W / 2}px ${H / 2}px`,
        }}
      >
        {els.map((el) => {
          if (frame < el.cue) return null;
          const t = interpolate(frame, [el.cue, el.cue + 12], [0, 1], { ...CLAMP, easing: FLY_EASE });
          const op = interpolate(frame, [el.cue, el.cue + 3], [0, 1], CLAMP);
          const x = el.dx * (1 - t);
          const y = el.dy * (1 - t);
          const rot = el.rot * (2 - t);
          const scale = 1.12 - 0.12 * t;
          const air = Math.max(0, 1 - t);

          const posAt = (fr: number) => {
            const tt = interpolate(fr, [el.cue, el.cue + 12], [0, 1], { ...CLAMP, easing: FLY_EASE });
            return [el.dx * (1 - tt), el.dy * (1 - tt)];
          };
          const vx = velocity((fr) => posAt(fr)[0], frame);
          const vy = velocity((fr) => posAt(fr)[1], frame);

          return (
            <SpeedBlur key={el.key} vx={vx} vy={vy} amount={0.28} max={20}>
              <div
                style={{
                  position: 'absolute',
                  left: el.cx - el.w / 2,
                  top: el.cy - el.h / 2,
                  width: el.w,
                  height: el.h,
                  borderRadius: 14,
                  overflow: 'hidden',
                  border: '1.5px solid rgba(24,26,31,0.18)',
                  transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(4)})`,
                  boxShadow:
                    air > 0.01
                      ? `0 ${12 + 24 * air}px ${26 + 44 * air}px rgba(24,26,31,0.22)`
                      : '0 10px 24px rgba(24,26,31,0.16)',
                  opacity: op * (1 - 0.14 * recede),
                  filter: `saturate(${1 - 0.08 * recede})`,
                }}
              >
                <Img src={staticFile(el.file)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </div>
            </SpeedBlur>
          );
        })}
      </AbsoluteFill>

      {/* Gold Dust & Foreground Bokeh */}
      <AbsoluteFill style={{ pointerEvents: 'none' }}>
        {DUST.map((d, i) => {
          const y = (((d.y0 - frame * d.rise) % H) + H) % H;
          const x = (d.x % W) + Math.sin(frame * d.swayFreq + d.phase) * d.swayAmp;
          const tw = 0.7 + 0.3 * Math.sin(frame * 0.21 + d.phase * 3);
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: x,
                top: y,
                width: d.size,
                height: d.size,
                borderRadius: '50%',
                background: '#e59a38',
                opacity: d.opacity * tw,
                boxShadow: '0 0 8px rgba(229,154,56,0.55)',
              }}
            />
          );
        })}
        {BOKEH.map((b, i) => {
          const y = (((b.y0 - frame * b.rise) % (H + 80)) + H + 80) % (H + 80) - 40;
          return (
            <div
              key={`bk-${i}`}
              style={{
                position: 'absolute',
                left: b.x % W,
                top: y,
                width: b.size,
                height: b.size,
                borderRadius: '50%',
                background: 'radial-gradient(circle, rgba(235,176,76,0.65) 0%, transparent 72%)',
                opacity: b.opacity,
                filter: 'blur(2px)',
              }}
            />
          );
        })}
      </AbsoluteFill>

      {/* Stage Light behind Center Wordmark */}
      {stageLight > 0 && (
        <AbsoluteFill
          style={{
            pointerEvents: 'none',
            background: `radial-gradient(${vertical ? '760px 420px' : '920px 380px'} at ${W / 2}px ${H / 2 - 20}px, rgba(255,252,242,0.98), rgba(243,241,232,0.88) 55%, rgba(243,241,232,0) 78%)`,
            opacity: stageLight,
          }}
        />
      )}

      {/* Opening Warm Light Sweep */}
      {sweepOp > 0 && (
        <AbsoluteFill style={{ pointerEvents: 'none', mixBlendMode: 'overlay' }}>
          <div
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: sweepX - 280,
              width: 560,
              background: 'linear-gradient(90deg, transparent, rgba(255,244,220,1) 50%, transparent)',
              opacity: sweepOp,
            }}
          />
        </AbsoluteFill>
      )}

      {/* Letterpress Sign-off Wordmark */}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', pointerEvents: 'none' }}>
        <div style={{ textAlign: 'center', padding: '0 48px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: FONT_HEAD,
              fontSize: vertical ? 96 : 122,
              fontWeight: 800,
              color: PALETTE.ink,
              letterSpacing: '0.02em',
              lineHeight: 1.05,
              textShadow: '0 1px 0 rgba(255,255,255,0.85), 0 18px 40px rgba(24,26,31,0.14)',
            }}
          >
            {(() => {
              const t = interpolate(frame, [34, 42], [0, 1], { ...CLAMP, easing: Easing.bezier(0.2, 0.75, 0.3, 1) });
              return (
                <div
                  style={{
                    marginRight: vertical ? 24 : 34,
                    opacity: t,
                    transform: `translateY(${((1 - t) * 24).toFixed(2)}px) scale(${(1.32 - 0.32 * t).toFixed(3)})`,
                    filter: t < 0.995 ? `blur(${((1 - t) * 6).toFixed(2)}px)` : undefined,
                  }}
                >
                  <AstraMark size={vertical ? 104 : 132} color={PALETTE.crimson} ringColor={PALETTE.ochre} />
                </div>
              );
            })()}
            {LETTERS.map((ch, i) => {
              const d = Math.round(38 + i * 1.4);
              const t = interpolate(frame, [d, d + 8], [0, 1], { ...CLAMP, easing: Easing.bezier(0.2, 0.75, 0.3, 1) });
              return (
                <span
                  key={i}
                  style={{
                    display: 'inline-block',
                    whiteSpace: 'pre',
                    opacity: t,
                    transform: `translateY(${((1 - t) * 24).toFixed(2)}px) scale(${(1.32 - 0.32 * t).toFixed(3)})`,
                    filter: t < 0.995 ? `blur(${((1 - t) * 6).toFixed(2)}px)` : undefined,
                  }}
                >
                  {ch}
                </span>
              );
            })}
          </div>

          <div style={{ position: 'relative', height: 6, width: vertical ? 240 : 300, margin: '28px auto 0' }}>
            <div style={{ position: 'absolute', inset: 0, borderRadius: 3, background: PALETTE.crimson, transform: `scaleX(${rule})` }} />
            {ruleExt > 0 && ruleExtFade > 0 && (
              <>
                <div style={{ position: 'absolute', top: 2.5, height: 1.5, right: '100%', width: 180 * ruleExt, background: PALETTE.ochre, opacity: ruleExtFade }} />
                <div style={{ position: 'absolute', top: 2.5, height: 1.5, left: '100%', width: 180 * ruleExt, background: PALETTE.ochre, opacity: ruleExtFade }} />
              </>
            )}
          </div>

          <div
            style={{
              marginTop: 26,
              fontSize: vertical ? 44 : 56,
              fontWeight: 800,
              color: PALETTE.ink,
              opacity: tag,
              transform: `translateY(${((1 - tag) * 10).toFixed(2)}px)`,
            }}
          >
            《明日方舟：孤星》AI IDE 美化套件 · 开源免费
          </div>

          <div
            style={{
              marginTop: 18,
              display: 'inline-block',
              padding: '12px 28px',
              borderRadius: 12,
              background: PALETTE.ink,
              color: PALETTE.paper,
              fontFamily: FONT_MONO,
              fontSize: vertical ? 26 : 32,
              fontWeight: 700,
              letterSpacing: '0.06em',
              opacity: tag,
              transform: `translateY(${((1 - tag) * 10).toFixed(2)}px)`,
            }}
          >
            {REPO_SHORT}
          </div>
        </div>
      </AbsoluteFill>

      <Grain opacity={0.04} />
    </AbsoluteFill>
  );
};
