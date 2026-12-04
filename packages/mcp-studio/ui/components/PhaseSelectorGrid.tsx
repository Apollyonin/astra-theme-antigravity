import { buildTriStripe, type PhaseId, type PhasePreset } from '@ad-astra/design-tokens';
import { PHASE_META_CARDS } from '../data/studioData';

export interface PhaseSelectorGridProps {
  readonly presets: readonly PhasePreset[];
  readonly activePresetId: PhaseId;
  readonly activeCode: string;
  readonly highlighted: boolean;
  readonly saving: boolean;
  readonly onSelectPhase: (preset: PhasePreset) => void;
}

export function PhaseSelectorGrid({
  presets,
  activePresetId,
  activeCode,
  highlighted,
  saving,
  onSelectPhase,
}: Readonly<PhaseSelectorGridProps>) {
  return (
    <section className={`studio-block ${highlighted ? 'highlighted' : ''}`}>
      <div className="block-head">
        <div className="block-title-wrap">
          <span className="block-marker vermilion" />
          <h2 className="block-title">Orbital Phase Visual Selector</h2>
        </div>
        <span className="block-readout">ACTIVE: {activeCode}</span>
      </div>

      <div className="phase-grid-12">
        {PHASE_META_CARDS.map((meta) => {
          const preset = presets.find((p) => p.id === meta.id) || presets[0];
          const isActive = preset.id === activePresetId;
          const tri = buildTriStripe(
            preset.palette.accent,
            preset.palette.ochre,
            preset.palette.teal,
            '90deg'
          );

          return (
            <button
              key={preset.id}
              type="button"
              disabled={saving}
              data-active={isActive ? 'true' : 'false'}
              className={`phase-tile ${meta.spanClass} ${isActive ? 'active' : ''}`}
              onClick={() => onSelectPhase(preset)}
            >
              <div className="phase-tile-head">
                <div>
                  <div className="phase-tier">{meta.tierLabel}</div>
                  <div className="phase-label">
                    {preset.code.split(' // ')[0]} · {preset.name}
                  </div>
                </div>
                <span className={`polarity-pill ${isActive ? 'active' : ''}`}>
                  {meta.polarityTag}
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
                    {meta.swatchTag}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
