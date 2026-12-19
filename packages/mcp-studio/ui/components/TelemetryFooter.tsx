import { memo, useState } from 'react';
import type { UpdateChannel } from '@ad-astra/design-tokens';
import { STUDIO_UI_VERSION, type InstallUpdateResult, type RuntimeStatus, type UpdateCheckResult } from '../hooks/useFlightControl';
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
  readonly onOpenUrl: (url: string, label: string) => void;
  readonly onRefresh: () => void;
  readonly onResetDefaults: () => void;
  readonly onSendSummary: () => void;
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
  onOpenUrl,
  onRefresh,
  onResetDefaults,
  onSendSummary,
}: Readonly<TelemetryFooterProps>) {
  const [creditsOpen, setCreditsOpen] = useState(false);
  const studioVer = status.studioVersion || STUDIO_UI_VERSION;
  const resultChannel = updateResult?.channel ?? updateChannel;
  const chLabel = resultChannel === 'beta' ? t.updateChannelBeta : t.updateChannelStable;
  const versionBadge = updateResult?.releaseTag || (updateResult ? `v${updateResult.latestVersion}` : '');
  const isMandatoryUpdate = Boolean(
    updateResult?.status === 'update_available' && updateResult.mandatory
  );
  let pillClass = 'update-pill';
  let pillText = t.updateIdle;
  if (installingUpdate) {
    pillText = versionBadge;
  } else if (installResult?.ok) {
    pillClass = 'update-pill ok';
    pillText = installResult.needsAsarPatch
      ? (status.asarReadOnly ? t.asarMacosReadOnly : t.noticeUpdateInstalledNeedsAsar)
      : t.updateInstalledBadge.replace('{version}', installResult.installedVersion);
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
    Boolean(updateResult?.status === 'update_available' && !installResult?.ok);
  const needsAsarPatch = !status.asarPatched || Boolean(installResult?.needsAsarPatch);
  const showAskAiBtn =
    canMessage &&
    ((updateResult?.status === 'update_available' && !installResult?.ok) ||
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
              {t.asarLabel}: {status.autoInjectState === 'macos_read_only'
                ? t.asarMacosReadOnly
                : status.autoInjectState === 'staged_pending_restart'
                  ? t.asarStaged : status.asarPatched ? t.asarPatched : t.asarUnpatched}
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
            <div className="update-result">
              <span role="status" className={pillClass}>{pillText}</span>
              {showDirectInstallBtn && (
                <button
                  type="button"
                  className={isMandatoryUpdate ? 'update-action-btn mandatory' : 'update-action-btn primary'}
                  disabled={saving || checkingUpdate || installingUpdate}
                  onClick={onInstallUpdate}
                >
                  {installingUpdate ? t.updateInstalling : installResult ? t.updateRetry : t.updateInstallBtn}
                </button>
              )}
            </div>
            {installResult && !installResult.ok && !installingUpdate && (
              <button type="button" className="update-copy-link"
                onClick={() => onOpenUrl(installResult.releaseUrl, t.companionOpenReleaseBtn)}>
                {t.companionOpenReleaseBtn}
              </button>
            )}
            {updateResult && (updateResult.latestCommitSha || updateResult.latestCommitMessage) && (
              <span className="update-commit" title={updateResult.latestCommitMessage}>
                {updateResult.latestCommitSha ? `${updateResult.latestCommitSha} ` : ''}
                {updateResult.latestCommitMessage}
              </span>
            )}
            {!installingUpdate && installResult && !installResult.ok && installResult.errorMessage && (
              <span className="update-commit" title={installResult.errorMessage}>
                {installResult.errorMessage}
              </span>
            )}
            {!installResult?.errorMessage && updateResult && updateResult.status === 'error' && updateResult.errorMessage && (
              <span className="update-commit">{updateResult.errorMessage}</span>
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
            <button
              type="button"
              className="update-copy-link"
              title={t.authorHomeTitle}
              onClick={() => onOpenUrl('https://space.bilibili.com/38275638', '@Apollyon_33')}
            >
              {t.authorHomeBtn}
            </button>
            <button
              type="button"
              id="studio-credits-toggle-btn"
              aria-expanded={creditsOpen}
              className={`update-copy-link ${creditsOpen ? 'active' : ''}`}
              onClick={() => setCreditsOpen((prev) => !prev)}
            >
              {creditsOpen ? t.creditsToggleCollapse : t.creditsToggleExpand}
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

      {creditsOpen && (
        <div id="studio-credits-drawer" className="credits-drawer">
          <div className="credits-drawer-inner">
            <div className="credits-head">
              <div className="credits-title">{t.creditsTitle}</div>
              <div className="credits-sub">{t.creditsSubtitle}</div>
            </div>
            <div className="credits-grid">
              {t.creditsEntries.map((item) => (
                <div key={item.id} className="credit-card">
                  <div className="credit-card-top">
                    <span className="credit-name">{item.name}</span>
                    <span className="credit-author">{item.author}</span>
                  </div>
                  <div className="credit-note">{item.note}</div>
                  <div className="credit-links">
                    <button
                      type="button"
                      className="credit-link-btn"
                      onClick={() => onOpenUrl(item.repoUrl, item.name)}
                    >
                      {t.creditsGitHubLabel}
                    </button>
                    {item.biliUrl && (
                      <button
                        type="button"
                        className="credit-link-btn bili"
                        onClick={() => onOpenUrl(item.biliUrl!, `${item.author} Bilibili`)}
                      >
                        {t.creditsBiliLabel}: {item.author}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </footer>
  );
});
