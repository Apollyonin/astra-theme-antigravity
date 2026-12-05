import type { RuntimeStatus, UpdateCheckResult } from '../hooks/useFlightControl';
import type { StudioStrings } from '../i18n/translations';

export interface TelemetryFooterProps {
  readonly status: RuntimeStatus;
  readonly highlighted: boolean;
  readonly canMessage: boolean;
  readonly saving: boolean;
  readonly checkingUpdate: boolean;
  readonly updateResult: UpdateCheckResult | null;
  readonly copiedRepo: boolean;
  readonly t: StudioStrings;
  readonly onCheckUpdates: () => void;
  readonly onCopyRepoUrl: () => void;
  readonly onRefresh: () => void;
  readonly onResetDefaults: () => void;
  readonly onSendSummary: () => void;
}

export function TelemetryFooter({
  status,
  highlighted,
  canMessage,
  saving,
  checkingUpdate,
  updateResult,
  copiedRepo,
  t,
  onCheckUpdates,
  onCopyRepoUrl,
  onRefresh,
  onResetDefaults,
  onSendSummary,
}: Readonly<TelemetryFooterProps>) {
  const studioVer = status.studioVersion || '4.3.8';
  let pillClass = 'update-pill';
  let pillText = t.updateIdle;
  if (checkingUpdate) {
    pillText = t.updateChecking;
  } else if (updateResult) {
    if (updateResult.status === 'up_to_date') {
      pillClass = 'update-pill ok';
      pillText = `${t.updateUpToDate} (v${updateResult.latestVersion})`;
    } else if (updateResult.status === 'update_available') {
      pillClass = 'update-pill avail';
      pillText = `${t.updateAvailable}: v${updateResult.latestVersion}`;
    } else {
      pillClass = 'update-pill err';
      pillText = `${t.updateError}${updateResult.errorCode ? ` [${updateResult.errorCode}]` : ''}`;
    }
  }

  return (
    <footer className={`telemetry-footer ${highlighted ? 'highlighted' : ''}`}>
      <div className="telemetry-footer-inner">
        <div className="telemetry-meta-lines">
          <div className="telemetry-line">
            <span>{t.antigravityVerLabel}: {status.antigravityVersion || '[version]'}</span>
            <span className="telemetry-ok">
              {t.overlayAssetsLabel}: {status.deploySynced ? t.assetsSynced : t.assetsPending}
            </span>
            <span className="telemetry-asar">
              {t.asarLabel}: {status.asarPatched ? t.asarPatched : t.asarUnpatched}
            </span>
          </div>
          <div className="telemetry-path">
            {t.configPathLabel}: {status.configPath}
          </div>
          <div className="update-bar">
            <span className="update-ver">
              {t.studioVersionLabel}: v{studioVer}
            </span>
            <span className={pillClass}>{pillText}</span>
            {updateResult && (updateResult.latestCommitSha || updateResult.latestCommitMessage) && (
              <span className="update-commit" title={updateResult.latestCommitMessage}>
                {updateResult.latestCommitSha ? `${updateResult.latestCommitSha} ` : ''}
                {updateResult.latestCommitMessage}
              </span>
            )}
            {updateResult && updateResult.status === 'error' && updateResult.errorMessage && (
              <span className="update-commit">{updateResult.errorMessage}</span>
            )}
            <button
              type="button"
              className="update-copy-link"
              onClick={onCopyRepoUrl}
            >
              {copiedRepo ? t.updateCopiedRepoBtn : t.updateCopyRepoBtn}
            </button>
          </div>
        </div>

        <div className="telemetry-actions">
          <button
            type="button"
            className="foot-btn teal"
            disabled={saving || checkingUpdate}
            onClick={onCheckUpdates}
          >
            {checkingUpdate ? t.updateChecking : t.updateCheckBtn}
          </button>
          <button type="button" className="foot-btn" disabled={saving} onClick={onRefresh}>
            {t.reloadConfigBtn}
          </button>
          <button type="button" className="foot-btn" disabled={saving} onClick={onResetDefaults}>
            {t.resetDefaultsBtn}
          </button>
          {canMessage && (
            <button
              type="button"
              className="foot-btn vermilion"
              disabled={saving}
              onClick={onSendSummary}
            >
              {t.sendSummaryBtn}
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
