import type { PhasePreset } from '@ad-astra/design-tokens';

export interface EpigraphWorkshopProps {
  readonly activePreset: PhasePreset;
  readonly epigraphDraft: string;
  readonly highlighted: boolean;
  readonly saving: boolean;
  readonly onChangeDraft: (val: string) => void;
  readonly onSave: () => void;
  readonly onRestoreDefault: () => void;
}

export function EpigraphWorkshop({
  activePreset,
  epigraphDraft,
  highlighted,
  saving,
  onChangeDraft,
  onSave,
  onRestoreDefault,
}: Readonly<EpigraphWorkshopProps>) {
  return (
    <section className={`deck-card ${highlighted ? 'highlighted' : ''}`}>
      <div className="block-head" style={{ marginBottom: 10 }}>
        <div className="block-title-wrap">
          <span className="block-marker teal" />
          <h2 className="block-title">Custom Epigraph Workshop</h2>
        </div>
        <span className="block-readout">TARGET: {activePreset.code}</span>
      </div>

      <label className="field-label" htmlFor="epigraph-input">
        STARTUP EPIGRAPH SENTENCE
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
          RESTORE PHASE DEFAULT
        </button>
        <button type="button" className="btn-charcoal" disabled={saving} onClick={onSave}>
          SAVE TO ACTIVE PHASE
        </button>
      </div>
    </section>
  );
}
