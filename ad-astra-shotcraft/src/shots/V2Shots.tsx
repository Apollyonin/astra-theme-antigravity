import React from 'react';
import { AbsoluteFill, Easing, Img, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { CreditRibbon } from '../lib/CreditRibbon';
import {
  AstraMark,
  EASE,
  FONT_HEAD,
  FONT_MONO,
  FONT_UI,
  Grain,
  StageBackdrop,
  alpha,
  ramp,
  springAt,
} from '../lib/motion';
import { ECOSYSTEM_CREDITS } from '../timelineV2';
import { PALETTE, PHASES } from '../tokens';

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// Helper that plays a video clip without using unsupported <OffthreadVideo loop>.
// Chains a second <Sequence> only if shotDuration exceeds clipDuration.
const SafeClip: React.FC<{
  src: string;
  clipFrames: number;
  shotDuration: number;
  style?: React.CSSProperties;
}> = ({ src, clipFrames, shotDuration, style }) => {
  if (shotDuration <= clipFrames) {
    return <OffthreadVideo src={staticFile(src)} muted style={style} />;
  }
  return (
    <>
      <Sequence from={0} durationInFrames={clipFrames}>
        <OffthreadVideo src={staticFile(src)} muted style={style} />
      </Sequence>
      <Sequence from={clipFrames} durationInFrames={Math.max(1, shotDuration - clipFrames)}>
        <OffthreadVideo src={staticFile(src)} muted style={style} />
      </Sequence>
    </>
  );
};

// Reusable zoomed crop of the bottom telemetry composer tray (1920x1080 source)
const BottomDockZoomLens: React.FC<{
  src: string;
  clipFrames: number;
  shotDuration: number;
  width: number;
  height: number;
  centerX?: number;
  centerY?: number;
  zoomScale?: number;
  borderColor?: string;
  label?: string;
}> = ({
  src,
  clipFrames,
  shotDuration,
  width,
  height,
  centerX = 934,
  centerY = 980,
  zoomScale = 1.2,
  borderColor = PALETTE.ochre,
  label = 'ZOOM · UNIFIED BOTTOM TELEMETRY DOCK',
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
      <div
        style={{
          marginBottom: 6,
          display: 'inline-flex',
          alignItems: 'center',
          padding: '4px 12px',
          borderRadius: 6,
          background: 'rgba(13, 15, 20, 0.92)',
          border: `1px solid ${alpha(borderColor, 0.7)}`,
          fontFamily: FONT_MONO,
          fontSize: 15,
          fontWeight: 700,
          letterSpacing: '0.06em',
          color: borderColor,
        }}
      >
        {label}
      </div>
      <div
        style={{
          position: 'relative',
          width,
          height: height - 34,
          borderRadius: 16,
          overflow: 'hidden',
          border: `2px solid ${borderColor}`,
          background: '#0d0f14',
          boxShadow: `0 24px 60px rgba(0,0,0,0.75), 0 0 0 1px ${alpha(PALETTE.cream, 0.08)}`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: width / 2 - centerX,
            top: (height - 34) / 2 - centerY,
            width: 1920,
            height: 1080,
            transform: `scale(${zoomScale})`,
            transformOrigin: `${centerX}px ${centerY}px`,
          }}
        >
          <SafeClip
            src={src}
            clipFrames={clipFrames}
            shotDuration={shotDuration}
            style={{ width: 1920, height: 1080, objectFit: 'cover' }}
          />
        </div>
      </div>
    </div>
  );
};

// ============================================================
// SHOT 1: Dual Ecosystem Hero Opening (Landscape + Portrait)
// ============================================================
export const ShotV2HeroOpen: React.FC<{ duration: number; vertical?: boolean }> = ({
  duration,
  vertical = false,
}) => {
  const frame = useCurrentFrame();
  const titleIn = springAt(frame, 2, { damping: 16, stiffness: 190 });
  const cardsIn = springAt(frame, 10, { damping: 18, stiffness: 150 });
  const push = ramp(frame, 0, duration, EASE.smooth);
  const W = vertical ? 1080 : 1920;

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <StageBackdrop tone="dark" accent={PALETTE.crimson} vignette={0.55} />

      {/* Header Band */}
      <div
        style={{
          position: 'absolute',
          left: vertical ? 56 : 72,
          right: vertical ? 56 : 72,
          top: vertical ? 248 : 54,
          display: 'flex',
          flexDirection: vertical ? 'column' : 'row',
          alignItems: vertical ? 'flex-start' : 'center',
          justifyContent: 'space-between',
          gap: vertical ? 18 : 24,
          opacity: titleIn,
          transform: `translateY(${(1 - titleIn) * 28}px)`,
        }}
      >
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
            <AstraMark size={vertical ? 34 : 38} color={PALETTE.ochre} ringColor={PALETTE.crimson} />
            <span
              style={{
                fontFamily: FONT_MONO,
                fontSize: vertical ? 22 : 20,
                fontWeight: 700,
                letterSpacing: '0.12em',
                color: PALETTE.ochre,
              }}
            >
              AD ASTRA // LONE TRAIL v1.1.2.5
            </span>
          </div>
          <div
            style={{
              marginTop: 10,
              fontFamily: FONT_HEAD,
              fontSize: vertical ? 64 : 58,
              fontWeight: 800,
              lineHeight: 1.08,
              color: PALETTE.cream,
              letterSpacing: '-0.02em',
            }}
          >
            {vertical ? (
              <>
                双生态原生兼容适配
                <br />
                <span style={{ color: PALETTE.ochre }}>离线逐帧直渲实录</span>
              </>
            ) : (
              <>
                数据显示优化 + <span style={{ color: PALETTE.teal }}>Obsidian Prism</span> 双生态适配
              </>
            )}
          </div>
        </div>

        <div
          style={{
            padding: vertical ? '12px 18px' : '12px 20px',
            borderRadius: 10,
            background: alpha('#1b1f27', 0.92),
            border: `1.5px solid ${alpha(PALETTE.ochre, 0.5)}`,
            fontFamily: FONT_MONO,
            fontSize: vertical ? 20 : 18,
            fontWeight: 600,
            color: PALETTE.cream,
            whiteSpace: 'nowrap',
          }}
        >
          100% NATIVE CSSOM + SHADOW DOM
        </div>
      </div>

      {/* Dual Stage Cards */}
      {vertical ? (
        <div
          style={{
            position: 'absolute',
            left: 56,
            right: 56,
            top: 540,
            display: 'flex',
            flexDirection: 'column',
            gap: 22,
            opacity: cardsIn,
            transform: `scale(${0.94 + 0.06 * cardsIn + 0.02 * push})`,
          }}
        >
          <div
            style={{
              height: 390,
              borderRadius: 20,
              overflow: 'hidden',
              position: 'relative',
              border: `2.5px solid ${PALETTE.ochre}`,
              boxShadow: '0 26px 60px rgba(0,0,0,0.8)',
            }}
          >
            <SafeClip
              src="clips/v2_dp_cycle.mp4"
              clipFrames={240}
              shotDuration={duration}
              style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 92%' }}
            />
            <div
              style={{
                position: 'absolute',
                left: 18,
                top: 16,
                padding: '7px 14px',
                borderRadius: 8,
                background: 'rgba(13,15,20,0.92)',
                border: `1px solid ${PALETTE.ochre}`,
                fontFamily: FONT_MONO,
                fontSize: 22,
                fontWeight: 700,
                color: PALETTE.ochre,
              }}
            >
              重点一 · 《数据显示优化》拓展包底栏融合
            </div>
          </div>

          <div
            style={{
              height: 390,
              borderRadius: 20,
              overflow: 'hidden',
              position: 'relative',
              border: `2.5px solid ${PALETTE.teal}`,
              boxShadow: '0 26px 60px rgba(0,0,0,0.8)',
            }}
          >
            <SafeClip
              src="clips/v2_prism_cycle.mp4"
              clipFrames={240}
              shotDuration={duration}
              style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 92%' }}
            />
            <div
              style={{
                position: 'absolute',
                left: 18,
                top: 16,
                padding: '7px 14px',
                borderRadius: 8,
                background: 'rgba(13,15,20,0.92)',
                border: `1px solid ${PALETTE.teal}`,
                fontFamily: FONT_MONO,
                fontSize: 22,
                fontWeight: 700,
                color: PALETTE.teal,
              }}
            >
              重点二 · OBSIDIAN PRISM 独立兼容（无拓展包）
            </div>
          </div>
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            left: 72,
            right: 72,
            top: 226,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 36,
            opacity: cardsIn,
            transform: `scale(${0.94 + 0.06 * cardsIn + 0.02 * push})`,
          }}
        >
          {[
            {
              src: 'clips/v2_dp_cycle.mp4',
              tag: '重点一 // 数据显示优化拓展包',
              sub: 'AGY Capsule + Antigrative Dashboard · 下边栏六风格融合',
              color: PALETTE.ochre,
              rot: -2.2,
            },
            {
              src: 'clips/v2_prism_cycle.mp4',
              tag: '重点二 // OBSIDIAN PRISM 独立兼容',
              sub: '无《数据显示优化》拓展包 · Prism Dock + 512K试剂瓶全自适应',
              color: PALETTE.teal,
              rot: 2.2,
            },
          ].map((item) => (
            <div
              key={item.tag}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                transform: `perspective(1200px) rotateY(${item.rot}deg)`,
              }}
            >
              <div
                style={{
                  height: 540,
                  borderRadius: 18,
                  overflow: 'hidden',
                  border: `2.5px solid ${item.color}`,
                  boxShadow: '0 28px 70px rgba(0,0,0,0.82)',
                }}
              >
                <SafeClip
                  src={item.src}
                  clipFrames={240}
                  shotDuration={duration}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </div>
              <div
                style={{
                  padding: '14px 18px',
                  borderRadius: 12,
                  background: 'rgba(17,19,24,0.92)',
                  border: `1.5px solid ${alpha(item.color, 0.5)}`,
                }}
              >
                <div style={{ fontFamily: FONT_MONO, fontSize: 18, fontWeight: 700, color: item.color }}>{item.tag}</div>
                <div style={{ marginTop: 4, fontSize: 22, fontWeight: 700, color: PALETTE.cream }}>{item.sub}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      <CreditRibbon mode="all" vertical={vertical} bottomOffset={vertical ? 276 : 24} />
      <Grain opacity={0.035} />
    </AbsoluteFill>
  );
};

// ============================================================
// SHOT 2 (Landscape): Focus 1 DataPack Bottom Dock Deep Showcase
// ============================================================
export const ShotV2DataPackHero: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const enter = springAt(frame, 2, { damping: 18, stiffness: 160 });
  const zoomReveal = ramp(frame, 16, 20, EASE.snappy);

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <StageBackdrop tone="dark" accent={PALETTE.ochre} vignette={0.5} />

      {/* Top Caption Bar */}
      <div
        style={{
          position: 'absolute',
          left: 64,
          right: 64,
          top: 34,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          opacity: enter,
        }}
      >
        <div>
          <div style={{ fontFamily: FONT_MONO, fontSize: 18, fontWeight: 700, color: PALETTE.ochre, letterSpacing: '0.1em' }}>
            FOCUS 01 // 《数据显示优化》拓展包下边栏深度适配
          </div>
          <div style={{ marginTop: 4, fontSize: 38, fontWeight: 800, color: PALETTE.cream }}>
            AGY Capsule × Antigrative Dashboard · 统一底栏融合
          </div>
        </div>
        <div
          style={{
            padding: '10px 18px',
            borderRadius: 10,
            background: 'rgba(17,19,24,0.92)',
            border: `1.5px solid ${PALETTE.ochre}`,
            fontFamily: FONT_MONO,
            fontSize: 18,
            fontWeight: 700,
            color: PALETTE.ochre,
          }}
        >
          SHADOW ::part() + 统一 Tray 停靠
        </div>
      </div>

      {/* Main Showcase Stage */}
      <div
        style={{
          position: 'absolute',
          left: 64,
          top: 142,
          width: 1180,
          height: 664,
          borderRadius: 16,
          overflow: 'hidden',
          border: `2px solid ${alpha(PALETTE.cream, 0.25)}`,
          boxShadow: '0 28px 64px rgba(0,0,0,0.8)',
          opacity: enter,
          transform: `translateY(${(1 - enter) * 20}px)`,
        }}
      >
        <SafeClip
          src="clips/v2_dp_cycle.mp4"
          clipFrames={240}
          shotDuration={duration}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </div>

      {/* Right Column: Engineering Contract Breakdown + Live Zoom Lens */}
      <div
        style={{
          position: 'absolute',
          left: 1272,
          right: 64,
          top: 142,
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          opacity: enter,
        }}
      >
        {[
          {
            k: '01 · 统一双扩展停靠',
            d: '自动测量 #deck-metrics-strip 宽度并将 AGY Capsule 与 Pulse 状态栏拼入单一底栏。',
          },
          {
            k: '02 · 六极性实时透传',
            d: '向 Shadow DOM 动态注入 --pulse-* 与 --card/--foreground 令牌，浅深极性自动跟随。',
          },
          {
            k: '03 · 卡片几何协同',
            d: 'RL-03/RL-04 自动切换 4px/6px 锐利折角，#speed-card 悬浮窗不遮挡输入操作。',
          },
        ].map((card) => (
          <div
            key={card.k}
            style={{
              padding: '15px 18px',
              borderRadius: 12,
              background: 'rgba(20, 23, 30, 0.92)',
              border: `1px solid ${alpha(PALETTE.ochre, 0.35)}`,
            }}
          >
            <div style={{ fontFamily: FONT_MONO, fontSize: 18, fontWeight: 700, color: PALETTE.ochre }}>{card.k}</div>
            <div style={{ marginTop: 6, fontSize: 19, lineHeight: 1.45, color: '#dde1ea' }}>{card.d}</div>
          </div>
        ))}

        {/* Bottom-Bar Magnified Live Crop */}
        <div
          style={{
            marginTop: 6,
            opacity: zoomReveal,
            transform: `translateY(${(1 - zoomReveal) * 24}px)`,
          }}
        >
          <BottomDockZoomLens
            src="clips/v2_dp_cycle.mp4"
            clipFrames={240}
            shotDuration={duration}
            width={584}
            height={196}
            centerX={1195}
            centerY={868}
            zoomScale={1.12}
            label="#SPEED-CARD 悬浮详情 · ADAPTIVE POPOVER"
          />
        </div>
      </div>

      {/* Full-Width Zoom Lens Bottom Strip Left */}
      <div
        style={{
          position: 'absolute',
          left: 64,
          top: 816,
          opacity: zoomReveal,
        }}
      >
        <BottomDockZoomLens
          src="clips/v2_dp_cycle.mp4"
          clipFrames={240}
          shotDuration={duration}
          width={1180}
          height={132}
          centerX={934}
          centerY={988}
          zoomScale={1.22}
          label="BOTTOM TRAY // 5H · 周配额 · 14d · TOK/S · 缓存命中 · CTX 百分比随主题同步"
        />
      </div>

      <CreditRibbon mode="datapack" bottomOffset={22} />
      <Grain opacity={0.035} />
    </AbsoluteFill>
  );
};

// ============================================================
// SHOT 3 & 5 (Landscape): Six-Style Simultaneous Matrix
// ============================================================
export const ShotV2Matrix6: React.FC<{
  mode: 'datapack' | 'prism';
  duration: number;
}> = ({ mode, duration }) => {
  const frame = useCurrentFrame();
  const isPrism = mode === 'prism';

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <StageBackdrop tone="dark" accent={isPrism ? PALETTE.teal : PALETTE.ochre} vignette={0.48} />

      <div
        style={{
          position: 'absolute',
          left: 56,
          right: 56,
          top: 28,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div style={{ fontSize: 36, fontWeight: 800, color: PALETTE.cream }}>
          {isPrism
            ? '重点二 // OBSIDIAN PRISM 六套孤星风格全兼容矩阵（无《数据显示优化》拓展包）'
            : '重点一 // 《数据显示优化》拓展包 · 六套孤星风格下边栏全适配矩阵'}
        </div>
        <div
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            background: 'rgba(13,15,20,0.92)',
            border: `1.5px solid ${isPrism ? PALETTE.teal : PALETTE.ochre}`,
            fontFamily: FONT_MONO,
            fontSize: 18,
            fontWeight: 700,
            color: isPrism ? PALETTE.teal : PALETTE.ochre,
          }}
        >
          {isPrism ? 'ZERO DATAPACK · LIGHT/DARK AUTO' : 'LIGHT & DARK POLARITIES · 6 PRESETS'}
        </div>
      </div>

      {/* 3x2 Live Simultaneous Grid */}
      <div
        style={{
          position: 'absolute',
          left: 56,
          right: 56,
          top: 96,
          bottom: 104,
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gridTemplateRows: 'repeat(2, 1fr)',
          gap: 18,
        }}
      >
        {PHASES.map((phase, idx) => {
          const cardIn = springAt(frame, idx * 3, { damping: 18, stiffness: 170 });
          const clipSrc = isPrism ? `clips/v2_prism_${idx + 1}.mp4` : `clips/v2_dp_${idx + 1}.mp4`;
          return (
            <div
              key={phase.id}
              style={{
                position: 'relative',
                borderRadius: 14,
                overflow: 'hidden',
                border: `2px solid ${phase.stageAccent}`,
                boxShadow: '0 18px 40px rgba(0,0,0,0.75)',
                opacity: cardIn,
                transform: `scale(${0.92 + 0.08 * cardIn})`,
              }}
            >
              <SafeClip
                src={clipSrc}
                clipFrames={105}
                shotDuration={duration}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              {/* Bottom Phase Label Overlay */}
              <div
                style={{
                  position: 'absolute',
                  left: 12,
                  top: 10,
                  padding: '5px 11px',
                  borderRadius: 6,
                  background: 'rgba(13,15,20,0.92)',
                  border: `1px solid ${phase.stageAccent}`,
                  fontFamily: FONT_MONO,
                  fontSize: 16,
                  fontWeight: 700,
                  color: phase.stageAccent,
                }}
              >
                {phase.code} {phase.enName} · {phase.polarity}
              </div>
            </div>
          );
        })}
      </div>

      <CreditRibbon mode={mode} bottomOffset={18} />
      <Grain opacity={0.03} />
    </AbsoluteFill>
  );
};

// ============================================================
// SHOT 4 (Landscape): Focus 2 Obsidian Prism Standalone Hero
// ============================================================
export const ShotV2PrismHero: React.FC<{ duration: number; vertical?: boolean }> = ({
  duration,
  vertical = false,
}) => {
  const frame = useCurrentFrame();
  const enter = springAt(frame, 2, { damping: 18, stiffness: 160 });

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <StageBackdrop tone="dark" accent={PALETTE.teal} vignette={0.5} />

      <div
        style={{
          position: 'absolute',
          left: vertical ? 52 : 64,
          right: vertical ? 52 : 64,
          top: vertical ? 248 : 34,
          display: 'flex',
          flexDirection: vertical ? 'column' : 'row',
          justifyContent: 'space-between',
          alignItems: vertical ? 'flex-start' : 'center',
          gap: 12,
          opacity: enter,
        }}
      >
        <div>
          <div style={{ fontFamily: FONT_MONO, fontSize: vertical ? 22 : 18, fontWeight: 700, color: PALETTE.teal, letterSpacing: '0.1em' }}>
            FOCUS 02 // 无《数据显示优化》拓展包 · OBSIDIAN PRISM 独立适配
          </div>
          <div style={{ marginTop: 4, fontSize: vertical ? 46 : 38, fontWeight: 800, color: PALETTE.cream }}>
            Obsidian Prism (v1.0.9+) · 宿主色板与极性无损同步
          </div>
        </div>
        <div
          style={{
            padding: '10px 18px',
            borderRadius: 10,
            background: 'rgba(13, 24, 26, 0.94)',
            border: `1.5px solid ${PALETTE.teal}`,
            fontFamily: FONT_MONO,
            fontSize: vertical ? 20 : 18,
            fontWeight: 700,
            color: PALETTE.teal,
          }}
        >
          无拓展包依赖 · PALETTE: HOST
        </div>
      </div>

      {vertical ? (
        <div
          style={{
            position: 'absolute',
            left: 52,
            right: 52,
            top: 496,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
            opacity: enter,
          }}
        >
          <div
            style={{
              height: 492,
              borderRadius: 20,
              overflow: 'hidden',
              border: `2.5px solid ${PALETTE.teal}`,
              boxShadow: '0 26px 64px rgba(0,0,0,0.85)',
            }}
          >
            <SafeClip
              src="clips/v2_prism_cycle.mp4"
              clipFrames={240}
              shotDuration={duration}
              style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 92%' }}
            />
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 16,
            }}
          >
            {[
              { t: 'Prism Dock Shadow 换肤', d: 'prism-interop.ts 实时注入抽屉配色与三色顶线' },
              { t: '512K 上下文试剂瓶 & 桌宠', d: '随 6 套风格自动同步滤镜与冷暖光效' },
              { t: 'Light / Dark 自动翻转', d: '同步 data-ag-cs-theme 与 theme-dark/light 类名' },
              { t: '零拓展包独立运行', d: '不依赖 AGY Capsule 或 Antigrative Dashboard' },
            ].map((item) => (
              <div
                key={item.t}
                style={{
                  padding: '16px 18px',
                  borderRadius: 14,
                  background: 'rgba(18, 22, 28, 0.92)',
                  border: `1.5px solid ${alpha(PALETTE.teal, 0.4)}`,
                }}
              >
                <div style={{ fontSize: 24, fontWeight: 800, color: PALETTE.teal }}>{item.t}</div>
                <div style={{ marginTop: 6, fontSize: 21, lineHeight: 1.4, color: '#dde1ea' }}>{item.d}</div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            left: 64,
            right: 64,
            top: 142,
            display: 'grid',
            gridTemplateColumns: '1.85fr 1fr',
            gap: 28,
            opacity: enter,
          }}
        >
          <div
            style={{
              height: 780,
              borderRadius: 18,
              overflow: 'hidden',
              border: `2.5px solid ${PALETTE.teal}`,
              boxShadow: '0 28px 64px rgba(0,0,0,0.85)',
            }}
          >
            <SafeClip
              src="clips/v2_prism_cycle.mp4"
              clipFrames={240}
              shotDuration={duration}
              style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 92%' }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, justifyContent: 'center' }}>
            {[
              {
                k: '01 · 零遥测拓展包运行',
                d: '纯正验证无 AGY Capsule 与 Pulse 环境，Obsidian Prism 独立工作且无任何底层 DOM 注入冲突。',
              },
              {
                k: '02 · Prism Dock 动态换肤',
                d: '通过 syncPrismDockShadowStyle 向右侧 Prism Dock 注入当前孤星阶段令牌与分段选择器配色。',
              },
              {
                k: '03 · 光学元件与极性同步',
                d: '512K 上下文试剂瓶、Orchestrator 力度轨、双像素伴侣及棱镜边光随 6 套极性实时切换。',
              },
              {
                k: '04 · 保持上游源码零修改',
                d: '严格遵守 GPL-3.0 Attribution 规范，全部兼容桥接由 Ad Astra 外层运行时非侵入实现。',
              },
            ].map((item) => (
              <div
                key={item.k}
                style={{
                  padding: '16px 20px',
                  borderRadius: 12,
                  background: 'rgba(18, 22, 28, 0.92)',
                  border: `1.5px solid ${alpha(PALETTE.teal, 0.42)}`,
                }}
              >
                <div style={{ fontFamily: FONT_MONO, fontSize: 19, fontWeight: 700, color: PALETTE.teal }}>{item.k}</div>
                <div style={{ marginTop: 6, fontSize: 20, lineHeight: 1.48, color: '#e2e6ee' }}>{item.d}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <CreditRibbon mode="prism" vertical={vertical} bottomOffset={vertical ? 276 : 22} />
      <Grain opacity={0.035} />
    </AbsoluteFill>
  );
};

// ============================================================
// SHOT 6 (Landscape): Split Architecture Comparison
// ============================================================
export const ShotV2Compare: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const enter = springAt(frame, 2, { damping: 18, stiffness: 160 });

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <StageBackdrop tone="dark" accent={PALETTE.ochre} vignette={0.5} />

      <div
        style={{
          position: 'absolute',
          left: 56,
          right: 56,
          top: 30,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          opacity: enter,
        }}
      >
        <div style={{ fontSize: 40, fontWeight: 800, color: PALETTE.cream }}>
          双方案并线验证 // 同源六套孤星配色零冲突适配
        </div>
        <div style={{ fontFamily: FONT_MONO, fontSize: 18, fontWeight: 700, color: PALETTE.ochre }}>
          TELEMETRY DATAPACK VS OBSIDIAN PRISM STANDALONE
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 56,
          right: 56,
          top: 110,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 28,
          opacity: enter,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              height: 520,
              borderRadius: 16,
              overflow: 'hidden',
              border: `2.5px solid ${PALETTE.ochre}`,
            }}
          >
            <SafeClip
              src="clips/v2_dp_cycle.mp4"
              clipFrames={240}
              shotDuration={duration}
              style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 92%' }}
            />
          </div>
          <div
            style={{
              padding: '14px 18px',
              borderRadius: 12,
              background: 'rgba(18, 21, 27, 0.92)',
              border: `1px solid ${alpha(PALETTE.ochre, 0.5)}`,
              fontSize: 22,
              fontWeight: 700,
              color: PALETTE.cream,
            }}
          >
            <span style={{ color: PALETTE.ochre }}>方案 A：</span> 启用《数据显示优化》拓展包 · 下边栏多指标停靠
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              height: 520,
              borderRadius: 16,
              overflow: 'hidden',
              border: `2.5px solid ${PALETTE.teal}`,
            }}
          >
            <SafeClip
              src="clips/v2_prism_cycle.mp4"
              clipFrames={240}
              shotDuration={duration}
              style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 92%' }}
            />
          </div>
          <div
            style={{
              padding: '14px 18px',
              borderRadius: 12,
              background: 'rgba(18, 21, 27, 0.92)',
              border: `1px solid ${alpha(PALETTE.teal, 0.5)}`,
              fontSize: 22,
              fontWeight: 700,
              color: PALETTE.cream,
            }}
          >
            <span style={{ color: PALETTE.teal }}>方案 B：</span> 无拓展包 · Obsidian Prism 全套光学 UI 独立自适应
          </div>
        </div>
      </div>

      {/* Bottom Summary Readout */}
      <div
        style={{
          position: 'absolute',
          left: 56,
          right: 56,
          top: 742,
          padding: '20px 26px',
          borderRadius: 14,
          background: 'rgba(20, 23, 30, 0.94)',
          border: `1px solid ${alpha(PALETTE.cream, 0.16)}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 22,
          color: '#e0e4ed',
        }}
      >
        <span>支持即装即用、无侵入非破坏式接管；支持 Track B Ad Astra Studio 可视化一键配置与热更新。</span>
        <span style={{ fontFamily: FONT_MONO, fontWeight: 700, color: PALETTE.ochre }}>ZERO LOCAL PROXY · WIN / MAC</span>
      </div>

      <CreditRibbon mode="all" bottomOffset={22} />
      <Grain opacity={0.035} />
    </AbsoluteFill>
  );
};

// ============================================================
// DOUYIN PORTRAIT SHOTS (y=248..1656 safe zone, <=2 styles/frame)
// ============================================================
export const ShotV2DataPackZoomPortrait: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const enter = springAt(frame, 2, { damping: 18, stiffness: 165 });

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <StageBackdrop tone="dark" accent={PALETTE.ochre} vignette={0.5} />

      <div style={{ position: 'absolute', left: 48, right: 48, top: 248, opacity: enter }}>
        <div style={{ fontFamily: FONT_MONO, fontSize: 22, fontWeight: 700, color: PALETTE.ochre, letterSpacing: '0.08em' }}>
          FOCUS 01 // 《数据显示优化》拓展包下边栏特写
        </div>
        <div style={{ marginTop: 8, fontSize: 48, fontWeight: 800, color: PALETTE.cream, lineHeight: 1.15 }}>
          AGY Capsule + Antigrative Dashboard
          <br />
          <span style={{ color: PALETTE.ochre }}>底栏数据融合与六风格同步</span>
        </div>
      </div>

      {/* Upper Full Workbench */}
      <div
        style={{
          position: 'absolute',
          left: 48,
          right: 48,
          top: 446,
          height: 520,
          borderRadius: 18,
          overflow: 'hidden',
          border: `2.5px solid ${alpha(PALETTE.cream, 0.25)}`,
          boxShadow: '0 24px 56px rgba(0,0,0,0.8)',
          opacity: enter,
        }}
      >
        <SafeClip
          src="clips/v2_dp_cycle.mp4"
          clipFrames={240}
          shotDuration={duration}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </div>

      {/* Lower Magnified Bottom-Bar Lens */}
      <div style={{ position: 'absolute', left: 48, right: 48, top: 996, opacity: enter }}>
        <BottomDockZoomLens
          src="clips/v2_dp_cycle.mp4"
          clipFrames={240}
          shotDuration={duration}
          width={984}
          height={318}
          centerX={934}
          centerY={888}
          zoomScale={1.04}
          label="下边栏局部放大 // 5H配额 · 周配额 · 速率 tok/s · 缓存命中 · Ctx%"
        />
      </div>

      <CreditRibbon mode="datapack" vertical bottomOffset={276} />
      <Grain opacity={0.035} />
    </AbsoluteFill>
  );
};

export const ShotV2PairPortrait: React.FC<{
  mode: 'datapack' | 'prism';
  pairIndex: 0 | 1 | 2;
  duration: number;
}> = ({ mode, pairIndex, duration }) => {
  const frame = useCurrentFrame();
  const isPrism = mode === 'prism';
  const iA = pairIndex * 2;
  const iB = pairIndex * 2 + 1;
  const pA = PHASES[iA];
  const pB = PHASES[iB];
  const prefix = isPrism ? 'v2_prism_' : 'v2_dp_';
  const enter = springAt(frame, 2, { damping: 18, stiffness: 170 });

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <StageBackdrop tone="dark" accent={pB.stageAccent} vignette={0.5} />

      {/* Top Pair Header inside safe zone */}
      <div style={{ position: 'absolute', left: 48, right: 48, top: 248, opacity: enter }}>
        <div
          style={{
            fontFamily: FONT_MONO,
            fontSize: 22,
            fontWeight: 700,
            color: isPrism ? PALETTE.teal : PALETTE.ochre,
            letterSpacing: '0.08em',
          }}
        >
          {isPrism
            ? `FOCUS 02 · 无拓展包 OBSIDIAN PRISM // 风格 ${iA + 1}/${iB + 1}`
            : `FOCUS 01 · 数据显示优化拓展包 // 风格 ${iA + 1}/${iB + 1}`}
        </div>
        <div style={{ marginTop: 6, fontSize: 44, fontWeight: 800, color: PALETTE.cream }}>
          {pA.enName} × {pB.enName}
        </div>
      </div>

      {/* Stacked Strictly Two Styles (A Top, B Bottom) */}
      <div
        style={{
          position: 'absolute',
          left: 48,
          right: 48,
          top: 374,
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
          opacity: enter,
        }}
      >
        {[
          { phase: pA, num: iA + 1 },
          { phase: pB, num: iB + 1 },
        ].map(({ phase, num }) => (
          <div
            key={phase.id}
            style={{
              height: 468,
              borderRadius: 18,
              overflow: 'hidden',
              position: 'relative',
              border: `2.5px solid ${phase.stageAccent}`,
              boxShadow: '0 22px 54px rgba(0,0,0,0.82)',
            }}
          >
            <SafeClip
              src={`clips/${prefix}${num}.mp4`}
              clipFrames={105}
              shotDuration={duration}
              style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 92%' }}
            />
            <div
              style={{
                position: 'absolute',
                left: 16,
                top: 14,
                padding: '6px 14px',
                borderRadius: 8,
                background: 'rgba(13,15,20,0.92)',
                border: `1.5px solid ${phase.stageAccent}`,
                fontFamily: FONT_MONO,
                fontSize: 22,
                fontWeight: 700,
                color: phase.stageAccent,
              }}
            >
              {phase.code} · {phase.zhName} ({phase.polarity})
            </div>
          </div>
        ))}
      </div>

      <CreditRibbon mode={mode} vertical bottomOffset={276} />
      <Grain opacity={0.035} />
    </AbsoluteFill>
  );
};

// ============================================================
// OUTRO LAUNCH FINALE WITH COMPLETE REPO & AUTHOR CREDITS
// ============================================================
export const ShotV2Outro: React.FC<{ duration: number; vertical?: boolean }> = ({
  duration,
  vertical = false,
}) => {
  const frame = useCurrentFrame();
  const enter = springAt(frame, 2, { damping: 18, stiffness: 155 });
  const cardsIn = springAt(frame, 10, { damping: 18, stiffness: 160 });
  const push = interpolate(frame, [0, duration], [1.0, 1.03], { ...CLAMP, easing: Easing.out(Easing.quad) });

  return (
    <AbsoluteFill style={{ background: PALETTE.paper, fontFamily: FONT_UI, overflow: 'hidden', color: PALETTE.ink }}>
      {/* Soft watermark backdrop */}
      <Img
        src={staticFile('textures/v2_dp_1.jpg')}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: 0.08,
          transform: `scale(${push})`,
        }}
      />

      <div
        style={{
          position: 'absolute',
          left: vertical ? 52 : 84,
          right: vertical ? 52 : 84,
          top: vertical ? 248 : 74,
          display: 'flex',
          flexDirection: 'column',
          alignItems: vertical ? 'flex-start' : 'center',
          textAlign: vertical ? 'left' : 'center',
          opacity: enter,
          transform: `translateY(${(1 - enter) * 24}px)`,
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 14 }}>
          <AstraMark size={vertical ? 44 : 52} color={PALETTE.crimsonDeep} ringColor={PALETTE.ink} />
          <span style={{ fontFamily: FONT_MONO, fontSize: vertical ? 24 : 22, fontWeight: 700, letterSpacing: '0.16em', color: PALETTE.crimsonDeep }}>
            AD ASTRA // LONE TRAIL v1.1.2.5
          </span>
        </div>

        <div
          style={{
            marginTop: 14,
            fontFamily: FONT_HEAD,
            fontSize: vertical ? 64 : 76,
            fontWeight: 800,
            letterSpacing: '-0.02em',
            lineHeight: 1.08,
            color: PALETTE.ink,
          }}
        >
          双生态开源兼容现已就绪
        </div>

        {/* Project Repository Pill */}
        <div
          style={{
            marginTop: 22,
            padding: vertical ? '16px 22px' : '16px 32px',
            borderRadius: 12,
            background: PALETTE.ink,
            color: PALETTE.paper,
            fontFamily: FONT_MONO,
            fontSize: vertical ? 24 : 26,
            fontWeight: 700,
            letterSpacing: '0.04em',
            boxShadow: '0 16px 40px rgba(24,26,31,0.2)',
          }}
        >
          PROJECT GIT: {ECOSYSTEM_CREDITS.project.repoUrl}
        </div>
      </div>

      {/* Ecosystem Credits Cards */}
      <div
        style={{
          position: 'absolute',
          left: vertical ? 52 : 84,
          right: vertical ? 52 : 84,
          top: vertical ? 680 : 390,
          display: 'grid',
          gridTemplateColumns: vertical ? '1fr' : 'repeat(3, 1fr)',
          gap: vertical ? 22 : 28,
          opacity: cardsIn,
          transform: `translateY(${(1 - cardsIn) * 26}px)`,
        }}
      >
        {[
          {
            role: '《数据显示优化》拓展包组件 01',
            name: ECOSYSTEM_CREDITS.capsule.name,
            author: ECOSYSTEM_CREDITS.capsule.author,
            url: ECOSYSTEM_CREDITS.capsule.repoUrl,
            thumb: 'textures/v2_dp_2.jpg',
            accent: PALETTE.crimsonDeep,
          },
          {
            role: '《数据显示优化》拓展包组件 02',
            name: ECOSYSTEM_CREDITS.pulse.name,
            author: ECOSYSTEM_CREDITS.pulse.author,
            url: ECOSYSTEM_CREDITS.pulse.repoUrl,
            thumb: 'textures/v2_dp_4.jpg',
            accent: '#b85c19',
          },
          {
            role: '光学 UI / Dock 生态独立兼容',
            name: ECOSYSTEM_CREDITS.prism.name,
            author: ECOSYSTEM_CREDITS.prism.author,
            url: ECOSYSTEM_CREDITS.prism.repoUrl,
            thumb: 'textures/v2_prism_2.jpg',
            accent: '#236a60',
          },
        ].map((c) => (
          <div
            key={c.name}
            style={{
              padding: vertical ? '20px 24px' : '22px 24px',
              borderRadius: 16,
              background: '#ffffff',
              border: `2px solid ${alpha(c.accent, 0.35)}`,
              boxShadow: '0 16px 38px rgba(24,26,31,0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            {!vertical && (
              <div style={{ height: 184, borderRadius: 10, overflow: 'hidden', border: `1px solid ${alpha(PALETTE.ink, 0.14)}` }}>
                <Img src={staticFile(c.thumb)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            )}
            <div style={{ fontFamily: FONT_MONO, fontSize: vertical ? 20 : 16, fontWeight: 700, color: c.accent }}>
              {c.role}
            </div>
            <div style={{ fontSize: vertical ? 31 : 23, fontWeight: 800, color: PALETTE.ink, whiteSpace: 'nowrap' }}>
              {c.name} · <span style={{ color: c.accent }}>{c.author}</span>
            </div>
            <div style={{ fontFamily: FONT_MONO, fontSize: vertical ? 19 : 14.5, color: PALETTE.inkSoft, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {c.url}
            </div>
          </div>
        ))}
      </div>

      {/* Offline Rendering Disclosure Bar */}
      <div
        style={{
          position: 'absolute',
          left: vertical ? 52 : 84,
          right: vertical ? 52 : 84,
          bottom: vertical ? 276 : 44,
          textAlign: 'center',
          padding: '12px 20px',
          borderRadius: 10,
          background: alpha(PALETTE.ink, 0.08),
          fontFamily: FONT_MONO,
          fontSize: vertical ? 20 : 19,
          fontWeight: 600,
          color: PALETTE.inkSoft,
        }}
      >
        画面由本地离线渲染舞台直接运行项目前端源码逐帧录制 · 演示工作区与对话内容均为虚构
      </div>

      <Grain opacity={0.025} />
    </AbsoluteFill>
  );
};
