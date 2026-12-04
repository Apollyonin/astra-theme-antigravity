import type { RuntimeStatus } from '../hooks/useFlightControl';

export interface TelemetryFooterProps {
  readonly status: RuntimeStatus;
  readonly highlighted: boolean;
  readonly canMessage: boolean;
  readonly saving: boolean;
  readonly onRefresh: () => void;
  readonly onResetDefaults: () => void;
  readonly onSendSummary: () => void;
}

export function TelemetryFooter({
  status,
  highlighted,
  canMessage,
  saving,
  onRefresh,
  onResetDefaults,
  onSendSummary,
}: Readonly<TelemetryFooterProps>) {
  return (
    <footer className={`telemetry-footer ${highlighted ? 'highlighted' : ''}`}>
      <div className="telemetry-footer-inner">
        <div className="telemetry-meta-lines">
          <div className="telemetry-line">
            <span>Antigravity Version: {status.antigravityVersion || '[version]'}</span>
            <span className="telemetry-ok">
              Overlay Assets: {status.deploySynced ? 'SYNCED' : 'PENDING'}
            </span>
            <span className="telemetry-asar">
              ASAR: {status.asarPatched ? 'PATCHED' : 'UNPATCHED'}
            </span>
          </div>
          <div className="telemetry-path">Config Path: {status.configPath}</div>
        </div>

        <div className="telemetry-actions">
          <button type="button" className="foot-btn" disabled={saving} onClick={onRefresh}>
            RELOAD CONFIG
          </button>
          <button type="button" className="foot-btn" disabled={saving} onClick={onResetDefaults}>
            RESET DEFAULTS
          </button>
          {canMessage && (
            <button
              type="button"
              className="foot-btn vermilion"
              disabled={saving}
              onClick={onSendSummary}
            >
              SEND TELEMETRY SUMMARY
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
