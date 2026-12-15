import { memo } from 'react';
import type {
  AstraConfig,
  DensityId,
  PhaseId,
  PhasePreset,
  StudioLocale,
} from '@ad-astra/design-tokens';
import { DENSITY_OPTIONS } from '../data/studioData';
import type { StudioStrings } from '../i18n/translations';

export interface ScheduleAndDensityDeckProps {
  readonly config: AstraConfig;
  readonly presets: readonly PhasePreset[];
  readonly scheduleHighlighted: boolean;
  readonly saving: boolean;
  readonly locale: StudioLocale;
  readonly t: StudioStrings;
  readonly onUpdateSchedule: (next: AstraConfig['schedule'], label: string) => void;
  readonly onUpdateDensity: (density: DensityId) => void;
  readonly onToggleConstellation: () => void;
  readonly onTriggerShockwave: () => void;
}

export const ScheduleAndDensityDeck = memo(function ScheduleAndDensityDeck({
  config,
  presets,
  scheduleHighlighted,
  saving,
  locale,
  t,
  onUpdateSchedule,
  onUpdateDensity,
  onToggleConstellation,
  onTriggerShockwave,
}: Readonly<ScheduleAndDensityDeckProps>) {
  return (
    <div className="two-col-deck">
      <section className={`deck-card ${scheduleHighlighted ? 'highlighted' : ''}`}>
        <div className="deck-head">
          <div>
            <div className="deck-kicker">{t.scheduleKicker}</div>
            <h3 className="deck-title">{t.scheduleTitle}</h3>
          </div>
          <span className="deck-badge">
            [{config.schedule.enabled ? t.scheduleAuto : t.scheduleManual}]
          </span>
        </div>

        <div className="toggle-well">
          <div>
            <div className="well-title">{t.scheduleSwitchTitle}</div>
            <div className="well-sub">{t.scheduleSwitchSub}</div>
          </div>
          <button
            type="button"
            aria-label={t.scheduleSwitchTitle}
            aria-pressed={config.schedule.enabled}
            className={`pill-toggle ${config.schedule.enabled ? 'on' : ''}`}
            disabled={saving}
            onClick={() =>
              onUpdateSchedule(
                { ...config.schedule, enabled: !config.schedule.enabled },
                t.noticeScheduleToggleLabel
              )
            }
          >
            <span className="pill-knob" />
          </button>
        </div>

        <div className="schedule-inputs">
          <div className="field-col">
            <label className="field-label">{t.dayPhaseLabel}</label>
            <select
              className="astra-field"
              value={config.schedule.dayPreset}
              disabled={saving}
              onChange={(e) =>
                onUpdateSchedule(
                  { ...config.schedule, dayPreset: e.target.value as PhaseId },
                  t.noticeDayPresetLabel
                )
              }
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code.split(' // ')[0]} · {locale === 'zh' ? p.short : p.english}
                </option>
              ))}
            </select>
            <input
              type="number"
              className="astra-field mono"
              min={0}
              max={23}
              value={config.schedule.dayStartHour}
              disabled={saving}
              onChange={(e) => {
                const hr = Math.max(0, Math.min(23, Number(e.target.value) || 0));
                onUpdateSchedule({ ...config.schedule, dayStartHour: hr }, t.noticeDayHourLabel);
              }}
            />
          </div>

          <div className="field-col">
            <label className="field-label">{t.nightPhaseLabel}</label>
            <select
              className="astra-field"
              value={config.schedule.nightPreset}
              disabled={saving}
              onChange={(e) =>
                onUpdateSchedule(
                  { ...config.schedule, nightPreset: e.target.value as PhaseId },
                  t.noticeNightPresetLabel
                )
              }
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code.split(' // ')[0]} · {locale === 'zh' ? p.short : p.english}
                </option>
              ))}
            </select>
            <input
              type="number"
              className="astra-field mono"
              min={0}
              max={23}
              value={config.schedule.nightStartHour}
              disabled={saving}
              onChange={(e) => {
                const hr = Math.max(0, Math.min(23, Number(e.target.value) || 0));
                onUpdateSchedule({ ...config.schedule, nightStartHour: hr }, t.noticeNightHourLabel);
              }}
            />
          </div>
        </div>
      </section>

      <section className="deck-card">
        <div className="deck-head">
          <div>
            <div className="deck-kicker">{t.geometryKicker}</div>
            <h3 className="deck-title">{t.geometryTitle}</h3>
          </div>
        </div>

        <div>
          <div className="field-label">{t.densityFieldLabel}</div>
          <div className="density-seg">
            {DENSITY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={saving}
                className={`density-btn ${config.density === opt.id ? 'active' : ''}`}
                onClick={() => onUpdateDensity(opt.id)}
              >
                {t.densityLabels[opt.id]}
              </button>
            ))}
          </div>
        </div>

        <div className="toggle-well">
          <div>
            <div className="well-title">{t.constellationTitle}</div>
            <div className="well-sub">{t.constellationSub}</div>
          </div>
          <button
            type="button"
            aria-label={t.constellationTitle}
            aria-pressed={config.constellation}
            className={`pill-toggle ${config.constellation ? 'on' : ''}`}
            disabled={saving}
            onClick={onToggleConstellation}
          >
            <span className="pill-knob" />
          </button>
        </div>

        <button
          type="button"
          className="shockwave-cta"
          disabled={saving}
          onClick={onTriggerShockwave}
        >
          {t.shockwaveCta}
        </button>
      </section>
    </div>
  );
});
