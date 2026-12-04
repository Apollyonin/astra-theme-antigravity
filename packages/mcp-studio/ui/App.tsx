import { EpigraphWorkshop } from './components/EpigraphWorkshop';
import { FaceplateHeader } from './components/FaceplateHeader';
import { MedallionRow } from './components/MedallionRow';
import { PhaseSelectorGrid } from './components/PhaseSelectorGrid';
import { ScheduleAndDensityDeck } from './components/ScheduleAndDensityDeck';
import { TelemetryFooter } from './components/TelemetryFooter';
import { useFlightControl } from './hooks/useFlightControl';

export function App() {
  const {
    config,
    presets,
    activePreset,
    status,
    focusSection,
    canMessage,
    saving,
    notice,
    met,
    epigraphDraft,
    setEpigraphDraft,
    updatePatch,
    runAction,
    refreshConfig,
    sendSummaryToChat,
  } = useFlightControl();

  return (
    <div className="studio-shell">
      <FaceplateHeader
        enabled={config.enabled}
        revision={config.revision}
        met={met}
        saving={saving}
        onToggleEnabled={() =>
          void updatePatch({ enabled: !config.enabled }, config.enabled ? 'BYPASS' : 'ONLINE')
        }
      />

      <main className="studio-canvas">
        <div className="studio-notice">{notice}</div>

        <PhaseSelectorGrid
          presets={presets}
          activePresetId={config.preset}
          activeCode={activePreset.code}
          highlighted={focusSection === 'phases'}
          saving={saving}
          onSelectPhase={(p) => void updatePatch({ preset: p.id, enabled: true }, p.english)}
        />

        <MedallionRow
          config={config}
          highlighted={focusSection === 'medallions'}
          saving={saving}
          onToggleChannel={(key) => void updatePatch({ [key]: !config[key] }, key)}
          onReplayBoot={() => void runAction('replay_boot', '重播 5 阶段序幕')}
        />

        <ScheduleAndDensityDeck
          config={config}
          presets={presets}
          scheduleHighlighted={focusSection === 'schedule'}
          saving={saving}
          onUpdateSchedule={(nextSchedule, label) =>
            void updatePatch({ schedule: nextSchedule }, label)
          }
          onUpdateDensity={(d) => void updatePatch({ density: d }, `密度:${d}`)}
          onToggleConstellation={() =>
            void updatePatch({ constellation: !config.constellation }, '轨道星座拓扑')
          }
          onTriggerShockwave={() => void runAction('test_shockwave', '触发冲击波')}
        />

        <EpigraphWorkshop
          activePreset={activePreset}
          epigraphDraft={epigraphDraft}
          highlighted={focusSection === 'epigraph'}
          saving={saving}
          onChangeDraft={setEpigraphDraft}
          onSave={() =>
            void updatePatch(
              { customEpigraphs: { [activePreset.id]: epigraphDraft } },
              '保存自定义启动词'
            )
          }
          onRestoreDefault={() => {
            setEpigraphDraft(activePreset.epigraph);
            void updatePatch({ customEpigraphs: { [activePreset.id]: '' } }, '恢复默认启动词');
          }}
        />
      </main>

      <TelemetryFooter
        status={status}
        highlighted={focusSection === 'status'}
        canMessage={canMessage}
        saving={saving}
        onRefresh={() => void refreshConfig()}
        onResetDefaults={() => void runAction('reset_defaults', '恢复默认设置')}
        onSendSummary={() => void sendSummaryToChat()}
      />
    </div>
  );
}
