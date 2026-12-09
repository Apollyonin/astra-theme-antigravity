import { memo } from 'react';
import { DEFAULT_TELEMETRY_CONFIG, type TelemetryConfig } from '@ad-astra/design-tokens';
import type { CompanionPluginStatus } from '../hooks/useFlightControl';
import type { StudioStrings } from '../i18n/translations';

export interface TelemetryEcosystemDeckProps {
  readonly telemetry?: TelemetryConfig;
  readonly companions?: CompanionPluginStatus[];
  readonly highlighted: boolean;
  readonly canMessage: boolean;
  readonly saving: boolean;
  readonly t: StudioStrings;
  readonly onUpdateTelemetry: (next: TelemetryConfig, label: string) => void;
  readonly onOpenUrl: (url: string, label: string) => void;
  readonly onAskAiInstall: (companion: CompanionPluginStatus) => void;
}

const PULSE_KEYS: ReadonlyArray<keyof Omit<TelemetryConfig, 'unifyEnabled'>> = [
  'pulseSpeed',
  'pulseCache',
  'pulseContext',
  'pulseQuota',
];

const CAPSULE_KEYS: ReadonlyArray<keyof Omit<TelemetryConfig, 'unifyEnabled'>> = [
  'capsuleQuota',
  'capsuleContext',
];

export const TelemetryEcosystemDeck = memo(function TelemetryEcosystemDeck({
  telemetry,
  companions = [],
  highlighted,
  canMessage,
  saving,
  t,
  onUpdateTelemetry,
  onOpenUrl,
  onAskAiInstall,
}: Readonly<TelemetryEcosystemDeckProps>) {
  const cfg: TelemetryConfig = {
    ...DEFAULT_TELEMETRY_CONFIG,
    ...(telemetry ?? {}),
  };

  const toggleModule = (key: keyof TelemetryConfig) => {
    const next: TelemetryConfig = {
      ...cfg,
      [key]: !cfg[key],
    };
    onUpdateTelemetry(next, t.noticeTelemetryLabel);
  };

  return (
    <section className={`studio-block ${highlighted ? 'highlighted' : ''}`}>
      <div className="block-head">
        <div className="block-title-wrap">
          <span className="block-marker teal" />
          <h2 className="block-title">{t.telemetrySectionTitle}</h2>
        </div>
        <span className="block-readout">{t.telemetrySectionReadout}</span>
      </div>

      <div className="toggle-well">
        <div>
          <div className="well-title">{t.telemetryUnifyTitle}</div>
          <div className="well-sub">{t.telemetryUnifySub}</div>
        </div>
        <button
          type="button"
          id="studio-telemetry-unify-toggle"
          aria-pressed={cfg.unifyEnabled}
          className={`pill-toggle ${cfg.unifyEnabled ? 'on' : ''}`}
          disabled={saving}
          onClick={() => toggleModule('unifyEnabled')}
        >
          <span className="pill-knob" />
        </button>
      </div>

      <div className={`telemetry-modules-grid ${!cfg.unifyEnabled ? 'is-dimmed' : ''}`}>
        <div className="telemetry-module-group">
          <div className="field-label">{t.telemetryPulseGroupLabel}</div>
          <div className="telemetry-pill-row">
            {PULSE_KEYS.map((key) => {
              const active = Boolean(cfg[key]);
              return (
                <button
                  key={key}
                  type="button"
                  disabled={saving || !cfg.unifyEnabled}
                  aria-pressed={active}
                  data-telemetry-key={key}
                  className={`telemetry-mod-pill ${active ? 'active' : ''}`}
                  onClick={() => toggleModule(key)}
                >
                  <span className="telemetry-mod-dot" aria-hidden="true" />
                  <span>{t.telemetryModules[key]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="telemetry-module-group">
          <div className="field-label">{t.telemetryCapsuleGroupLabel}</div>
          <div className="telemetry-pill-row">
            {CAPSULE_KEYS.map((key) => {
              const active = Boolean(cfg[key]);
              return (
                <button
                  key={key}
                  type="button"
                  disabled={saving || !cfg.unifyEnabled}
                  aria-pressed={active}
                  data-telemetry-key={key}
                  className={`telemetry-mod-pill ${active ? 'active' : ''}`}
                  onClick={() => toggleModule(key)}
                >
                  <span className="telemetry-mod-dot" aria-hidden="true" />
                  <span>{t.telemetryModules[key]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {companions.length > 0 && (
        <div className="companion-wrap">
          <div className="field-label">{t.companionSectionLabel}</div>
          <div className="companion-grid">
            {companions.map((item) => {
              const needsApiUpgrade = item.id === 'antigravity-pulse' && item.installed && item.supportsNativeApi === false;
              return (
                <div key={item.id} className={`companion-card ${item.installed ? 'installed' : ''}`}>
                  <div className="companion-card-top">
                    <span className="companion-name">{item.name}</span>
                    <span className={`companion-badge ${item.installed ? 'ok' : 'missing'}`}>
                      {item.installed
                        ? `${t.companionInstalledBadge} ${item.version ? `v${item.version}` : ''}`.trim()
                        : t.companionMissingBadge}
                    </span>
                  </div>

                  {item.id === 'antigravity-pulse' && item.installed && (
                    <div className={`companion-api-note ${item.supportsNativeApi ? 'native' : 'fallback'}`}>
                      {item.supportsNativeApi ? t.companionNativeApiBadge : t.companionFallbackApiBadge}
                    </div>
                  )}

                  <div className="companion-actions">
                    <button
                      type="button"
                      className="btn-outline companion-btn"
                      onClick={() => onOpenUrl(item.repoUrl, item.name)}
                    >
                      {t.companionOpenRepoBtn}
                    </button>
                    <button
                      type="button"
                      className="btn-outline companion-btn"
                      onClick={() => onOpenUrl(item.releaseUrl, `${item.name} Releases`)}
                    >
                      {t.companionOpenReleaseBtn}
                    </button>
                    {canMessage && (!item.installed || needsApiUpgrade) && (
                      <button
                        type="button"
                        className="btn-charcoal companion-btn"
                        disabled={saving}
                        onClick={() => onAskAiInstall(item)}
                      >
                        {item.installed ? t.companionAskAiUpdateBtn : t.companionAskAiInstallBtn}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
});
