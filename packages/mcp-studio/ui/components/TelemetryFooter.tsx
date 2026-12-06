import { memo } from 'react';
import type { InstallUpdateResult, RuntimeStatus, UpdateCheckResult } from '../hooks/useFlightControl';
import type { StudioStrings } from '../i18n/translations';

export interface TelemetryFooterProps {
  readonly status: RuntimeStatus;
  readonly highlighted: boolean;
  readonly canMessage: boolean;
  readonly saving: boolean;
  readonly checkingUpdate: boolean;
  readonly updateResult: UpdateCheckResult | null;
  readonly installingUpdate: boolean;
  readonly installResult: InstallUpdateResult | null;
  readonly copiedRepo: boolean;
  readonly t: StudioStrings;
  readonly onCheckUpdates: () => void;
  readonly onInstallUpdate: () => void;
  readonly onAskAiDeploy: () => void;
  readonly onCopyRepoUrl: () => void;
  readonly onRefresh: () => void;
  readonly onResetDefaults: () => void;
  readonly onSendSummary: () => void;
}

function formatBytesMb(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 0.1 ? ` (${mb.toFixed(1)} MB)` : ` (${Math.max(1, Math.round(bytes / 1024))} KB)`;
}

export const TelemetryFooter = memo(function TelemetryFooter({
  status,
  highlighted,
  canMessage,
  saving,
  checkingUpdate,
  updateResult,
  installingUpdate,
  installResult,
  copiedRepo,
  t,
  onCheckUpdates,
  onInstallUpdate,
  onAskAiDeploy,
  onCopyRepoUrl,
  onRefresh,
  onResetDefaults,
  onSendSummary,
}: Readonly<TelemetryFooterProps>) {
  const studioVer = status.studioVersion || '1.0.2';
  let pillClass = 'update-pill';
  let pillText = t.updateIdle;
  if (installingUpdate) {
    pillText = t.updateInstalling;
  } else if (installResult?.ok) {
    pillClass = 'update-pill ok';
    pillText = `v${installResult.installedVersion} · ${t.updateInstalledBadge}`;
  } else if (installResult && !installResult.ok) {
    pillClass = 'update-pill err';
    pillText = `${t.updateInstallErrorBadge}${installResult.errorCode ? ` [${installResult.errorCode}]` : ''}`;
  } else if (checkingUpdate) {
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

  const showDirectInstallBtn =
    Boolean(updateResult?.status === 'update_available' && updateResult.canDirectInstall && !installResult?.ok);
  const needsAsarPatch = !status.asarPatched || Boolean(installResult?.needsAsarPatch);
  const showAskAiBtn =
    canMessage &&
    (updateResult?.status === 'update_available' ||
      updateResult?.status === 'error' ||
      Boolean(installResult && (!installResult.ok || installResult.needsAsarPatch)) ||
      !status.asarPatched);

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
            {installResult && !installResult.ok && installResult.errorMessage && (
              <span className="update-commit" title={installResult.errorMessage}>
                {installResult.errorMessage}
              </span>
            )}
            {!installResult?.errorMessage && updateResult && updateResult.status === 'error' && updateResult.errorMessage && (
              <span className="update-commit">{updateResult.errorMessage}</span>
            )}
            {showDirectInstallBtn && (
              <button
                type="button"
                className="update-action-btn primary"
                disabled={saving || checkingUpdate || installingUpdate}
                onClick={onInstallUpdate}
              >
                {installingUpdate
                  ? t.updateInstalling
                  : `${t.updateInstallBtn}${formatBytesMb(updateResult?.bundleAssetSize)}`}
              </button>
            )}
            {showAskAiBtn && (
              <button
                type="button"
                className="update-action-btn ai"
                disabled={saving || installingUpdate}
                onClick={onAskAiDeploy}
              >
                {needsAsarPatch ? t.updateAskAiPatchBtn : t.updateAskAiBtn}
              </button>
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
            disabled={saving || checkingUpdate || installingUpdate}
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
});
