import {
  DEFAULT_ASTRA_CONFIG,
  PRESETS,
  type AstraConfig,
  type PhasePreset,
} from '@ad-astra/design-tokens';
import {
  App as McpApp,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface RuntimeStatus {
  homeDir: string;
  configPath: string;
  deploySynced: boolean;
  overlayDistDir: string;
  asarPatched: boolean;
  antigravityVersion: string;
  updatedAt: string;
}

export interface StudioSnapshot {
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

export function useFlightControl() {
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

  const applySnapshot = useCallback((data: unknown) => {
    if (!data || typeof data !== 'object') return;
    const snap = data as Partial<StudioSnapshot>;
    if (snap.config) setConfig(snap.config);
    if (Array.isArray(snap.presets) && snap.presets.length > 0) setPresets(snap.presets);
    if (snap.runtimeStatus) setStatus(snap.runtimeStatus);
    if (typeof snap.focusSection === 'string') setFocusSection(snap.focusSection);
  }, []);

  useEffect(() => {
    const app = new McpApp({ name: 'Ad Astra Studio', version: '3.1.0' }, {});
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
  }, [applySnapshot]);

  const updatePatch = useCallback(
    async (patch: Record<string, unknown>, label: string) => {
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
    },
    [applySnapshot]
  );

  const runAction = useCallback(
    async (action: 'replay_boot' | 'test_shockwave' | 'reset_defaults', label: string) => {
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
    },
    [applySnapshot]
  );

  const refreshConfig = useCallback(async () => {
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
  }, [applySnapshot]);

  const sendSummaryToChat = useCallback(async () => {
    const app = appRef.current;
    if (!app || !canMessage) return;
    const text = [
      `[Ad Astra Studio Telemetry | rev #${config.revision}]`,
      `Engine: ${config.enabled ? 'ONLINE' : 'BYPASS'} | Phase: ${activePreset.name} (${activePreset.code})`,
      `Schedule: ${config.schedule.enabled ? `${config.schedule.dayStartHour}:00 ${config.schedule.dayPreset} / ${config.schedule.nightStartHour}:00 ${config.schedule.nightPreset}` : 'MANUAL'} | Density: ${config.density}`,
      `Track A ASAR: ${status.asarPatched ? 'Patched' : 'Not Patched'} (${status.antigravityVersion})`,
    ].join('\n');

    await app.sendMessage({
      role: 'user',
      content: [{ type: 'text', text }],
    });
    setNotice('TELEMETRY SENT TO CONVERSATION');
  }, [activePreset, canMessage, config, status]);

  return {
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
  };
}
