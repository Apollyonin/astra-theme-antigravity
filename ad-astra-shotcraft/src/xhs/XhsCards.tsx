import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { PALETTE, PHASES, REPO_URL } from '../tokens';
import { AstraMark, FONT_HEAD, FONT_MONO, FONT_UI, FontLoader, Grain, StageBackdrop, alpha } from '../lib/motion';

const W = 1242;
const MARGIN = 66;
const INNER_W = W - MARGIN * 2; // 1110

const FolioHeader: React.FC<{
  kicker: string;
  title: string;
  folio: string;
  tone?: 'dark' | 'light';
  accent?: string;
}> = ({ kicker, title, folio, tone = 'dark', accent = PALETTE.ochre }) => {
  const fg = tone === 'dark' ? PALETTE.cream : PALETTE.ink;
  const sub = tone === 'dark' ? accent : PALETTE.crimsonDeep;
  const pillBg = tone === 'dark' ? alpha('#1f232c', 0.92) : alpha('#eae7dc', 0.96);
  const pillBorder = tone === 'dark' ? alpha(accent, 0.45) : alpha(PALETTE.ink, 0.25);

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <AstraMark size={44} color={sub} ringColor={tone === 'dark' ? PALETTE.crimson : PALETTE.ochre} />
        <div>
          <div style={{ fontFamily: FONT_MONO, fontSize: 28, fontWeight: 700, letterSpacing: '0.12em', color: sub }}>
            {kicker}
          </div>
          <div style={{ fontSize: 52, fontWeight: 800, color: fg, lineHeight: 1.12, marginTop: 4 }}>
            {title}
          </div>
        </div>
      </div>

      <div
        style={{
          padding: '10px 18px',
          borderRadius: 10,
          background: pillBg,
          border: `1.5px solid ${pillBorder}`,
          fontFamily: FONT_MONO,
          fontSize: 28,
          fontWeight: 700,
          color: fg,
          flexShrink: 0,
        }}
      >
        {folio}
      </div>
    </div>
  );
};

export const Xhs01Cover: React.FC = () => (
  <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
    <FontLoader />
    <StageBackdrop tone="dark" accent={PALETTE.crimson} vignette={0.58} />

    {/* Top Badge & Folio */}
    <div style={{ position: 'absolute', left: MARGIN, right: MARGIN, top: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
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
          fontSize: 28,
          fontWeight: 700,
          letterSpacing: '0.1em',
        }}
      >
        <AstraMark size={30} color="#f4f2ea" ringColor={PALETTE.ochre} />
        OPEN SOURCE · AD ASTRA v1.0
      </div>

      <div
        style={{
          padding: '10px 18px',
          borderRadius: 10,
          background: alpha('#1f232c', 0.92),
          border: `1.5px solid ${alpha(PALETTE.ochre, 0.4)}`,
          fontFamily: FONT_MONO,
          fontSize: 28,
          fontWeight: 700,
          color: PALETTE.cream,
        }}
      >
        01 / 06
      </div>
    </div>

    {/* Main Editorial Headline */}
    <div style={{ position: 'absolute', left: MARGIN, right: MARGIN, top: 152 }}>
      <div style={{ fontSize: 92, fontWeight: 800, color: PALETTE.cream, lineHeight: 1.08, letterSpacing: '-0.02em' }}>
        <div style={{ whiteSpace: 'nowrap' }}>把《明日方舟：孤星》</div>
        <div style={{ color: PALETTE.ochre, marginTop: 8 }}>装进 AI IDE</div>
      </div>

      <div style={{ marginTop: 22, fontSize: 36, fontWeight: 700, color: '#dad6ca', lineHeight: 1.32 }}>
        6套双极配色 · 6.0秒开机动画 · CRT冲击波 · 独立中控台
      </div>
    </div>

    {/* Primary Studio Preview */}
    <div
      style={{
        position: 'absolute',
        left: MARGIN,
        top: 462,
        width: INNER_W,
        height: 624,
        borderRadius: 20,
        overflow: 'hidden',
        border: `2.5px solid ${PALETTE.ochre}`,
        boxShadow: `0 28px 64px rgba(0,0,0,0.85), 0 0 42px ${alpha(PALETTE.ochre, 0.18)}`,
      }}
    >
      <Img src={staticFile('textures/02-flight-control-studio.png')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      <div
        style={{
          position: 'absolute',
          right: 20,
          top: 18,
          padding: '8px 18px',
          borderRadius: 8,
          background: 'rgba(17,19,23,0.92)',
          border: `1.5px solid ${PALETTE.ochre}`,
          fontFamily: FONT_MONO,
          fontSize: 26,
          fontWeight: 700,
          color: PALETTE.ochre,
        }}
      >
        TRACK B · AD ASTRA STUDIO
      </div>
    </div>

    {/* 6-Phase Quick Thumbnail Strip (3x2) */}
    <div
      style={{
        position: 'absolute',
        left: MARGIN,
        top: 1114,
        width: INNER_W,
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 18,
      }}
    >
      {PHASES.map((p) => (
        <div
          key={p.id}
          style={{
            height: 168,
            borderRadius: 14,
            overflow: 'hidden',
            position: 'relative',
            border: `2px solid ${p.stageAccent}`,
            boxShadow: '0 14px 32px rgba(0,0,0,0.6)',
          }}
        >
          <Img src={staticFile(p.texBoot)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, transparent 42%, rgba(12,14,18,0.9) 100%)' }} />
          <div style={{ position: 'absolute', left: 14, bottom: 10, fontFamily: FONT_MONO, fontSize: 24, fontWeight: 700, color: p.stageAccent }}>
            {p.code} · {p.enName}
          </div>
        </div>
      ))}
    </div>

    {/* Bottom Zero-Proxy Anchor Pill */}
    <div
      style={{
        position: 'absolute',
        left: MARGIN,
        right: MARGIN,
        top: 1502,
        height: 94,
        borderRadius: 47,
        background: PALETTE.paper,
        color: PALETTE.ink,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        fontSize: 36,
        fontWeight: 800,
        boxShadow: '0 20px 44px rgba(0,0,0,0.65)',
      }}
    >
      <AstraMark size={38} color={PALETTE.crimson} ringColor={PALETTE.ink} />
      100% 原生通信零代理 · 一键无损还原 · 开源免费
    </div>
    <Grain opacity={0.04} />
  </AbsoluteFill>
);

const XhsPairCard: React.FC<{ pairIndex: 0 | 1 | 2 }> = ({ pairIndex }) => {
  const pA = PHASES[pairIndex * 2];
  const pB = PHASES[pairIndex * 2 + 1];
  const meta = [
    { folio: '02 / 06', group: 'PHASE 01 / 02 · 6.0S BOOT', title: '白昼特里蒙 × 星荚破穹' },
    { folio: '03 / 06', group: 'PHASE 03 / 04 · 6.0S BOOT', title: '先驱卷宗 × 能量静止井' },
    { folio: '04 / 06', group: 'PHASE 05 / 06 · 6.0S BOOT', title: '单色保存者 × 弗里斯顿' },
  ][pairIndex];

  const renderPhaseBlock = (phase: (typeof PHASES)[number], topY: number) => (
    <div style={{ position: 'absolute', left: MARGIN, top: topY, width: INNER_W }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span
            style={{
              padding: '6px 14px',
              borderRadius: 8,
              background: phase.stageAccent,
              color: '#111317',
              fontFamily: FONT_MONO,
              fontSize: 30,
              fontWeight: 700,
            }}
          >
            {phase.code}
          </span>
          <span style={{ fontSize: 38, fontWeight: 800, color: PALETTE.cream }}>{phase.zhName}</span>
        </div>

        <span
          style={{
            padding: '6px 14px',
            borderRadius: 8,
            background: alpha('#1d212a', 0.94),
            border: `1.5px solid ${alpha(phase.stageAccent, 0.55)}`,
            fontFamily: FONT_MONO,
            fontSize: 28,
            fontWeight: 700,
            color: phase.stageAccent,
          }}
        >
          {phase.polarity} // {phase.enName}
        </span>
      </div>

      <div
        style={{
          width: INNER_W,
          height: 500,
          borderRadius: 18,
          overflow: 'hidden',
          border: `2px solid ${alpha(phase.stageAccent, 0.65)}`,
          background: '#0b0c10',
          boxShadow: `0 22px 48px -16px rgba(0,0,0,0.85), 0 0 32px ${alpha(phase.stageAccent, 0.14)}`,
        }}
      >
        <Img src={staticFile(phase.texBoot)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      </div>

      <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20 }}>
        <div style={{ fontSize: 28, fontWeight: 600, color: '#d4d7df', lineHeight: 1.32, maxWidth: 760 }}>
          {phase.epigraph}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {[phase.bg, phase.accent, phase.ochre, phase.teal].map((hex, k) => (
            <span
              key={k}
              style={{
                width: 24,
                height: 24,
                borderRadius: 6,
                background: hex,
                border: '1px solid rgba(255,255,255,0.28)',
              }}
            />
          ))}
          <span
            style={{
              marginLeft: 6,
              padding: '4px 10px',
              borderRadius: 6,
              background: 'rgba(17,19,23,0.9)',
              border: `1px solid ${alpha(phase.stageAccent, 0.35)}`,
              fontFamily: FONT_MONO,
              fontSize: 24,
              fontWeight: 700,
              color: phase.stageAccent,
            }}
          >
            {phase.accent.toUpperCase()}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <FontLoader />
      <StageBackdrop tone="dark" accent={pB.stageAccent} vignette={0.6} />

      <div style={{ position: 'absolute', left: MARGIN, right: MARGIN, top: 58 }}>
        <FolioHeader kicker={meta.group} title={meta.title} folio={meta.folio} accent={pB.stageAccent} />
      </div>

      {renderPhaseBlock(pA, 206)}
      {renderPhaseBlock(pB, 922)}
      <Grain opacity={0.04} />
    </AbsoluteFill>
  );
};

export const Xhs02Pair12: React.FC = () => <XhsPairCard pairIndex={0} />;
export const Xhs03Pair34: React.FC = () => <XhsPairCard pairIndex={1} />;
export const Xhs04Pair56: React.FC = () => <XhsPairCard pairIndex={2} />;

export const Xhs05CrtFx: React.FC = () => {
  const highlights = [
    { code: '01', title: '6.0s 遥测开机序列', desc: '双极轨道罗盘校准与专属角色铭文载入', accent: PALETTE.crimson },
    { code: '02', title: 'CRT 相位冲击波', desc: '切换瞬间触发脉冲波纹与扫描线余辉', accent: PALETTE.ochre },
    { code: '03', title: 'Canvas + CSS 合成', desc: '全矢量坐标网栅与光效层叠轻量化运行', accent: PALETTE.teal },
  ];

  return (
    <AbsoluteFill style={{ background: PALETTE.dark, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <FontLoader />
      <StageBackdrop tone="dark" accent={PALETTE.ochre} vignette={0.6} />

      <div style={{ position: 'absolute', left: MARGIN, right: MARGIN, top: 58 }}>
        <FolioHeader kicker="VISUAL DYNAMICS · CRT & TELEMETRY" title="相位切换冲击波与遥测动效" folio="05 / 06" accent={PALETTE.ochre} />
      </div>

      {/* Primary CRT Shockwave Capture */}
      <div
        style={{
          position: 'absolute',
          left: MARGIN,
          top: 222,
          width: INNER_W,
          height: 590,
          borderRadius: 20,
          overflow: 'hidden',
          border: `2.5px solid ${PALETTE.ochre}`,
          boxShadow: `0 28px 64px rgba(0,0,0,0.85), 0 0 42px ${alpha(PALETTE.ochre, 0.16)}`,
        }}
      >
        <Img src={staticFile('textures/fx_2.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        <div
          style={{
            position: 'absolute',
            left: 20,
            bottom: 18,
            padding: '8px 18px',
            borderRadius: 8,
            background: 'rgba(17,19,23,0.92)',
            border: `1.5px solid ${PALETTE.ochre}`,
            fontFamily: FONT_MONO,
            fontSize: 26,
            fontWeight: 700,
            color: PALETTE.ochre,
          }}
        >
          CRT SCANLINE SHOCKWAVE · RL-02 STARFIELD
        </div>
      </div>

      {/* Secondary Dual Capture Row */}
      <div style={{ position: 'absolute', left: MARGIN, top: 842, width: INNER_W, display: 'flex', gap: 22 }}>
        <div style={{ flex: 1, height: 348, borderRadius: 16, overflow: 'hidden', position: 'relative', border: `2px solid ${PALETTE.oxide}` }}>
          <Img src={staticFile('textures/fx_4.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          <div
            style={{
              position: 'absolute',
              left: 16,
              bottom: 14,
              padding: '6px 14px',
              borderRadius: 8,
              background: 'rgba(17,19,23,0.9)',
              fontFamily: FONT_MONO,
              fontSize: 24,
              fontWeight: 700,
              color: PALETTE.oxide,
            }}
          >
            RL-04 · 能量脉冲扩散帧
          </div>
        </div>

        <div style={{ flex: 1, height: 348, borderRadius: 16, overflow: 'hidden', position: 'relative', border: `2px solid ${PALETTE.teal}` }}>
          <Img src={staticFile('textures/03-mission-control-starfield.png')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          <div
            style={{
              position: 'absolute',
              left: 16,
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
            LONE TRAIL · 遥测背景网栅
          </div>
        </div>
      </div>

      {/* Bottom 3 Architecture Pillars */}
      <div style={{ position: 'absolute', left: MARGIN, top: 1226, width: INNER_W, display: 'flex', gap: 22 }}>
        {highlights.map((h) => (
          <div
            key={h.code}
            style={{
              flex: 1,
              height: 356,
              borderRadius: 18,
              padding: '28px 26px',
              boxSizing: 'border-box',
              background: '#171a20',
              border: `1.5px solid ${alpha(h.accent, 0.45)}`,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ fontFamily: FONT_MONO, fontSize: 30, fontWeight: 700, color: h.accent }}>{h.code}</div>
            <div>
              <div style={{ fontSize: 34, fontWeight: 800, color: PALETTE.cream, lineHeight: 1.2 }}>{h.title}</div>
              <div style={{ fontSize: 28, fontWeight: 500, color: '#a8aeb8', marginTop: 12, lineHeight: 1.38 }}>{h.desc}</div>
            </div>
            <div style={{ height: 4, width: '100%', borderRadius: 2, background: h.accent }} />
          </div>
        ))}
      </div>
      <Grain opacity={0.04} />
    </AbsoluteFill>
  );
};

export const Xhs06StudioRepo: React.FC = () => {
  const specs = [
    { code: '01', title: '100% 原生 Zero Proxy', desc: '直连 Antigravity 原生体系，零代理零劫持', accent: PALETTE.crimson },
    { code: '02', title: '昼夜节律自动换肤', desc: '按本地时刻智能切换白昼与星穹相位', accent: '#c97a16' },
    { code: '03', title: 'Canvas + CSS 合成', desc: '矢量轨线与荧光粒子高效运行，清晰度无损', accent: '#2a7b70' },
    { code: '04', title: '一键无损快照还原', desc: '修改前完整保留原生备份，随时秒速恢复', accent: PALETTE.ink },
  ];

  return (
    <AbsoluteFill style={{ background: PALETTE.paper, fontFamily: FONT_UI, overflow: 'hidden' }}>
      <FontLoader />
      <StageBackdrop tone="light" accent={PALETTE.crimson} vignette={0.18} />

      <div style={{ position: 'absolute', left: MARGIN, right: MARGIN, top: 58 }}>
        <FolioHeader kicker="TRACK B // AD ASTRA STUDIO" title="独立中控台与开源仓库地址" folio="06 / 06" tone="light" />
      </div>

      {/* Live Studio Deck Capture */}
      <div
        style={{
          position: 'absolute',
          left: MARGIN,
          top: 218,
          width: INNER_W,
          height: 540,
          borderRadius: 20,
          overflow: 'hidden',
          border: `2.5px solid ${PALETTE.ink}`,
          boxShadow: '0 24px 54px -18px rgba(24,26,31,0.22)',
        }}
      >
        <Img src={staticFile('textures/studio_live.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>

      {/* 2x2 Engineering Architecture Cards */}
      <div
        style={{
          position: 'absolute',
          left: MARGIN,
          top: 792,
          width: INNER_W,
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: 22,
        }}
      >
        {specs.map((sp) => (
          <div
            key={sp.code}
            style={{
              height: 232,
              borderRadius: 18,
              padding: '24px 28px',
              boxSizing: 'border-box',
              background: '#ffffff',
              border: `1.5px solid ${alpha(PALETTE.ink, 0.14)}`,
              boxShadow: '0 10px 26px -14px rgba(24,26,31,0.12)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 34, fontWeight: 800, color: PALETTE.ink }}>{sp.title}</span>
              <span style={{ fontFamily: FONT_MONO, fontSize: 28, fontWeight: 700, color: sp.accent }}>{sp.code}</span>
            </div>
            <div style={{ fontSize: 28, fontWeight: 500, color: PALETTE.inkSoft, lineHeight: 1.35 }}>{sp.desc}</div>
            <div style={{ height: 4, width: '100%', borderRadius: 2, background: sp.accent }} />
          </div>
        ))}
      </div>

      {/* Prominent Dark Ink GitHub Open-Source Anchor Card */}
      <div
        style={{
          position: 'absolute',
          left: MARGIN,
          top: 1312,
          width: INNER_W,
          height: 274,
          borderRadius: 22,
          padding: '32px 40px',
          boxSizing: 'border-box',
          background: PALETTE.ink,
          color: PALETTE.paper,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          boxShadow: '0 24px 54px -16px rgba(24,26,31,0.35)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <AstraMark size={40} color={PALETTE.crimson} ringColor={PALETTE.ochre} />
            <span style={{ fontFamily: FONT_HEAD, fontSize: 34, fontWeight: 800, letterSpacing: '0.04em' }}>
              AD ASTRA // LONE TRAIL v1.0
            </span>
          </div>
          <span
            style={{
              padding: '6px 16px',
              borderRadius: 8,
              background: PALETTE.crimson,
              fontFamily: FONT_MONO,
              fontSize: 24,
              fontWeight: 700,
              color: '#f4f2ea',
            }}
          >
            GITHUB OPEN SOURCE
          </span>
        </div>

        <div
          style={{
            padding: '16px 22px',
            borderRadius: 12,
            background: '#242730',
            border: `1.5px solid ${alpha(PALETTE.ochre, 0.45)}`,
            fontFamily: FONT_MONO,
            fontSize: 26,
            fontWeight: 700,
            color: PALETTE.ochre,
            textAlign: 'center',
            whiteSpace: 'nowrap',
            letterSpacing: '0.01em',
          }}
        >
          {REPO_URL}
        </div>

        <div style={{ fontSize: 28, fontWeight: 600, color: '#d1cdc0', textAlign: 'center' }}>
          项目已在 GitHub 完整开源免费发布 · 欢迎获取源码与发行版，支持 Star 收藏
        </div>
      </div>

      <Grain opacity={0.035} />
    </AbsoluteFill>
  );
};
