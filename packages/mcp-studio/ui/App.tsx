import {
  buildTriStripe,
  DEFAULT_ASTRA_CONFIG,
  PRESETS,
  type AstraConfig,
  type DensityId,
  type PhaseId,
  type PhasePreset,
} from '@ad-astra/design-tokens';
import {
  App as McpApp,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { useEffect, useMemo, useRef, useState } from 'react';

interface RuntimeStatus {
  homeDir: string;
  configPath: string;
  deploySynced: boolean;
  overlayDistDir: string;
  asarPatched: boolean;
  antigravityVersion: string;
  updatedAt: string;
}

interface StudioSnapshot {
  config: AstraConfig;
  presets: PhasePreset[];
  runtimeStatus: RuntimeStatus;
  focusSection?: string;
}

const DEFAULT_STATUS: RuntimeStatus = {
  homeDir: '~/.gemini/antigravity/ad-astra',
  configPath: '~/.gemini/antigravity/ad-astra/config.json',
  deploySynced: false,
  overlayDistDir: '',
  asarPatched: false,
  antigravityVersion: 'unknown',
  updatedAt: '',
};

function formatMet(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `T+${h}:${m}:${s}`;
}

export function App() {
  const appRef = useRef<McpApp | null>(null);
  const startTsRef = useRef<number>(Date.now());

  const [config, setConfig] = useState<AstraConfig>(DEFAULT_ASTRA_CONFIG);
  const [presets, setPresets] = useState<PhasePreset[]>([...PRESETS]);
  const [status, setStatus] = useState<RuntimeStatus>(DEFAULT_STATUS);
  const [focusSection, setFocusSection] = useState<string>('');
  const [canMessage, setCanMessage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('MCP STUDIO // INITIALIZING');
  const [met, setMet] = useState('T+00:00:00');
  const [epigraphDraft, setEpigraphDraft] = useState('');

  const activePreset = useMemo(() => {
    return presets.find((p) => p.id === config.preset) || presets[0];
  }, [presets, config.preset]);

  useEffect(() => {
    document.documentElement.setAttribute('data-astra-preset', activePreset.id);
    setEpigraphDraft(config.customEpigraphs?.[activePreset.id] ?? activePreset.epigraph);
  }, [activePreset, config.customEpigraphs]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setMet(formatMet(Date.now() - startTsRef.current));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const applySnapshot = (data: unknown) => {
    if (!data || typeof data !== 'object') return;
    const snap = data as Partial<StudioSnapshot>;
    if (snap.config) setConfig(snap.config);
    if (Array.isArray(snap.presets) && snap.presets.length > 0) setPresets(snap.presets);
    if (snap.runtimeStatus) setStatus(snap.runtimeStatus);
    if (typeof snap.focusSection === 'string') setFocusSection(snap.focusSection);
  };

  useEffect(() => {
    const app = new McpApp({ name: 'Ad Astra Studio', version: '3.0.0' }, {});
    appRef.current = app;

    app.ontoolinput = ({ arguments: args }) => {
      const argObj = args as { focusSection?: string } | undefined;
      if (argObj?.focusSection) setFocusSection(argObj.focusSection);
      setNotice('SYNCING FLIGHT CONTROL DATA...');
    };

    app.ontoolresult = (result) => {
      applySnapshot(result.structuredContent);
      setNotice('STUDIO READY // SYNCED');
    };

    app.onhostcontextchanged = (ctx) => {
      if (ctx.theme) applyDocumentTheme(ctx.theme);
      if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    };

    void (async () => {
      try {
        await app.connect();
        const ctx = app.getHostContext();
        if (ctx?.theme) applyDocumentTheme(ctx.theme);
        if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

        const caps = app.getHostCapabilities();
        setCanMessage(Boolean(caps?.message));

        const res = await app.callServerTool({
          name: 'ad_astra_get_config',
          arguments: {},
        });
        applySnapshot(res.structuredContent);
        setNotice('LINK ESTABLISHED // READY');
      } catch (err) {
        setNotice(
          `BRIDGE NOTICE: ${err instanceof Error ? err.message : 'Standalone preview mode'}`
        );
      }
    })();
  }, []);

  const updatePatch = async (patch: Record<string, unknown>, label: string) => {
    const app = appRef.current;
    if (!app) return;
    setSaving(true);
    setNotice(`WRITING: ${label}...`);
    try {
      const res = await app.callServerTool({
        name: 'ad_astra_update_config',
        arguments: patch,
      });
      applySnapshot(res.structuredContent);
      setNotice(`APPLIED // ${label}`);
    } catch (err) {
      setNotice(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (
    action: 'replay_boot' | 'test_shockwave' | 'reset_defaults',
    label: string
  ) => {
    const app = appRef.current;
    if (!app) return;
    setSaving(true);
    setNotice(`EXECUTING: ${label}...`);
    try {
      const res = await app.callServerTool({
        name: 'ad_astra_trigger_action',
        arguments: { action },
      });
      applySnapshot(res.structuredContent);
      setNotice(`DISPATCHED // ${label}`);
    } catch (err) {
      setNotice(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const refreshConfig = async () => {
    const app = appRef.current;
    if (!app) return;
    setSaving(true);
    try {
      const res = await app.callServerTool({
        name: 'ad_astra_get_config',
        arguments: {},
      });
      applySnapshot(res.structuredContent);
      setNotice('RELOADED CONFIG.JSON');
    } catch (err) {
      setNotice(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const sendSummaryToChat = async () => {
    const app = appRef.current;
    if (!app || !canMessage) return;
    const text = [
      `[Ad Astra Studio Telemetry | rev #${config.revision}]`,
      `Engine: ${config.enabled ? 'ONLINE' : 'BYPASS'} | Phase: ${activePreset.name} (${activePreset.code})`,
      `Schedule: ${config.schedule.enabled ? `${config.schedule.dayStartHour}:00 ${config.schedule.dayPreset} / ${config.schedule.nightStartHour}:00 ${config.schedule.nightPreset}` : 'OFF'} | Density: ${config.density}`,
      `Track A ASAR: ${status.asarPatched ? 'Patched' : 'Not Patched'} (${status.antigravityVersion})`,
    ].join('\n');

    await app.sendMessage({
      role: 'user',
      content: [{ type: 'text', text }],
    });
    setNotice('TELEMETRY SENT TO CONVERSATION');
  };

  return (
    <div className="studio-shell">
      <header className="studio-header">
        <svg className="studio-header-bg" viewBox="0 0 180 180" fill="none" aria-hidden="true">
          <circle cx="90" cy="90" r="78" stroke="currentColor" strokeWidth="1" />
          <circle cx="90" cy="90" r="56" stroke="currentColor" strokeWidth="1" strokeDasharray="4 5" />
          <circle cx="90" cy="90" r="34" stroke="currentColor" strokeWidth="1" />
        </svg>

        <div className="studio-brand">
          <div className="studio-emblem" aria-hidden="true">
            <svg viewBox="0 0 40 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 18c-3.3 0-6-2.7-6-6s2.7-6 6-6c4.2 0 7.2 4.2 10 6 2.8 1.8 5.8 6 10 6 3.3 0 6-2.7 6-6s-2.7-6-6-6c-4.2 0-7.2 4.2-10 6-2.8 1.8-5.8 6-10 6z" />
              <line x1="7.5" y1="12" x2="12.5" y2="12" strokeWidth="1.6" />
              <line x1="10" y1="9.5" x2="10" y2="14.5" strokeWidth="1.6" />
              <line x1="27.5" y1="12" x2="32.5" y2="12" strokeWidth="1.6" />
            </svg>
          </div>
          <div>
            <div className="studio-kicker">RHINE LAB // FLIGHT CONTROL STUDIO</div>
            <div className="studio-title">Ad Astra</div>
            <div className="studio-meta">
              LONE TRAIL // {met} // REV #{config.revision}
            </div>
          </div>
        </div>

        <div className="studio-header-actions">
          <button
            type="button"
            className={`rams-switch ${config.enabled ? 'on' : ''}`}
            disabled={saving}
            onClick={() => void updatePatch({ enabled: !config.enabled }, config.enabled ? 'BYPASS' : 'ONLINE')}
          >
            <span className="led" />
            <span>{config.enabled ? 'ONLINE' : 'BYPASS'}</span>
          </button>
        </div>
      </header>
      <div className="studio-stripe" />

      <main className="studio-body">
        <div className="toast-bar">{notice}</div>

        {/* 1. Four-Phase Orbital Selector */}
        <section className={`studio-section ${focusSection === 'phases' ? 'highlight' : ''}`}>
          <div className="sec-head">
            <span className="sec-title">ORBITAL PHASE // 四阶段孤星视角</span>
            <span className="sec-badge">{activePreset.code}</span>
          </div>
          <div className="phase-grid">
            {presets.map((p) => {
              const tri = buildTriStripe(p.palette.accent, p.palette.ochre, p.palette.teal, '90deg');
              const isActive = config.preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`phase-card ${isActive ? 'active' : ''}`}
                  disabled={saving}
                  onClick={() => void updatePatch({ preset: p.id, enabled: true }, p.english)}
                >
                  <div
                    className="phase-swatch"
                    style={{ background: p.palette.bg, color: p.palette.ink }}
                  >
                    <div className="phase-swatch-stripe" style={{ background: tri }} />
                    <div className="phase-swatch-bar" style={{ background: p.palette.ink }} />
                  </div>
                  <div className="phase-code">
                    {p.english} · {p.polarity.toUpperCase()}
                  </div>
                  <div className="phase-name">{p.name}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Medallion Subsystems */}
        <section className={`studio-section ${focusSection === 'medallions' ? 'highlight' : ''}`}>
          <div className="sec-head">
            <span className="sec-title">MEDALLION SUBSYSTEMS // 航电子系统开关</span>
            <span className="sec-badge">4 CHANNELS</span>
          </div>
          <div className="medallion-grid">
            <button
              type="button"
              className={`medallion-btn ${config.motion ? 'active' : ''}`}
              disabled={saving}
              onClick={() => void updatePatch({ motion: !config.motion }, '星图动效')}
            >
              <span className="medallion-disc">✦</span>
              <span className="medallion-lbl">星图动效</span>
            </button>
            <button
              type="button"
              className={`medallion-btn ${config.bootOnStart ? 'active' : ''}`}
              disabled={saving}
              onClick={() => void updatePatch({ bootOnStart: !config.bootOnStart }, '序幕动画')}
            >
              <span className="medallion-disc">◎</span>
              <span className="medallion-lbl">序幕动画</span>
            </button>
            <button
              type="button"
              className={`medallion-btn ${config.sound ? 'active' : ''}`}
              disabled={saving}
              onClick={() => void updatePatch({ sound: !config.sound }, '机械微音')}
            >
              <span className="medallion-disc">♪</span>
              <span className="medallion-lbl">机械微音</span>
            </button>
            <button
              type="button"
              className="medallion-btn"
              disabled={saving}
              onClick={() => void runAction('replay_boot', '重播 5 阶段序幕')}
            >
              <span className="medallion-disc">▶</span>
              <span className="medallion-lbl">重播序幕</span>
            </button>
          </div>
        </section>

        {/* 3. Schedule + Layout & Constellation */}
        <div className="studio-two-col">
          <section className={`studio-section ${focusSection === 'schedule' ? 'highlight' : ''}`}>
            <div className="sec-head">
              <span className="sec-title">CIRCADIAN SCHEDULE // 昼夜自动日程</span>
              <span className="sec-badge">{config.schedule.enabled ? 'AUTO' : 'MANUAL'}</span>
            </div>

            <div className="control-row">
              <div>
                <div className="ctrl-label">按本地时间自动切换阶段</div>
                <div className="ctrl-sub">日间 {config.schedule.dayStartHour}:00 ↔ 夜间 {config.schedule.nightStartHour}:00</div>
              </div>
              <button
                type="button"
                className={`astra-btn ${config.schedule.enabled ? 'primary' : ''}`}
                disabled={saving}
                onClick={() =>
                  void updatePatch(
                    { schedule: { ...config.schedule, enabled: !config.schedule.enabled } },
                    '日程切换'
                  )
                }
              >
                {config.schedule.enabled ? '已启用 AUTO' : '已关闭 MANUAL'}
              </button>
            </div>

            <div className="control-row">
              <span className="ctrl-label">日间阶段 & 起始整点</span>
              <div className="btn-row">
                <select
                  className="astra-select"
                  value={config.schedule.dayPreset}
                  disabled={saving}
                  onChange={(e) =>
                    void updatePatch(
                      { schedule: { ...config.schedule, dayPreset: e.target.value as PhaseId } },
                      '日间阶段'
                    )
                  }
                >
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>{p.short}</option>
                  ))}
                </select>
                <input
                  className="astra-input"
                  type="number"
                  min={0}
                  max={23}
                  style={{ width: 62 }}
                  value={config.schedule.dayStartHour}
                  onChange={(e) => {
                    const hr = Math.max(0, Math.min(23, Number(e.target.value) || 0));
                    void updatePatch(
                      { schedule: { ...config.schedule, dayStartHour: hr } },
                      '日间起始小时'
                    );
                  }}
                />
              </div>
            </div>

            <div className="control-row">
              <span className="ctrl-label">夜间阶段 & 起始整点</span>
              <div className="btn-row">
                <select
                  className="astra-select"
                  value={config.schedule.nightPreset}
                  disabled={saving}
                  onChange={(e) =>
                    void updatePatch(
                      { schedule: { ...config.schedule, nightPreset: e.target.value as PhaseId } },
                      '夜间阶段'
                    )
                  }
                >
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>{p.short}</option>
                  ))}
                </select>
                <input
                  className="astra-input"
                  type="number"
                  min={0}
                  max={23}
                  style={{ width: 62 }}
                  value={config.schedule.nightStartHour}
                  onChange={(e) => {
                    const hr = Math.max(0, Math.min(23, Number(e.target.value) || 0));
                    void updatePatch(
                      { schedule: { ...config.schedule, nightStartHour: hr } },
                      '夜间起始小时'
                    );
                  }}
                />
              </div>
            </div>
          </section>

          <section className="studio-section">
            <div className="sec-head">
              <span className="sec-title">SPATIAL DENSITY & CONSTELLATION</span>
              <span className="sec-badge">{config.density.toUpperCase()}</span>
            </div>

            <div className="control-row">
              <div>
                <div className="ctrl-label">界面间距密度</div>
                <div className="ctrl-sub">作用于聊天流、卡片与侧栏行距</div>
              </div>
              <div className="seg-group">
                {(['compact', 'standard', 'spacious'] as DensityId[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`seg-btn ${config.density === d ? 'active' : ''}`}
                    disabled={saving}
                    onClick={() => void updatePatch({ density: d }, `密度:${d}`)}
                  >
                    {d === 'compact' ? '紧凑' : d === 'standard' ? '标准' : '宽松'}
                  </button>
                ))}
              </div>
            </div>

            <div className="control-row">
              <div>
                <div className="ctrl-label">空会话轨道星座拓扑</div>
                <div className="ctrl-sub">悬停节点实时显示星历坐标读数</div>
              </div>
              <button
                type="button"
                className={`astra-btn ${config.constellation ? 'primary' : ''}`}
                disabled={saving}
                onClick={() =>
                  void updatePatch({ constellation: !config.constellation }, '轨道星座拓扑')
                }
              >
                {config.constellation ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="control-row">
              <span className="ctrl-label">冲击波转场校验</span>
              <button
                type="button"
                className="astra-btn"
                disabled={saving}
                onClick={() => void runAction('test_shockwave', '发射冲击波')}
              >
                ◎ 触发同心圆冲击波
              </button>
            </div>
          </section>
        </div>

        {/* 4. Custom Epigraph Workshop */}
        <section className={`studio-section ${focusSection === 'epigraph' ? 'highlight' : ''}`}>
          <div className="sec-head">
            <span className="sec-title">CUSTOM EPIGRAPH // 自定义启动词 ({activePreset.short})</span>
            <span className="sec-badge">{activePreset.id}</span>
          </div>
          <textarea
            className="astra-textarea"
            value={epigraphDraft}
            onChange={(e) => setEpigraphDraft(e.target.value)}
            placeholder={activePreset.epigraph}
          />
          <div className="btn-row" style={{ marginTop: 8 }}>
            <button
              type="button"
              className="astra-btn primary"
              disabled={saving}
              onClick={() =>
                void updatePatch(
                  { customEpigraphs: { [activePreset.id]: epigraphDraft } },
                  '保存自定义启动词'
                )
              }
            >
              保存至当前阶段
            </button>
            <button
              type="button"
              className="astra-btn"
              disabled={saving}
              onClick={() => {
                setEpigraphDraft(activePreset.epigraph);
                void updatePatch({ customEpigraphs: { [activePreset.id]: '' } }, '恢复默认启动词');
              }}
            >
              恢复阶段默认启词
            </button>
          </div>
        </section>

        {/* 5. Telemetry Status & Actions */}
        <section className={`studio-section ${focusSection === 'status' ? 'highlight' : ''}`}>
          <div className="sec-head">
            <span className="sec-title">TRACK A ↔ TRACK B TELEMETRY // 无守护同步状态</span>
            <span className="sec-badge">{status.asarPatched ? 'ASAR LINKED' : 'ASAR UNPATCHED'}</span>
          </div>

          <div className="status-grid">
            <div className="status-item">
              <div className="status-k">ANTIGRAVITY VERSION</div>
              <div className="status-v">{status.antigravityVersion}</div>
            </div>
            <div className="status-item">
              <div className="status-k">OVERLAY ASSETS</div>
              <div className="status-v">{status.deploySynced ? 'SYNCED' : 'NOT SYNCED'}</div>
            </div>
            <div className="status-item">
              <div className="status-k">CONFIG.JSON</div>
              <div className="status-v">{status.configPath}</div>
            </div>
          </div>

          <div className="btn-row" style={{ marginTop: 10 }}>
            <button type="button" className="astra-btn" disabled={saving} onClick={() => void refreshConfig()}>
              ↻ 刷新配置
            </button>
            <button
              type="button"
              className="astra-btn"
              disabled={saving}
              onClick={() => void runAction('reset_defaults', '恢复出厂默认设置')}
            >
              ↺ 恢复默认设置
            </button>
            {canMessage && (
              <button
                type="button"
                className="astra-btn primary"
                disabled={saving}
                onClick={() => void sendSummaryToChat()}
              >
                ↗ 发送状态摘要到当前对话
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
