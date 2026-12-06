import { memo } from 'react';
import type { PhasePreset } from '@ad-astra/design-tokens';
import type { StudioStrings } from '../i18n/translations';

export interface EpigraphWorkshopProps {
  readonly activePreset: PhasePreset;
  readonly epigraphDraft: string;
  readonly highlighted: boolean;
  readonly saving: boolean;
  readonly t: StudioStrings;
  readonly onChangeDraft: (val: string) => void;
  readonly onSave: () => void;
  readonly onRestoreDefault: () => void;
}

export const EpigraphWorkshop = memo(function EpigraphWorkshop({
  activePreset,
  epigraphDraft,
  highlighted,
  saving,
  t,
  onChangeDraft,
  onSave,
  onRestoreDefault,
}: Readonly<EpigraphWorkshopProps>) {
  return (
    <section className={`deck-card ${highlighted ? 'highlighted' : ''}`}>
      <div className="block-head" style={{ marginBottom: 10 }}>
        <div className="block-title-wrap">
          <span className="block-marker teal" />
          <h2 className="block-title">{t.epigraphTitle}</h2>
        </div>
        <span className="block-readout">{t.epigraphTargetPrefix}: {activePreset.code}</span>
      </div>

      <label className="field-label" htmlFor="epigraph-input">
        {t.epigraphFieldLabel}
      </label>
      <textarea
        id="epigraph-input"
        className="epigraph-box"
        value={epigraphDraft}
        onChange={(e) => onChangeDraft(e.target.value)}
        placeholder={activePreset.epigraph}
      />

      <div className="epigraph-actions">
        <button type="button" className="btn-outline" disabled={saving} onClick={onRestoreDefault}>
          {t.epigraphRestore}
        </button>
        <button type="button" className="btn-charcoal" disabled={saving} onClick={onSave}>
          {t.epigraphSave}
        </button>
      </div>
    </section>
  );
});
