import type { AstraConfig, DensityId, PhaseId, PhasePreset } from '@ad-astra/design-tokens';
import { DENSITY_OPTIONS } from '../data/studioData';

export interface ScheduleAndDensityDeckProps {
  readonly config: AstraConfig;
  readonly presets: readonly PhasePreset[];
  readonly scheduleHighlighted: boolean;
  readonly saving: boolean;
  readonly onUpdateSchedule: (next: AstraConfig['schedule'], label: string) => void;
  readonly onUpdateDensity: (density: DensityId) => void;
  readonly onToggleConstellation: () => void;
  readonly onTriggerShockwave: () => void;
}

export function ScheduleAndDensityDeck({
  config,
  presets,
  scheduleHighlighted,
  saving,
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
            <div className="deck-kicker">MODULE A // TEMPORAL</div>
            <h3 className="deck-title">Circadian Auto-Schedule</h3>
          </div>
          <span className="deck-badge">
            [schedule: {config.schedule.enabled ? 'AUTO' : 'MANUAL'}]
          </span>
        </div>

        <div className="toggle-well">
          <div>
            <div className="well-title">Local-Time Phase Scheduling</div>
            <div className="well-sub">Automatically transition between Day and Night phases</div>
          </div>
          <button
            type="button"
            aria-pressed={config.schedule.enabled}
            className={`pill-toggle ${config.schedule.enabled ? 'on' : ''}`}
            disabled={saving}
            onClick={() =>
              onUpdateSchedule(
                { ...config.schedule, enabled: !config.schedule.enabled },
                '日程总开关'
              )
            }
          >
            <span className="pill-knob" />
          </button>
        </div>

        <div className="schedule-inputs">
          <div className="field-col">
            <label className="field-label">DAY PHASE</label>
            <select
              className="astra-field"
              value={config.schedule.dayPreset}
              disabled={saving}
              onChange={(e) =>
                onUpdateSchedule(
                  { ...config.schedule, dayPreset: e.target.value as PhaseId },
                  '日间阶段'
                )
              }
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code.split(' // ')[0]} · {p.short}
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
                onUpdateSchedule({ ...config.schedule, dayStartHour: hr }, '日间整点');
              }}
            />
          </div>

          <div className="field-col">
            <label className="field-label">NIGHT PHASE</label>
            <select
              className="astra-field"
              value={config.schedule.nightPreset}
              disabled={saving}
              onChange={(e) =>
                onUpdateSchedule(
                  { ...config.schedule, nightPreset: e.target.value as PhaseId },
                  '夜间阶段'
                )
              }
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code.split(' // ')[0]} · {p.short}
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
                onUpdateSchedule({ ...config.schedule, nightStartHour: hr }, '夜间整点');
              }}
            />
          </div>
        </div>
      </section>

      <section className="deck-card">
        <div className="deck-head">
          <div>
            <div className="deck-kicker">MODULE B // GEOMETRY</div>
            <h3 className="deck-title">Spatial Density &amp; Constellation</h3>
          </div>
        </div>

        <div>
          <div className="field-label">WORKSPACE GRID DENSITY</div>
          <div className="density-seg">
            {DENSITY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={saving}
                className={`density-btn ${config.density === opt.id ? 'active' : ''}`}
                onClick={() => onUpdateDensity(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="toggle-well">
          <div>
            <div className="well-title">Empty-State Orbital Constellation</div>
            <div className="well-sub">RETICLE OVERLAY</div>
          </div>
          <button
            type="button"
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
          ◎ TRIGGER SHOCKWAVE CHECK
        </button>
      </section>
    </div>
  );
}
