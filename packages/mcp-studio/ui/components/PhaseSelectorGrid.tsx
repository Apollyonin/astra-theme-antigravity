import { memo, type CSSProperties } from 'react';
import {
  buildTriStripe,
  PRESETS,
  type PhaseId,
  type PhasePreset,
  type StudioLocale,
} from '@ad-astra/design-tokens';
import { PHASE_META_CARDS } from '../data/studioData';
import type { StudioStrings } from '../i18n/translations';

export interface PhaseSelectorGridProps {
  readonly presets: readonly PhasePreset[];
  readonly activePresetId: PhaseId;
  readonly activeCode: string;
  readonly highlighted: boolean;
  readonly saving: boolean;
  readonly locale: StudioLocale;
  readonly t: StudioStrings;
  readonly onSelectPhase: (preset: PhasePreset) => void;
}

export const PhaseSelectorGrid = memo(function PhaseSelectorGrid({
  presets,
  activePresetId,
  activeCode,
  highlighted,
  saving,
  locale,
  t,
  onSelectPhase,
}: Readonly<PhaseSelectorGridProps>) {
  return (
    <section className={`studio-block ${highlighted ? 'highlighted' : ''}`}>
      <div className="block-head">
        <div className="block-title-wrap">
          <span className="block-marker vermilion" />
          <h2 className="block-title">{t.phaseSectionTitle}</h2>
        </div>
        <span className="block-readout">{t.phaseActivePrefix}: {activeCode}</span>
      </div>

      <div className="phase-grid-12">
        {PHASE_META_CARDS.map((meta, idx) => {
          const preset =
            presets.find((p) => p.id === meta.id) ||
            PRESETS.find((p) => p.id === meta.id) ||
            presets[0];
          const isActive = preset.id === activePresetId;
          const tri = buildTriStripe(
            preset.palette.accent,
            preset.palette.ochre,
            preset.palette.teal,
            '90deg'
          );
          const phaseLabel = locale === 'zh' ? preset.name : preset.english;
          const polarityText = meta.polarityTag === 'LIGHT' ? t.polarityLight : t.polarityDark;

          return (
            <button
              key={preset.id}
              type="button"
              disabled={saving}
              data-active={isActive ? 'true' : 'false'}
              style={{ '--stagger-i': idx } as CSSProperties}
              className={`phase-tile ${meta.spanClass} ${isActive ? 'active' : ''}`}
              onClick={() => onSelectPhase(preset)}
            >
              <div className="phase-tile-head">
                <div>
                  <div className="phase-tier">{t.phaseTiers[meta.id]}</div>
                  <div className="phase-label">
                    {preset.code.split(' // ')[0]} · {phaseLabel}
                  </div>
                </div>
                <span className={`polarity-pill ${isActive ? 'active' : ''}`}>
                  {polarityText}
                </span>
              </div>

              <div
                className="phase-swatch-box"
                style={{
                  background: preset.palette.bg,
                  borderColor: preset.palette.line,
                  color: preset.palette.ink,
                }}
              >
                <div className="phase-swatch-tri" style={{ background: tri }} />
                <div className="phase-swatch-foot">
                  <div className="phase-swatch-bars">
                    <span
                      style={{
                        background: preset.palette.side,
                        borderColor: preset.palette.line,
                      }}
                    />
                    <span className="bar-solid" style={{ background: preset.palette.ink }} />
                  </div>
                  <span className="phase-swatch-tag" style={{ color: preset.palette.ink2 }}>
                    {t.phaseSwatchTags[meta.id]}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
});
