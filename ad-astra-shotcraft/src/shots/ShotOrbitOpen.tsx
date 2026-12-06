import React from 'react';
import { AbsoluteFill, Easing, Freeze, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { PHASES } from '../tokens';
import { AstraMark, EASE, FONT_HEAD, FONT_MONO, FONT_UI, Grain, StageBackdrop, alpha, ramp, springAt } from '../lib/motion';

export const ORBIT_OPEN_DURATION = 115;

const RX = 720;
const RY = 380;
const CW = 400;
const CH = 225;
const N = 8;
const ROT_SPEED = 0.28;
const RING_IN = 22;
const RING_SCALE_FROM = 0.62;
const PLAY_START = 22;
const DEPTH_SCALE = 0.12;

const LINE1 = '把《明日方舟：孤星》装进 AI IDE';
const LINE2 = 'AD ASTRA // 孤星';
const KICKER = '6 PHASES · 6.0S BOOT · NATIVE STUDIO';

const S1 = 58; // >=56px Q11
const S2 = 136;
const MARKER_AT = 42;

const CARD_SOURCES = [
  { img: PHASES[0].texBoot, code: 'RL-01', title: 'TRIMOUNT · 白昼穹顶', accent: PHASES[0].stageAccent },
  { img: PHASES[1].texBoot, code: 'RL-02', title: 'AD ASTRA · 星荚破穹', accent: PHASES[1].stageAccent },
  { img: 'textures/01-mission-control-lunar.png', code: 'UI-01', title: 'FLIGHT DECK · LUNAR', accent: '#ebb04c' },
  { img: PHASES[2].texBoot, code: 'RL-03', title: 'PIONEER · 莱茵卷宗', accent: PHASES[2].stageAccent },
  { img: PHASES[3].texBoot, code: 'RL-04', title: 'ARC-01 · 能量静止井', accent: PHASES[3].stageAccent },
  { img: 'textures/02-flight-control-studio.png', code: 'TRK-B', title: 'AD ASTRA STUDIO', accent: '#7ec5ba' },
  { img: PHASES[4].texBoot, code: 'RL-05', title: 'PRESERVER · 单色显像', accent: PHASES[4].stageAccent },
  { img: PHASES[5].texBoot, code: 'RL-06', title: 'FRISTON · 石棺终端', accent: PHASES[5].stageAccent },
];

const charStyle = (frame: number, at: number, size: number, dist: number): React.CSSProperties => {
  const dur = size >= 100 ? 12 : 9;
  const t = ramp(frame, at, dur, EASE.snappy);
  return {
    display: 'inline-block',
    whiteSpace: 'pre',
    opacity: t,
    transform: `translateY(${((1 - t) * -dist).toFixed(2)}px)`,
    filter: t < 0.995 ? `blur(${((1 - t) * (size >= 100 ? 6 : 4)).toFixed(2)}px)` : undefined,
  };
};

const OrbitCard: React.FC<{ item: (typeof CARD_SOURCES)[number] }> = ({ item }) => {
  const f = useCurrentFrame();
  const sheen = interpolate(f, [6, 36], [-120, 480], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: EASE.smooth });
  return (
    <div style={{ position: 'relative', width: 960, height: 540, background: '#14171c', overflow: 'hidden', fontFamily: FONT_UI }}>
      <Img src={staticFile(item.img)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: 0.94 }} />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(180deg, rgba(14,16,20,0.02) 45%, rgba(14,16,20,0.68) 100%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: sheen,
          width: 140,
          background: 'linear-gradient(90deg, transparent, rgba(255,244,218,0.16), transparent)',
          transform: 'skewX(-18deg)',
        }}
      />
      <div style={{ position: 'absolute', left: 36, right: 36, bottom: 32, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ padding: '6px 14px', borderRadius: 6, background: item.accent, color: '#111317', fontFamily: FONT_MONO, fontSize: 28, fontWeight: 700 }}>
            {item.code}
          </span>
          <span style={{ fontSize: 34, fontWeight: 700, color: '#f4f2ea', letterSpacing: '-0.02em' }}>{item.title}</span>
        </div>
      </div>
    </div>
  );
};

export const ShotOrbitOpen: React.FC<{ duration?: number }> = ({ duration = ORBIT_OPEN_DURATION }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const ringIn = ramp(frame, 0, RING_IN, EASE.snappy);
  const ringScale = RING_SCALE_FROM + (1 - RING_SCALE_FROM) * ringIn;
  const rot = t * ROT_SPEED;
  const track = ramp(frame, 0, 28, EASE.out);
  const push = 1 + 0.025 * ramp(frame, 36, duration - 36, EASE.smooth);

  const marker = Math.min(1.03, springAt(frame, MARKER_AT, { damping: 20, stiffness: 190 }));
  const kickerIn = ramp(frame, 52, 16, EASE.out);

  const l1 = Array.from(LINE1);
  const l2 = Array.from(LINE2);
  const renderLine2 = (color: string) =>
    l2.map((ch, j) => (
      <span key={j} style={{ ...charStyle(frame, 14 + j * 1.6, S2, 28), color, fontFamily: FONT_HEAD, fontWeight: 800 }}>
        {ch}
      </span>
    ));

  const edge = Math.min(1, Math.max(0, (Math.min(1, marker) * 1.18 - 0.08) / 1.0));
  const clipR = ((1 - edge) * 100).toFixed(2);
  const clipL = (edge * 100).toFixed(2);

  return (
    <AbsoluteFill style={{ background: '#111317', fontFamily: FONT_UI, overflow: 'hidden' }}>
      <StageBackdrop tone="dark" accent="#ebb04c" vignette={0.65} />

      <AbsoluteFill style={{ transform: `scale(${push.toFixed(4)})` }}>
        <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
          <ellipse
            cx={960}
            cy={540}
            rx={RX * ringScale}
            ry={RY * ringScale}
            fill="none"
            stroke={alpha('#ebb04c', 0.22)}
            strokeWidth={1.6}
            pathLength={1}
            strokeDasharray="1"
            strokeDashoffset={1 - track}
          />
          <ellipse
            cx={960}
            cy={540}
            rx={RX * ringScale * 0.68}
            ry={RY * ringScale * 0.68}
            fill="none"
            stroke={alpha('#d6493f', 0.14)}
            strokeWidth={1}
            strokeDasharray="6 10"
            opacity={track}
          />
        </svg>

        {CARD_SOURCES.map((item, i) => {
          const theta = -Math.PI / 2 + (i * Math.PI * 2) / N + rot;
          const x = 960 + Math.cos(theta) * RX * ringScale;
          const y = 540 + Math.sin(theta) * RY * ringScale;
          const depth = Math.sin(theta);
          const s = 1 + DEPTH_SCALE * depth;
          const op = ramp(frame, 1 + i * 1.5, 10, EASE.out);
          const grow = 0.9 + 0.1 * op;
          const far = Math.max(0, -depth);
          const elev = 14 + 12 * depth;
          return (
            <div
              key={item.code}
              style={{
                position: 'absolute',
                left: x - (CW * s) / 2,
                top: y - (CH * s) / 2,
                width: CW * s,
                height: CH * s,
                borderRadius: 14,
                overflow: 'hidden',
                opacity: op,
                transform: `scale(${grow.toFixed(4)})`,
                zIndex: 10 + Math.round(depth * 5),
                boxShadow: `inset 0 1px 0 rgba(255,255,255,0.10), 0 0 0 1px ${alpha(item.accent, 0.35)}, 0 ${(elev * 0.6).toFixed(1)}px ${(elev * 1.6).toFixed(1)}px rgba(0,0,0,${(0.48 + 0.22 * depth).toFixed(2)})`,
                filter: far > 0.08 ? `blur(${(far * 1.4).toFixed(2)}px)` : undefined,
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: 960,
                  height: 540,
                  transform: `scale(${((CW * s) / 960).toFixed(5)})`,
                  transformOrigin: 'top left',
                }}
              >
                <Freeze frame={Math.max(0, frame - PLAY_START)}>
                  <OrbitCard item={item} />
                </Freeze>
              </div>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: `linear-gradient(180deg, rgba(255,255,255,${(0.04 * Math.max(0, depth)).toFixed(3)}) 0%, rgba(10,12,16,${(0.55 * far).toFixed(3)}) 100%)`,
                }}
              />
            </div>
          );
        })}

        {/* Scrim isolating hero typography cleanly */}
        <div
          style={{
            position: 'absolute',
            left: 140,
            top: 215,
            width: 1640,
            height: 640,
            zIndex: 25,
            background: `radial-gradient(ellipse 56% 54% at 50% 50%, ${alpha('#0c0e12', 0.94)} 0%, ${alpha('#0c0e12', 0.8)} 52%, ${alpha('#0c0e12', 0)} 78%)`,
          }}
        />

        {/* Hero Typography */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 342, textAlign: 'center', zIndex: 30 }}>
          <div style={{ fontSize: S1, fontWeight: 600, letterSpacing: '0.02em', color: '#dad6ca', whiteSpace: 'nowrap', lineHeight: 1.05 }}>
            {l1.map((ch, i) => (
              <span key={i} style={charStyle(frame, 6 + i * 0.9, S1, 22)}>
                {ch}
              </span>
            ))}
          </div>

          <div
            style={{
              marginTop: 32,
              display: 'inline-block',
              position: 'relative',
              fontSize: S2,
              letterSpacing: '-0.02em',
              lineHeight: 1.08,
              whiteSpace: 'nowrap',
            }}
          >
            <span
              aria-hidden
              style={{
                position: 'absolute',
                left: '-0.12em',
                right: '-0.12em',
                top: '0.08em',
                bottom: '0.04em',
                background: 'linear-gradient(90deg, #d6493f 0%, #ebb04c 100%)',
                borderRadius: 10,
                transformOrigin: 'left center',
                transform: `scaleX(${marker.toFixed(4)})`,
                boxShadow: marker > 0.02 ? `0 0 60px ${alpha('#d6493f', 0.34)}` : undefined,
              }}
            />
            <span style={{ position: 'relative', display: 'inline-block', clipPath: `inset(-20% 0 -20% ${clipL}%)` }}>
              {renderLine2('#f4f2ea')}
            </span>
            <span
              aria-hidden
              style={{ position: 'absolute', left: 0, top: 0, display: 'inline-block', clipPath: `inset(-20% ${clipR}% -20% 0)` }}
            >
              {renderLine2('#14161b')}
            </span>
          </div>

          <div
            style={{
              marginTop: 40,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 18,
              opacity: kickerIn,
              transform: `translateY(${((1 - kickerIn) * 12).toFixed(2)}px)`,
            }}
          >
            <AstraMark size={42} color="#ebb04c" ringColor="#d6493f" />
            <span style={{ fontFamily: FONT_MONO, fontSize: 32, fontWeight: 700, letterSpacing: '0.16em', color: '#f4f2ea' }}>
              {KICKER}
            </span>
          </div>
        </div>
      </AbsoluteFill>
      <Grain opacity={0.05} />
    </AbsoluteFill>
  );
};
