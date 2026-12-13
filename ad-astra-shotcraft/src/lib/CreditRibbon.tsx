import React from 'react';
import { FONT_MONO, FONT_UI, alpha } from './motion';
import { ECOSYSTEM_CREDITS } from '../timelineV2';
import { PALETTE } from '../tokens';

export const CreditRibbon: React.FC<{
  mode: 'datapack' | 'prism' | 'all';
  vertical?: boolean;
  bottomOffset?: number;
}> = ({ mode, vertical = false, bottomOffset }) => {
  const bottom = bottomOffset ?? (vertical ? 276 : 24);
  const side = vertical ? 44 : 56;
  const fsMain = vertical ? 21 : mode === 'all' ? 18 : 20;
  const fsRepo = vertical ? 18 : mode === 'all' ? 16 : 18;

  return (
    <div
      style={{
        position: 'absolute',
        left: side,
        right: side,
        bottom,
        display: 'flex',
        flexDirection: vertical ? 'column' : 'row',
        alignItems: vertical ? 'flex-start' : 'center',
        justifyContent: 'space-between',
        gap: vertical ? 8 : 18,
        padding: vertical ? '14px 20px' : '11px 22px',
        borderRadius: 12,
        background: 'rgba(13, 15, 20, 0.90)',
        border: `1.5px solid ${alpha(mode === 'prism' ? PALETTE.teal : PALETTE.ochre, 0.48)}`,
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.55)',
        fontFamily: FONT_UI,
        color: PALETTE.cream,
        zIndex: 50,
      }}
    >
      <div
        style={{
          fontFamily: FONT_MONO,
          fontSize: vertical ? 19 : 17,
          fontWeight: 700,
          letterSpacing: '0.08em',
          color: mode === 'prism' ? PALETTE.teal : PALETTE.ochre,
          whiteSpace: 'nowrap',
        }}
      >
        {mode === 'datapack'
          ? '致谢 // 数据显示优化拓展包'
          : mode === 'prism'
            ? '致谢 // OBSIDIAN PRISM 原作者'
            : '致谢 // 开源生态兼容适配'}
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: vertical ? 'column' : 'row',
          flexWrap: 'wrap',
          gap: vertical ? 6 : 24,
          alignItems: vertical ? 'flex-start' : 'center',
        }}
      >
        {(mode === 'datapack' || mode === 'all') && (
          <>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: fsMain, fontWeight: 700, color: PALETTE.cream }}>
                {ECOSYSTEM_CREDITS.capsule.name} · {ECOSYSTEM_CREDITS.capsule.author}
              </span>
              <span style={{ fontFamily: FONT_MONO, fontSize: fsRepo, color: '#c7ccd6' }}>
                {ECOSYSTEM_CREDITS.capsule.repoShort}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: fsMain, fontWeight: 700, color: PALETTE.cream }}>
                {ECOSYSTEM_CREDITS.pulse.name} · {ECOSYSTEM_CREDITS.pulse.author}
              </span>
              <span style={{ fontFamily: FONT_MONO, fontSize: fsRepo, color: '#c7ccd6' }}>
                {ECOSYSTEM_CREDITS.pulse.repoShort}
              </span>
            </div>
          </>
        )}

        {(mode === 'prism' || mode === 'all') && (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: fsMain, fontWeight: 700, color: PALETTE.cream }}>
              {ECOSYSTEM_CREDITS.prism.name} · {ECOSYSTEM_CREDITS.prism.author}
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: fsRepo, color: PALETTE.teal }}>
              {ECOSYSTEM_CREDITS.prism.repoShort}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
