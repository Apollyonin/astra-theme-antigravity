import { memo } from 'react';
import type { UpdateChannel } from '@ad-astra/design-tokens';
import type { InstallUpdateResult, RuntimeStatus, UpdateCheckResult } from '../hooks/useFlightControl';
import type { StudioStrings } from '../i18n/translations';

export interface TelemetryFooterProps {
  readonly status: RuntimeStatus;
  readonly updateChannel: UpdateChannel;
  readonly highlighted: boolean;
  readonly canMessage: boolean;
  readonly saving: boolean;
  readonly checkingUpdate: boolean;
  readonly updateResult: UpdateCheckResult | null;
  readonly installingUpdate: boolean;
  readonly installResult: InstallUpdateResult | null;
  readonly copiedRepo: boolean;
  readonly t: StudioStrings;
  readonly onSelectUpdateChannel: (channel: UpdateChannel) => void;
  readonly onCheckUpdates: () => void;
  readonly onInstallUpdate: () => void;
  readonly onAskAiDeploy: () => void;
  readonly onCopyRepoUrl: () => void;
  readonly onStarRepo: () => void;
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
  updateChannel,
  highlighted,
  canMessage,
  saving,
  checkingUpdate,
  updateResult,
  installingUpdate,
  installResult,
  copiedRepo,
  t,
  onSelectUpdateChannel,
  onCheckUpdates,
  onInstallUpdate,
  onAskAiDeploy,
  onCopyRepoUrl,
  onStarRepo,
  onRefresh,
  onResetDefaults,
  onSendSummary,
}: Readonly<TelemetryFooterProps>) {
  const studioVer = status.studioVersion || '1.1.1.3';
  const resultChannel = updateResult?.channel ?? updateChannel;
  const chLabel = resultChannel === 'beta' ? t.updateChannelBeta : t.updateChannelStable;
  const versionBadge = updateResult?.releaseTag || (updateResult ? `v${updateResult.latestVersion}` : '');
  const isMandatoryUpdate = Boolean(
    updateResult?.status === 'update_available' && updateResult.mandatory
  );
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
    pillText = `${chLabel} · ${t.updateChecking}`;
  } else if (updateResult) {
    if (updateResult.status === 'up_to_date') {
      pillClass = 'update-pill ok';
      pillText = `${chLabel} · ${t.updateUpToDate} (${versionBadge})`;
    } else if (updateResult.status === 'update_available') {
      pillClass = isMandatoryUpdate ? 'update-pill mandatory' : 'update-pill avail';
      const badgeLabel = isMandatoryUpdate ? t.updateMandatoryBadge : t.updateAvailable;
      pillText = `${chLabel} · ${badgeLabel}: ${versionBadge}`;
    } else {
      pillClass = 'update-pill err';
      pillText = `${chLabel} · ${t.updateError}${updateResult.errorCode ? ` [${updateResult.errorCode}]` : ''}`;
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
            <span className="update-mandatory-baseline" title={t.mandatoryBaselineTitle}>
              {t.mandatoryBaselineBadge}
            </span>
            <div className="update-channel-seg" role="group" aria-label={t.updateChannelAriaLabel}>
              <button
                type="button"
                className={`update-channel-btn stable ${updateChannel === 'stable' ? 'active' : ''}`}
                aria-pressed={updateChannel === 'stable'}
                disabled={saving || checkingUpdate || installingUpdate}
                onClick={() => onSelectUpdateChannel('stable')}
              >
                {t.updateChannelStable}
              </button>
              <button
                type="button"
                className={`update-channel-btn beta ${updateChannel === 'beta' ? 'active' : ''}`}
                aria-pressed={updateChannel === 'beta'}
                disabled={saving || checkingUpdate || installingUpdate}
                onClick={() => onSelectUpdateChannel('beta')}
              >
                {t.updateChannelBeta}
              </button>
            </div>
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
                className={isMandatoryUpdate ? 'update-action-btn mandatory' : 'update-action-btn primary'}
                disabled={saving || checkingUpdate || installingUpdate}
                onClick={onInstallUpdate}
              >
                {installingUpdate
                  ? t.updateInstalling
                  : `${isMandatoryUpdate ? t.mandatoryInstallBtn : t.updateInstallBtn}${formatBytesMb(updateResult?.bundleAssetSize)}`}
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
            <button
              type="button"
              className="update-star-btn"
              title={t.starRepoTitle}
              aria-label={t.starRepoTitle}
              onClick={onStarRepo}
            >
              <svg
                className="update-star-icon"
                width="11"
                height="11"
                viewBox="0 0 16 16"
                aria-hidden="true"
              >
                <path
                  d="M8 1.35L9.92 5.42L14.4 6.02L11.12 9.14L11.94 13.58L8 11.44L4.06 13.58L4.88 9.14L1.6 6.02L6.08 5.42L8 1.35Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="miter"
                />
              </svg>
              <span>{t.starRepoBtn}</span>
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
