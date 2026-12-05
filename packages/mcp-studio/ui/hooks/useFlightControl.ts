import {
  DEFAULT_ASTRA_CONFIG,
  PRESETS,
  type AstraConfig,
  type PhasePreset,
  type StudioLocale,
} from '@ad-astra/design-tokens';
import {
  App as McpApp,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { STUDIO_STRINGS, type StudioStrings } from '../i18n/translations';

export interface RuntimeStatus {
  homeDir: string;
  configPath: string;
  deploySynced: boolean;
  overlayDistDir: string;
  asarPatched: boolean;
  antigravityVersion: string;
  studioVersion: string;
  updatedAt: string;
}

export interface StudioSnapshot {
  config: AstraConfig;
  presets: PhasePreset[];
  runtimeStatus: RuntimeStatus;
  focusSection?: string;
}

export interface UpdateCheckResult {
  status: 'up_to_date' | 'update_available' | 'error';
  currentVersion: string;
  latestVersion: string;
  latestCommitSha: string;
  latestCommitMessage: string;
  publishedAt: string;
  releaseUrl: string;
  repoUrl: string;
  checkedAt: string;
  errorCode?: 'NETWORK_ERROR' | 'RATE_LIMITED' | 'TIMEOUT';
  errorMessage?: string;
}

const DEFAULT_STATUS: RuntimeStatus = {
  homeDir: '~/.gemini/antigravity/ad-astra',
  configPath: '~/.gemini/antigravity/ad-astra/config.json',
  deploySynced: false,
  overlayDistDir: '',
  asarPatched: false,
  antigravityVersion: 'unknown',
  studioVersion: '4.3.6',
  updatedAt: '',
};

const REPO_FALLBACK_URL = 'https://github.com/Apollyonin/astra-theme-antigravity';

function mergePresets(remote?: readonly PhasePreset[]): PhasePreset[] {
  const base = PRESETS.map((p) => ({ ...p, palette: { ...p.palette } }));
  if (!remote || remote.length === 0) return base;
  const knownIds = new Set(base.map((p) => p.id));
  for (const item of remote) {
    if (item && !knownIds.has(item.id)) {
      base.push(item);
    }
  }
  return base;
}

function formatMet(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `T+${h}:${m}:${s}`;
}

export function useFlightControl() {
  const appRef = useRef<McpApp | null>(null);
  const connectedRef = useRef(false);
  const startTsRef = useRef<number>(Date.now());
  const copyTimerRef = useRef<number | null>(null);

  const [config, setConfig] = useState<AstraConfig>(DEFAULT_ASTRA_CONFIG);
  const [presets, setPresets] = useState<PhasePreset[]>([...PRESETS]);
  const [status, setStatus] = useState<RuntimeStatus>(DEFAULT_STATUS);
  const [focusSection, setFocusSection] = useState<string>('');
  const [canMessage, setCanMessage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [copiedRepo, setCopiedRepo] = useState(false);
  const [notice, setNotice] = useState<string>(STUDIO_STRINGS.zh.noticeInitializing);
  const [met, setMet] = useState('T+00:00:00');
  const [epigraphDraft, setEpigraphDraft] = useState('');

  const locale: StudioLocale = config.locale === 'en' ? 'en' : 'zh';
  const t: StudioStrings = STUDIO_STRINGS[locale];
  const stringsRef = useRef<StudioStrings>(t);
  stringsRef.current = t;

  const activePreset = useMemo(() => {
    let effectiveId = config.preset;
    if (config.schedule?.enabled) {
      const hour = new Date().getHours();
      const { dayStartHour, nightStartHour, dayPreset, nightPreset } = config.schedule;
      const isDay =
        dayStartHour <= nightStartHour
          ? hour >= dayStartHour && hour < nightStartHour
          : hour >= dayStartHour || hour < nightStartHour;
      effectiveId = isDay ? dayPreset : nightPreset;
    }
    return presets.find((p) => p.id === effectiveId) || presets[0];
  }, [presets, config.preset, config.schedule]);

  useEffect(() => {
    document.documentElement.setAttribute('data-astra-preset', activePreset.id);
    setEpigraphDraft(config.customEpigraphs?.[activePreset.id] ?? activePreset.epigraph);
  }, [activePreset, config.customEpigraphs]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setMet(formatMet(Date.now() - startTsRef.current));
    }, 1000);
    return () => {
      window.clearInterval(timer);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const applySnapshot = useCallback((data: unknown) => {
    if (!data || typeof data !== 'object') return;
    const snap = data as Partial<StudioSnapshot>;
    if (snap.config) setConfig(snap.config);
    if (Array.isArray(snap.presets) && snap.presets.length > 0) setPresets(mergePresets(snap.presets));
    if (snap.runtimeStatus) setStatus(snap.runtimeStatus);
    if (typeof snap.focusSection === 'string') setFocusSection(snap.focusSection);
  }, []);

  useEffect(() => {
    const app = new McpApp({ name: 'Ad Astra Studio', version: '4.3.6' }, {});
    appRef.current = app;

    app.ontoolinput = ({ arguments: args }) => {
      const argObj = args as { focusSection?: string } | undefined;
      if (argObj?.focusSection) setFocusSection(argObj.focusSection);
      setNotice(stringsRef.current.noticeSyncing);
    };

    app.ontoolresult = (result) => {
      applySnapshot(result.structuredContent);
      setNotice(stringsRef.current.noticeReadySynced);
    };

    app.onhostcontextchanged = (ctx) => {
      if (ctx.theme) applyDocumentTheme(ctx.theme);
      if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    };

    void (async () => {
      try {
        await app.connect();
        connectedRef.current = true;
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
        const nextLocale: StudioLocale =
          (res.structuredContent as Partial<StudioSnapshot> | undefined)?.config?.locale === 'en'
            ? 'en'
            : 'zh';
        setNotice(STUDIO_STRINGS[nextLocale].noticeLinkEstablished);
      } catch (err) {
        connectedRef.current = false;
        const msg = err instanceof Error ? err.message : 'Standalone';
        setNotice(`${stringsRef.current.noticePreviewMode}: ${msg}`);
      }
    })();
  }, [applySnapshot]);

  const updatePatch = useCallback(
    async (patch: Record<string, unknown>, label: string) => {
      const app = appRef.current;
      if (!app || !connectedRef.current) return;
      setSaving(true);
      setNotice(`${stringsRef.current.noticeWriting}: ${label}...`);
      try {
        const res = await app.callServerTool({
          name: 'ad_astra_update_config',
          arguments: patch,
        });
        applySnapshot(res.structuredContent);
        const nextLocale: StudioLocale =
          patch.locale === 'en' || patch.locale === 'zh'
            ? patch.locale
            : ((res.structuredContent as Partial<StudioSnapshot> | undefined)?.config?.locale === 'en'
                ? 'en'
                : 'zh');
        setNotice(`${STUDIO_STRINGS[nextLocale].noticeApplied} // ${label}`);
      } catch (err) {
        setNotice(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setSaving(false);
      }
    },
    [applySnapshot]
  );

  const setLocale = useCallback(
    async (nextLocale: StudioLocale) => {
      setConfig((prev) => ({ ...prev, locale: nextLocale }));
      const label = nextLocale === 'zh' ? '切换语言：中文' : 'Language: EN';
      setNotice(`${STUDIO_STRINGS[nextLocale].noticeApplied} // ${label}`);
      if (connectedRef.current) {
        await updatePatch({ locale: nextLocale }, label);
      }
    },
    [updatePatch]
  );

  const runAction = useCallback(
    async (action: 'replay_boot' | 'test_shockwave' | 'reset_defaults', label: string) => {
      const app = appRef.current;
      if (!app || !connectedRef.current) return;
      setSaving(true);
      setNotice(`${stringsRef.current.noticeExecuting}: ${label}...`);
      try {
        const res = await app.callServerTool({
          name: 'ad_astra_trigger_action',
          arguments: { action },
        });
        applySnapshot(res.structuredContent);
        setNotice(`${stringsRef.current.noticeDispatched} // ${label}`);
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
    if (!app || !connectedRef.current) return;
    setSaving(true);
    try {
      const res = await app.callServerTool({
        name: 'ad_astra_get_config',
        arguments: {},
      });
      applySnapshot(res.structuredContent);
      setNotice(stringsRef.current.noticeReloaded);
    } catch (err) {
      setNotice(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  }, [applySnapshot]);

  const checkUpdates = useCallback(async () => {
    const app = appRef.current;
    if (!app || !connectedRef.current) {
      setUpdateResult({
        status: 'error',
        currentVersion: status.studioVersion || '4.3.6',
        latestVersion: status.studioVersion || '4.3.6',
        latestCommitSha: '',
        latestCommitMessage: '',
        publishedAt: '',
        releaseUrl: REPO_FALLBACK_URL,
        repoUrl: REPO_FALLBACK_URL,
        checkedAt: new Date().toISOString(),
        errorCode: 'NETWORK_ERROR',
        errorMessage: stringsRef.current.noticeLocalOnlyUpdate,
      });
      setNotice(stringsRef.current.noticeLocalOnlyUpdate);
      return;
    }

    setCheckingUpdate(true);
    setNotice(stringsRef.current.noticeCheckingUpdates);
    try {
      const res = await app.callServerTool({
        name: 'ad_astra_check_updates',
        arguments: {},
      });
      const parsed = res.structuredContent as UpdateCheckResult | undefined;
      if (parsed && typeof parsed === 'object') {
        setUpdateResult(parsed);
        if (parsed.status === 'up_to_date') {
          setNotice(`${stringsRef.current.noticeUpToDate} (v${parsed.latestVersion})`);
        } else if (parsed.status === 'update_available') {
          setNotice(
            `${stringsRef.current.noticeUpdateAvailable}: v${parsed.latestVersion}${parsed.latestCommitSha ? ` (${parsed.latestCommitSha})` : ''}`
          );
        } else {
          setNotice(
            `${stringsRef.current.noticeUpdateFailed}: ${parsed.errorMessage || parsed.errorCode || 'UNKNOWN'}`
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setUpdateResult({
        status: 'error',
        currentVersion: status.studioVersion || '4.3.6',
        latestVersion: status.studioVersion || '4.3.6',
        latestCommitSha: '',
        latestCommitMessage: '',
        publishedAt: '',
        releaseUrl: REPO_FALLBACK_URL,
        repoUrl: REPO_FALLBACK_URL,
        checkedAt: new Date().toISOString(),
        errorCode: 'NETWORK_ERROR',
        errorMessage: msg,
      });
      setNotice(`${stringsRef.current.noticeUpdateFailed}: ${msg}`);
    } finally {
      setCheckingUpdate(false);
    }
  }, [status.studioVersion]);

  const copyRepoUrl = useCallback(async () => {
    const url = updateResult?.releaseUrl || updateResult?.repoUrl || REPO_FALLBACK_URL;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
    } catch {
      // Ignore clipboard failures in restricted webviews
    }
    setCopiedRepo(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedRepo(false);
    }, 1800);
  }, [updateResult]);

  const sendSummaryToChat = useCallback(async () => {
    const app = appRef.current;
    if (!app || !canMessage) return;
    const text = [
      `[${stringsRef.current.summaryHeader} | rev #${config.revision}]`,
      `Engine: ${config.enabled ? 'ONLINE' : 'BYPASS'} | Phase: ${activePreset.name} (${activePreset.code}) | Locale: ${locale.toUpperCase()}`,
      `Schedule: ${config.schedule.enabled ? `${config.schedule.dayStartHour}:00 ${config.schedule.dayPreset} / ${config.schedule.nightStartHour}:00 ${config.schedule.nightPreset}` : 'MANUAL'} | Density: ${config.density}`,
      `Track A ASAR: ${status.asarPatched ? 'Patched' : 'Not Patched'} (${status.antigravityVersion}) | Studio: v${status.studioVersion}`,
    ].join('\n');

    await app.sendMessage({
      role: 'user',
      content: [{ type: 'text', text }],
    });
    setNotice(stringsRef.current.noticeSummarySent);
  }, [activePreset, canMessage, config, locale, status]);

  return {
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
    copiedRepo,
    notice,
    met,
    epigraphDraft,
    setEpigraphDraft,
    setLocale,
    updatePatch,
    runAction,
    refreshConfig,
    checkUpdates,
    copyRepoUrl,
    sendSummaryToChat,
  };
}
