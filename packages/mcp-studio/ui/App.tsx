import { useEffect } from 'react';
import { DEFAULT_TYPOGRAPHY_CONFIG, resolveTypographyStacks } from '@ad-astra/design-tokens';
import { EpigraphWorkshop } from './components/EpigraphWorkshop';
import { FaceplateHeader } from './components/FaceplateHeader';
import { MedallionRow } from './components/MedallionRow';
import { PhaseSelectorGrid } from './components/PhaseSelectorGrid';
import { ScheduleAndDensityDeck } from './components/ScheduleAndDensityDeck';
import { TelemetryEcosystemDeck } from './components/TelemetryEcosystemDeck';
import { TelemetryFooter } from './components/TelemetryFooter';
import { TypographyDeck } from './components/TypographyDeck';
import { useFlightControl } from './hooks/useFlightControl';

export function App() {
  const {
    config,
    locale,
    t,
    presets,
    activePreset,
    status,
    focusSection,
    canMessage,
    saving,
    checkingUpdate,
    updateResult,
    injectingAsar,
    injectFeedback,
    injectAsar,
    installingUpdate,
    installResult,
    copiedRepo,
    notice,
    epigraphDraft,
    setEpigraphDraft,
    setLocale,
    updatePatch,
    runAction,
    refreshConfig,
    checkUpdates,
    installUpdate,
    askAiToDeployUpdate,
    copyRepoUrl,
    openRepoToStar,
    updateChannel,
    setUpdateChannel,
    sendSummaryToChat,
    openExternalUrl,
    installingDataPack,
    dataPackResult,
    installDataDisplayPack,
    askAiInstallDataPack,
  } = useFlightControl();

  useEffect(() => {
    const root = document.documentElement;
    const stacks = resolveTypographyStacks(config.typography);
    root.style.setProperty('--astra-font-logo', stacks.logo);
    root.style.setProperty('--astra-font-display', stacks.display);
    root.style.setProperty('--astra-font-ui', stacks.ui);
    root.style.setProperty('--astra-font-mono', stacks.mono);
    root.style.setProperty('--astra-font-stamp', stacks.stamp);
    root.style.setProperty('--astra-font-serif', stacks.serif);
    root.style.setProperty('--astra-font-latin', stacks.latin);
    root.style.setProperty('--astra-font-cjk', stacks.cjk);
  }, [config.typography]);

  const staged = status.autoInjectState === 'staged_pending_restart';
  const readOnlyBundle = Boolean(status.asarReadOnly) && !status.asarPatched;
  const prism = status.companions?.find(plugin => plugin.id === 'obsidian-prism');
  return (
    <div className="studio-shell">
      <FaceplateHeader
        enabled={config.enabled}
        revision={config.revision}
        saving={saving}
        locale={locale}
        t={t}
        onSelectLocale={(next) => void setLocale(next)}
        onToggleEnabled={() =>
          void updatePatch(
            { enabled: !config.enabled },
            config.enabled ? t.stateBypass : t.stateOnline
          )
        }
      />

      <main className="studio-canvas">
        <div className="studio-notice">{notice}</div>

        {updateResult?.status === 'update_available' && updateResult.mandatory && !installResult?.ok && (
          <section className="studio-mandatory-banner" role="alert">
            <div className="mandatory-banner-meta">
              <div className="mandatory-banner-title">
                [!] {t.mandatoryBannerTitle} ·{' '}
                {updateResult.releaseTag || `v${updateResult.latestVersion}`}
              </div>
              <div className="mandatory-banner-reason">
                {updateResult.mandatoryReason || t.mandatoryBannerDefaultReason}
              </div>
            </div>
            <div className="mandatory-banner-actions">
              {updateResult.canDirectInstall && (
                <button
                  type="button"
                  className="update-action-btn mandatory"
                  disabled={saving || checkingUpdate || installingUpdate}
                  onClick={() => void installUpdate()}
                >
                  {installingUpdate ? t.updateInstalling : t.mandatoryInstallBtn}
                </button>
              )}
              {canMessage && (
                <button
                  type="button"
                  className="update-action-btn ai"
                  disabled={saving || installingUpdate}
                  onClick={() => void askAiToDeployUpdate()}
                >
                  {!status.asarPatched ? t.updateAskAiPatchBtn : t.updateAskAiBtn}
                </button>
              )}
            </div>
          </section>
        )}

        <section className="asar-control" aria-label="Track A · ASAR" aria-busy={injectingAsar}>
          <div className="asar-meta">
            <div className="deck-kicker">TRACK A // Antigravity v{status.antigravityVersion}</div>
            <strong className="asar-badge" data-ready={status.asarPatched && !staged} title={readOnlyBundle ? t.asarMacosReadOnly : undefined}>
              {readOnlyBundle ? t.asarMacosReadOnly : staged ? t.asarStaged : status.asarPatched ? <>ASAR {t.asarPatched}</> : t.asarMissing}
            </strong>
          </div>
          <button
            type="button"
            className={status.asarPatched ? 'update-action-btn' : 'update-action-btn primary'}
            disabled={injectingAsar || installingUpdate || saving || !status.autoInjectState}
            onClick={() => void injectAsar(status.asarPatched)}
          >
            {injectingAsar ? t.injectingAsar : status.asarPatched ? t.reinjectAsar : t.injectAsar}
          </button>
          {injectFeedback && (
            <div role="status" className="asar-feedback" data-state={injectFeedback.state}>
              {injectFeedback.message}
            </div>
          )}
        </section>

        <PhaseSelectorGrid
          presets={presets}
          activePresetId={config.preset}
          activeCode={activePreset.code}
          highlighted={focusSection === 'phases'}
          saving={saving}
          locale={locale}
          t={t}
          onSelectPhase={(p) =>
            void updatePatch(
              {
                preset: p.id,
                enabled: true,
                ...(config.schedule.enabled ? { schedule: { ...config.schedule, enabled: false } } : {}),
              },
              locale === 'zh' ? p.name : p.english
            )
          }
        />

        <MedallionRow
          config={config}
          highlighted={focusSection === 'medallions'}
          saving={saving}
          t={t}
          onToggleChannel={(key) => void updatePatch({ [key]: !config[key] }, t.medallionLabels[key])}
          onToggleLowPower={() =>
            void updatePatch({ lowPower: !config.lowPower }, t.noticeLowPowerLabel)
          }
          onReplayBoot={() => void runAction('replay_boot', t.noticeReplayBootLabel)}
        />

        {config.enabled === true && prism?.installed && prism.active && (
          <section className="deck-card" aria-labelledby="home-style-title">
            <div className="deck-head">
              <div>
                <div className="deck-kicker">RL-OS // HOME · 02</div>
                <h3 className="deck-title" id="home-style-title">{t.homeTitle}</h3>
              </div>
            </div>
            <div className="home-style-options" role="group" aria-labelledby="home-style-title">
              {(['ad-astra', 'obsidian-prism'] as const).map((homeStyle, index) => {
                const label = index ? t.homePrism : t.homeAstra;
                const selected = homeStyle === (config.homeStyle ?? 'ad-astra');
                return (
                  <button key={homeStyle} type="button" data-home-style={homeStyle}
                    aria-pressed={selected} disabled={saving}
                    onClick={() => !selected && void updatePatch({ homeStyle }, label)}>
                    <span className="deck-kicker">0{index + 1} // {selected ? '●' : '○'}</span>
                    <strong>{label}</strong>
                    {index === 1 && prism.version && (
                      <span className="deck-badge">v{prism.version.replace(/^v/i, '')}</span>
                    )}
                    <span className="well-sub">{!index ? t.homeAstraHint : t.homePrismHint}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <ScheduleAndDensityDeck
          config={config}
          presets={presets}
          scheduleHighlighted={focusSection === 'schedule'}
          saving={saving}
          locale={locale}
          t={t}
          onUpdateSchedule={(nextSchedule, label) =>
            void updatePatch({ schedule: nextSchedule }, label)
          }
          onUpdateDensity={(d) =>
            void updatePatch({ density: d }, `${t.noticeDensityPrefix}: ${t.densityLabels[d]}`)
          }
          onToggleConstellation={() =>
            void updatePatch({ constellation: !config.constellation }, t.noticeConstellationLabel)
          }
          onTriggerShockwave={() => void runAction('test_shockwave', t.noticeShockwaveLabel)}
        />

        <TelemetryEcosystemDeck
          telemetry={config.telemetry}
          companions={status.companions}
          highlighted={focusSection === 'telemetry'}
          canMessage={canMessage}
          saving={saving}
          installingDataPack={installingDataPack}
          dataPackResult={dataPackResult}
          t={t}
          onUpdateTelemetry={(nextTelemetry, label) =>
            void updatePatch({ telemetry: nextTelemetry }, label)
          }
          onInstallDataPack={() => void installDataDisplayPack()}
          onAskAiInstallDataPack={() => void askAiInstallDataPack()}
          onOpenUrl={(url, label) => void openExternalUrl(url, label)}
        />

        <TypographyDeck
          value={config.typography}
          highlighted={focusSection === 'typography'}
          saving={saving}
          locale={locale}
          t={t}
          onChange={(typography) =>
            void updatePatch(
              { typography: { ...(config.typography ?? DEFAULT_TYPOGRAPHY_CONFIG), ...typography } },
              t.typographyTitle
            )
          }
          onReset={() =>
            void updatePatch({ typography: { ...DEFAULT_TYPOGRAPHY_CONFIG } }, t.typographyReset)
          }
        />

        <EpigraphWorkshop
          activePreset={activePreset}
          epigraphDraft={epigraphDraft}
          highlighted={focusSection === 'epigraph'}
          saving={saving}
          t={t}
          onChangeDraft={setEpigraphDraft}
          onSave={() =>
            void updatePatch(
              { customEpigraphs: { [activePreset.id]: epigraphDraft } },
              t.noticeSaveEpigraphLabel
            )
          }
          onRestoreDefault={() => {
            setEpigraphDraft(activePreset.epigraph);
            void updatePatch(
              { customEpigraphs: { [activePreset.id]: '' } },
              t.noticeRestoreEpigraphLabel
            );
          }}
        />
      </main>

      <TelemetryFooter
        status={status}
        updateChannel={updateChannel}
        highlighted={focusSection === 'status'}
        canMessage={canMessage}
        saving={saving}
        checkingUpdate={checkingUpdate}
        updateResult={updateResult}
        installingUpdate={installingUpdate}
        installResult={installResult}
        copiedRepo={copiedRepo}
        t={t}
        onSelectUpdateChannel={(ch) => void setUpdateChannel(ch)}
        onCheckUpdates={() => void checkUpdates()}
        onInstallUpdate={() => void installUpdate()}
        onAskAiDeploy={() => void askAiToDeployUpdate()}
        onCopyRepoUrl={() => void copyRepoUrl()}
        onStarRepo={() => void openRepoToStar()}
        onOpenUrl={(url, label) => void openExternalUrl(url, label)}
        onRefresh={() => void refreshConfig()}
        onResetDefaults={() => void runAction('reset_defaults', t.noticeResetDefaultsLabel)}
        onSendSummary={() => void sendSummaryToChat()}
      />
    </div>
  );
}
