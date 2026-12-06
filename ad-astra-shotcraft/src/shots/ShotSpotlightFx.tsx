import React from 'react';
import { AbsoluteFill, Easing, Img, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { PALETTE } from '../tokens';
import { DustMotes, EASE, FONT_MONO, FONT_UI, Grain, alpha, ramp } from '../lib/motion';

export const SPOTLIGHT_FX_DURATION = 132;
export const DOUYIN_SPOTLIGHT_FX_DURATION = 147;

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const PUSH_EASE = Easing.bezier(0.35, 0, 0.2, 1);
const POP_EASE = Easing.bezier(0.2, 1.25, 0.3, 1);
const RESEAT_EASE = Easing.bezier(0.4, 0, 0.3, 1.05);

const GOLD = '#ebb04c';
const BEAM_CORE = 'rgba(255,250,238,0.98)';
const LAMP = '255,236,204';

export const ShotSpotlightFx: React.FC<{ vertical?: boolean }> = ({ vertical = false }) => {
  const frame = useCurrentFrame();
  const W = vertical ? 1080 : 1920;
  const H = vertical ? 1920 : 1080;

  // Rhythm beats: lamp snap -> sweep -> lock -> 2.5D push -> Z-lift + 2 outline laps -> reseat
  const LOCK = 28;
  const PUSH0 = 32;
  const PUSH1 = 50;
  const RISE0 = 48;
  const RISE1 = 58;
  const RESEAT0 = vertical ? 114 : 102;
  const LAND = vertical ? 130 : 116;

  // Stage lamp flicker ON (f1..6)
  const lamp = interpolate(frame, [1, 3, 4, 6], [0, 1, 0.62, 1], CLAMP);

  // Spotlight search coordinates (%)
  const ST = [4, 10, 13, 19, 22, 26, LOCK, PUSH1];
  const spotX = interpolate(frame, ST, [26, 26, 74, 74, 38, 38, 50, vertical ? 50 : 60], { ...CLAMP, easing: EASE.smooth });
  const spotY = interpolate(frame, ST, [32, 32, 42, 42, 60, 60, vertical ? 52 : 54, vertical ? 50 : 52], { ...CLAMP, easing: EASE.smooth });
  const poolBase = interpolate(frame, [20, LOCK, PUSH1], [380, 290, vertical ? 440 : 470], { ...CLAMP, easing: EASE.swift });
  const pulse = interpolate(frame, [LOCK, LOCK + 4, LOCK + 10], [0, 0.06, 0], CLAMP);
  const poolRx = poolBase * (1 + pulse);
  const poolRy = poolBase * 0.85 * (1 + pulse);
  const dark = interpolate(frame, [0, LOCK, PUSH1], [0.9, 0.92, 0.94], CLAMP);
  const cardLight = ramp(frame, LOCK + 4, PUSH1 - LOCK - 4, EASE.smooth);

  // Camera 2.5D push (layout CSS zoom keeps chromium raster crisp Q2)
  const pushT = interpolate(frame, [PUSH0, PUSH1], [0, 1], { ...CLAMP, easing: PUSH_EASE });
  const camZoom = vertical ? 1 + 0.14 * pushT : 1 + 0.22 * pushT;
  const rotY = (vertical ? 14 : 20) * pushT;
  const rotX = (vertical ? 4 : 6) * pushT;

  // Hero card Z-lift & reseat
  const rise = interpolate(frame, [RISE0, RISE1], [0, 1], { ...CLAMP, easing: POP_EASE });
  const reseat = interpolate(frame, [RESEAT0, LAND], [0, 1], { ...CLAMP, easing: RESEAT_EASE });
  const lift = rise * (1 - reseat);
  const bob = Math.sin(((frame - RISE1) / 38) * Math.PI * 2) * 5 * lift;
  const z = 110 * lift + bob;
  const press = interpolate(frame, [LAND - 4, LAND - 1, LAND], [1, 0.996, 1], CLAMP);
  const landPulse = interpolate(frame, [LAND - 4, LAND, LAND + 14], [0, 1, 0], CLAMP);

  // Dual gold outline beam laps
  const beam1Prog = interpolate(frame, [60, 74], [0, 1], { ...CLAMP, easing: EASE.linear });
  const beam1On = frame >= 59 && frame <= 75;
  const beam2Prog = interpolate(frame, [78, 96], [0, 1], { ...CLAMP, easing: EASE.swift });
  const beam2On = frame >= 77 && frame <= 97;
  const beamTrail = interpolate(frame, [96, 110], [0.42, 0], CLAMP);

  // Same-3D-space Note (C3): enters right after rise, settles cleanly back with card
  const noteIn = ramp(frame, 60, 14, EASE.out);
  const noteSettle = interpolate(frame, [RESEAT0 - 4, LAND], [0, 1], { ...CLAMP, easing: RESEAT_EASE });
  const noteZ = 4 + 72 * (1 - noteSettle);
  const hl = ramp(frame, 72, 12, EASE.swift);

  // Volumetric cone
  const px = (spotX / 100) * W;
  const py = (spotY / 100) * H;
  const sx = px + 340;
  const sy = -680;
  const coneW = poolRx * 0.62;
  const cone = `${sx - 24}px ${sy}px, ${sx + 24}px ${sy}px, ${px + coneW}px ${py}px, ${px - coneW}px ${py}px`;

  // Hero card geometry (left shifts clear right-of-note even at 1.22x 2.5D zoom)
  const cardW = vertical ? 880 : 920;
  const cardH = vertical ? 495 : 518;
  const cardX = vertical ? (1080 - cardW) / 2 : 835;
  const cardY = vertical ? 700 : 280;
  const shadow = `${-12 * lift}px ${14 * lift}px ${16 + 18 * lift}px rgba(8,8,10,${0.4 * lift}), ${-36 * lift}px ${50 * lift}px ${86 * lift}px rgba(8,8,10,${0.55 * lift})`;

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      {/* Shared 3D Theater Camera Container (C3: Card + Annotation inhabit same 3D space) */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          perspective: `${1400 * camZoom}px`,
          perspectiveOrigin: `${W / 2}px ${H / 2}px`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            width: W,
            height: H,
            zoom: camZoom,
            transformOrigin: `${W / 2}px ${H / 2}px`,
            transformStyle: 'preserve-3d',
            transform: `translate(${(W / 2 / camZoom - W / 2).toFixed(2)}px, ${(H / 2 / camZoom - H / 2).toFixed(2)}px) rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg)`,
          }}
        >
          {/* Ambient Blurred Real Mission Control Backdrop */}
          <Img
            src={staticFile('textures/03-mission-control-starfield.png')}
            style={{
              position: 'absolute',
              inset: 0,
              width: W,
              height: H,
              objectFit: 'cover',
              opacity: 0.42,
              filter: 'blur(3px) saturate(0.85)',
            }}
          />

          {/* Recessed Slot Base + Landing Pulse */}
          {(lift > 0.02 || landPulse > 0.02) && (
            <div
              style={{
                position: 'absolute',
                left: cardX - 3,
                top: cardY - 3,
                width: cardW + 6,
                height: cardH + 6,
                borderRadius: 18,
                transform: 'translateZ(2px)',
                border: `2px solid ${GOLD}`,
                opacity: Math.max(0.2 * lift, landPulse),
                boxShadow: landPulse > 0.02 ? `0 0 ${(28 * landPulse).toFixed(1)}px ${alpha(GOLD, 0.85)}` : undefined,
              }}
            />
          )}

          {/* Hero Live Shockwave Card: <Sequence from={LOCK}> fires shockwave peak right at spotlight lock */}
          <div
            style={{
              position: 'absolute',
              left: cardX,
              top: cardY,
              width: cardW,
              height: cardH,
              transform: `translateZ(${(z + 4).toFixed(2)}px) scale(${press})`,
              transformOrigin: 'center center',
              transformStyle: 'preserve-3d',
            }}
          >
            <div
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: 16,
                overflow: 'hidden',
                background: '#0d0f14',
                boxShadow: lift > 0.01 ? shadow : '0 22px 54px rgba(0,0,0,0.65)',
                border: `1.5px solid ${alpha(GOLD, 0.35 + 0.45 * lift)}`,
              }}
            >
              {/* Pre-lock frame holds peak static texture before live shockwave Sequence launches */}
              <Img
                src={staticFile('textures/fx_2.jpg')}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: frame < LOCK ? 1 : 0 }}
              />
              {!vertical ? (
                <>
                  <Sequence from={LOCK} durationInFrames={65}>
                    <OffthreadVideo
                      src={staticFile('clips/fx_2.mp4')}
                      muted
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  </Sequence>
                  <Sequence from={LOCK + 65} durationInFrames={50}>
                    <OffthreadVideo
                      src={staticFile('clips/fx_4.mp4')}
                      muted
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  </Sequence>
                </>
              ) : (
                <>
                  <Sequence from={LOCK} durationInFrames={62}>
                    <OffthreadVideo
                      src={staticFile('clips/fx_2.mp4')}
                      muted
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  </Sequence>
                  <Sequence from={LOCK + 62} durationInFrames={60}>
                    <OffthreadVideo
                      src={staticFile('clips/fx_4.mp4')}
                      muted
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  </Sequence>
                </>
              )}

              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: `linear-gradient(200deg, rgba(${LAMP},0.28), rgba(${LAMP},0) 45%, rgba(16,12,8,0.12) 100%)`,
                  opacity: lift,
                  pointerEvents: 'none',
                }}
              />
            </div>

            {/* Dual Champagne Perimeter Trace Beams */}
            {(beam1On || beam2On) && (
              <svg
                width={cardW + 8}
                height={cardH + 8}
                viewBox={`0 0 ${cardW + 8} ${cardH + 8}`}
                style={{
                  position: 'absolute',
                  left: -4,
                  top: -4,
                  overflow: 'visible',
                  pointerEvents: 'none',
                  opacity: beam1On ? 1 : 0.68,
                  filter: `drop-shadow(0 0 8px ${alpha(GOLD, 0.9)}) drop-shadow(0 0 20px rgba(255,236,200,0.55))`,
                }}
              >
                <rect
                  x={2}
                  y={2}
                  width={cardW + 4}
                  height={cardH + 4}
                  rx={16}
                  fill="none"
                  stroke={GOLD}
                  strokeWidth={beam1On ? 5 : 3.5}
                  strokeLinecap="round"
                  pathLength={1}
                  strokeDasharray="0.18 1"
                  strokeDashoffset={-(beam1On ? beam1Prog : beam2Prog)}
                />
                <rect
                  x={2}
                  y={2}
                  width={cardW + 4}
                  height={cardH + 4}
                  rx={16}
                  fill="none"
                  stroke={BEAM_CORE}
                  strokeWidth={beam1On ? 2.5 : 1.75}
                  strokeLinecap="round"
                  pathLength={1}
                  strokeDasharray="0.18 1"
                  strokeDashoffset={-(beam1On ? beam1Prog : beam2Prog)}
                />
              </svg>
            )}
            {beamTrail > 0.01 && (
              <div
                style={{
                  position: 'absolute',
                  inset: -3,
                  borderRadius: 19,
                  border: `1.5px solid ${GOLD}`,
                  opacity: beamTrail,
                  pointerEvents: 'none',
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Screen-Space Theater Dimming + Pool */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(${(poolRx * 1.4).toFixed(1)}px ${(poolRy * 1.4).toFixed(1)}px at ${spotX}% ${spotY}%, rgba(12,13,16,0) 0%, rgba(12,13,16,0.22) 40%, rgba(12,13,16,${(dark * 0.85).toFixed(3)}) 78%, rgba(12,13,16,${dark.toFixed(3)}) 100%)`,
          mixBlendMode: 'multiply',
          pointerEvents: 'none',
          opacity: lamp * (1 - 0.38 * cardLight),
        }}
      />
      <AbsoluteFill
        style={{
          background: 'rgba(10,12,16,1)',
          mixBlendMode: 'multiply',
          opacity: 0.85 * (1 - lamp),
          pointerEvents: 'none',
        }}
      />

      {/* Volumetric Tungsten Cone + Floating Dust */}
      <AbsoluteFill
        style={{
          mixBlendMode: 'screen',
          pointerEvents: 'none',
          opacity: lamp * (1 - 0.42 * pushT),
        }}
      >
        <div style={{ position: 'absolute', inset: 0, filter: 'blur(26px)' }}>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              clipPath: `polygon(${cone})`,
              background: `linear-gradient(${(Math.atan2(py - sy, px - sx) * 180 / Math.PI - 90).toFixed(1)}deg, rgba(${LAMP},0.32) 0%, rgba(${LAMP},0.14) 60%, rgba(${LAMP},0.04) 100%)`,
            }}
          />
        </div>
        <div style={{ position: 'absolute', inset: 0, clipPath: `polygon(${cone})` }}>
          <DustMotes count={34} color="#fff1dc" opacityScale={0.75} seed={4} />
        </div>
      </AbsoluteFill>

      {/* Self-Luminous 3D NoteCam Layer sharing exact 3D camera transform above theater dimming */}
      {frame >= 56 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            perspective: `${1400 * camZoom}px`,
            perspectiveOrigin: `${W / 2}px ${H / 2}px`,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              position: 'absolute',
              width: W,
              height: H,
              zoom: camZoom,
              transformOrigin: `${W / 2}px ${H / 2}px`,
              transformStyle: 'preserve-3d',
              transform: `translate(${(W / 2 / camZoom - W / 2).toFixed(2)}px, ${(H / 2 / camZoom - H / 2).toFixed(2)}px) rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg)`,
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: vertical ? 96 : 306,
                top: vertical ? 290 : 352,
                width: vertical ? 888 : 530,
                padding: '26px 32px',
                borderRadius: 20,
                background: 'radial-gradient(ellipse 95% 95% at 45% 50%, rgba(14,16,21,0.95) 0%, rgba(14,16,21,0.78) 74%, rgba(14,16,21,0) 100%)',
                opacity: noteIn,
                transform: `translateZ(${noteZ.toFixed(2)}px) translateY(${((1 - noteIn) * 24).toFixed(2)}px)`,
                transformStyle: 'preserve-3d',
                filter: noteIn < 0.99 ? `blur(${((1 - noteIn) * 4).toFixed(2)}px)` : undefined,
              }}
            >
              <div style={{ fontFamily: FONT_MONO, fontSize: vertical ? 32 : 28, fontWeight: 700, letterSpacing: '0.1em', color: GOLD, marginBottom: 12 }}>
                CANVAS CRT · PHASE SHOCKWAVE
              </div>
              <div style={{ fontSize: vertical ? 72 : 56, fontWeight: 800, color: '#f4f2ea', lineHeight: 1.12 }}>
                相位切换冲击波
              </div>
              <div style={{ position: 'relative', display: 'inline-block', marginTop: 12 }}>
                <div
                  style={{
                    position: 'absolute',
                    left: -8,
                    top: '8%',
                    bottom: '4%',
                    width: `calc(${hl.toFixed(4)} * (100% + 16px))`,
                    background: '#d6493f',
                    borderRadius: 8,
                  }}
                />
                <div style={{ position: 'relative', fontSize: vertical ? 62 : 48, fontWeight: 800, color: '#f4f2ea', whiteSpace: 'nowrap' }}>
                  全域荧光扫描 · 流畅过渡
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <Grain opacity={0.05} blend="soft-light" />
    </AbsoluteFill>
  );
};
