import { memo } from 'react';
import { DEFAULT_TELEMETRY_CONFIG, type TelemetryConfig } from '@ad-astra/design-tokens';
import type { CompanionPluginStatus, DataPackInstallResult } from '../hooks/useFlightControl';
import type { StudioStrings } from '../i18n/translations';

export interface TelemetryEcosystemDeckProps {
  readonly telemetry?: TelemetryConfig;
  readonly companions?: CompanionPluginStatus[];
  readonly highlighted: boolean;
  readonly canMessage: boolean;
  readonly saving: boolean;
  readonly installingDataPack: boolean;
  readonly dataPackResult: DataPackInstallResult | null;
  readonly t: StudioStrings;
  readonly onUpdateTelemetry: (next: TelemetryConfig, label: string) => void;
  readonly onInstallDataPack: () => void;
  readonly onAskAiInstallDataPack: () => void;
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
  installingDataPack,
  dataPackResult,
  t,
  onUpdateTelemetry,
  onInstallDataPack,
  onAskAiInstallDataPack,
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

  const capsule = companions.find((c) => c.id === 'agy-capsule');
  const dashboard = companions.find((c) => c.id === 'antigravity-pulse');
  const bothInstalled = Boolean(capsule?.installed && dashboard?.installed);
  const anyInstalled = Boolean(capsule?.installed || dashboard?.installed);
  const needsUpgrade = Boolean(dashboard?.installed && dashboard.supportsNativeApi === false);

  const packBadgeText = bothInstalled
    ? t.dataPackReadyBadge
    : anyInstalled
      ? t.dataPackPartialBadge
      : t.dataPackNotInstalledBadge;
  const packBadgeClass = bothInstalled ? 'ok' : anyInstalled ? 'partial' : 'missing';

  return (
    <section className={`studio-block ${highlighted ? 'highlighted' : ''}`}>
      <div className="block-head">
        <div className="block-title-wrap">
          <span className="block-marker teal" />
          <h2 className="block-title">{t.telemetrySectionTitle}</h2>
        </div>
        <span className="block-readout">{t.telemetrySectionReadout}</span>
      </div>

      {/* Unified Optional Pack: 《数据显示优化》 */}
      <div className={`data-pack-card ${bothInstalled ? 'installed' : ''}`}>
        <div className="data-pack-head">
          <div>
            <div className="well-title">{t.dataPackTitle}</div>
            <div className="well-sub">{t.dataPackSub}</div>
          </div>
          <span className={`companion-badge ${packBadgeClass}`}>{packBadgeText}</span>
        </div>

        <div className="data-pack-versions">
          <span className={`pack-chip ${capsule?.installed ? 'ok' : ''}`}>
            AGY Capsule: {capsule?.installed ? `v${capsule.version || 'OK'}` : t.companionMissingBadge}
          </span>
          <span className={`pack-chip ${dashboard?.installed ? 'ok' : ''}`}>
            Antigrative Dashboard: {dashboard?.installed ? `v${dashboard.version || 'OK'}` : t.companionMissingBadge}
            {dashboard?.installed
              ? ` · ${dashboard.supportsNativeApi ? t.companionNativeApiBadge : t.companionFallbackApiBadge}`
              : ''}
          </span>
        </div>

        <div className="data-pack-actions">
          <button
            type="button"
            id="studio-install-data-pack-btn"
            className="btn-charcoal data-pack-btn"
            disabled={saving || installingDataPack}
            onClick={onInstallDataPack}
          >
            {installingDataPack
              ? t.dataPackInstallingBtn
              : bothInstalled && !needsUpgrade
                ? t.dataPackUpdateBtn
                : t.dataPackInstallBtn}
          </button>
          {canMessage && dataPackResult && !dataPackResult.ok && (
            <button
              type="button"
              className="btn-outline"
              disabled={saving || installingDataPack}
              onClick={onAskAiInstallDataPack}
            >
              {t.dataPackFallbackAiBtn}
            </button>
          )}
        </div>

        {dataPackResult && (
          <div className={`data-pack-result ${dataPackResult.ok ? 'ok' : 'err'}`}>
            {dataPackResult.ok ? `${t.dataPackRestartNote} · ` : ''}
            {dataPackResult.message}
          </div>
        )}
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
    </section>
  );
});
