import {
  DEFAULT_ASTRA_CONFIG,
  PRESETS,
  type AstraConfig,
  type PhasePreset,
  type StudioLocale,
  type UpdateChannel,
} from '@ad-astra/design-tokens';
import {
  App as McpApp,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { STUDIO_STRINGS, type StudioStrings } from '../i18n/translations';

export interface CompanionPluginStatus {
  id: 'agy-capsule' | 'antigravity-pulse' | 'obsidian-prism';
  name: string;
  installed: boolean;
  active?: boolean;
  version: string;
  repoUrl: string;
  releaseUrl: string;
  supportsNativeApi?: boolean;
  recommendedMinVersion?: string;
}

export interface InjectAsarResult {
  state: string;
  message: string;
}

export interface RuntimeStatus {
  autoInjectState?: string;
  homeDir: string;
  configPath: string;
  deploySynced: boolean;
  overlayDistDir: string;
  asarPatched: boolean;
  asarReadOnly?: boolean;
  antigravityVersion: string;
  studioVersion: string;
  updatedAt: string;
  companions?: CompanionPluginStatus[];
}

export interface StudioSnapshot {
  config: AstraConfig;
  presets: PhasePreset[];
  runtimeStatus: RuntimeStatus;
  focusSection?: string;
}

export interface UpdateCheckResult {
  status: 'up_to_date' | 'update_available' | 'error';
  channel?: UpdateChannel;
  currentVersion: string;
  latestVersion: string;
  releaseTag?: string;
  isPrerelease?: boolean;
  latestCommitSha: string;
  latestCommitMessage: string;
  publishedAt: string;
  releaseUrl: string;
  repoUrl: string;
  checkedAt: string;
  bundleAssetName?: string;
  bundleAssetUrl?: string;
  bundleAssetSize?: number;
  manifestAssetUrl?: string;
  canDirectInstall?: boolean;
  mandatory?: boolean;
  minSupportedVersion?: string;
  mandatoryReason?: string;
  errorCode?: 'NETWORK_ERROR' | 'RATE_LIMITED' | 'TIMEOUT';
  errorMessage?: string;
}

export interface DataPackInstallItemResult {
  id: 'agy-capsule' | 'antigravity-pulse';
  name: string;
  ok: boolean;
  version: string;
  sourceUrl: string;
  message: string;
}

export interface DataPackInstallResult {
  ok: boolean;
  adapted: boolean;
  restartRequired: boolean;
  capsule: DataPackInstallItemResult;
  dashboard: DataPackInstallItemResult;
  snapshot?: StudioSnapshot;
  message: string;
}

export interface InstallUpdateResult {
  ok: boolean;
  previousVersion: string;
  installedVersion: string;
  overlayUpdated: boolean;
  pluginUpdated: boolean;
  asarPatched: boolean;
  needsAsarPatch: boolean;
  restartRequired: boolean;
  backupDir: string;
  releaseUrl: string;
  message: string;
  errorCode?:
    | 'NO_BUNDLE_ASSET'
    | 'UNTRUSTED_URL'
    | 'DOWNLOAD_FAILED'
    | 'CHECKSUM_MISMATCH'
    | 'INVALID_BUNDLE'
    | 'WRITE_FAILED';
  errorMessage?: string;
}

export const STUDIO_UI_VERSION = '1.3.2.3';

const DEFAULT_STATUS: RuntimeStatus = {
  homeDir: '~/.gemini/antigravity/ad-astra',
  configPath: '~/.gemini/antigravity/ad-astra/config.json',
  deploySynced: false,
  overlayDistDir: '',
  asarPatched: false,
  asarReadOnly: false,
  antigravityVersion: 'unknown',
  studioVersion: STUDIO_UI_VERSION,
  updatedAt: '',
};

const REPO_FALLBACK_URL = 'https://github.com/Apollyonin/astra-theme-antigravity';

function extractToolErrorText(res: unknown): string {
  if (!res || typeof res !== 'object') return '';
  const obj = res as { content?: Array<{ type?: string; text?: string }> };
  if (!Array.isArray(obj.content)) return '';
  return obj.content
    .map((item) => (item && typeof item.text === 'string' ? item.text : ''))
    .filter(Boolean)
    .join(' ')
    .trim();
}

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

export function useFlightControl() {
  const appRef = useRef<McpApp | null>(null);
  const connectedRef = useRef(false);
  const manualCheck = useRef(false);
  const copyTimerRef = useRef<number | null>(null);

  const [config, setConfig] = useState<AstraConfig>(DEFAULT_ASTRA_CONFIG);
  const [presets, setPresets] = useState<PhasePreset[]>([...PRESETS]);
  const [status, setStatus] = useState<RuntimeStatus>(DEFAULT_STATUS);
  const [focusSection, setFocusSection] = useState<string>('');
  const [canMessage, setCanMessage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [injectingAsar, setInjectingAsar] = useState(false);
  const [injectFeedback, setInjectFeedback] = useState<InjectAsarResult | null>(null);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [installResult, setInstallResult] = useState<InstallUpdateResult | null>(null);
  const [installingDataPack, setInstallingDataPack] = useState(false);
  const [dataPackResult, setDataPackResult] = useState<DataPackInstallResult | null>(null);
  const [copiedRepo, setCopiedRepo] = useState(false);
  const [notice, setNotice] = useState<string>(STUDIO_STRINGS.zh.noticeInitializing);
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
    document.documentElement.setAttribute('data-astra-motion', config.motion ? 'on' : 'off');
  }, [config.motion]);

  useEffect(() => {
    return () => {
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
    const app = new McpApp({ name: 'Ad Astra Studio', version: STUDIO_UI_VERSION }, {});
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
        const snap = res.structuredContent as Partial<StudioSnapshot> | undefined;
        applySnapshot(snap);
        const nextLocale: StudioLocale = snap?.config?.locale === 'en' ? 'en' : 'zh';
        const serverVer = snap?.runtimeStatus?.studioVersion;
        if (serverVer && serverVer !== DEFAULT_STATUS.studioVersion) {
          setNotice(STUDIO_STRINGS[nextLocale].noticeServerRestartRequired);
        } else {
          setNotice(STUDIO_STRINGS[nextLocale].noticeLinkEstablished);
        }

        const startupChannel: UpdateChannel = snap?.config?.updateChannel === 'beta' ? 'beta' : 'stable';
        void app
          .callServerTool({
            name: 'ad_astra_check_updates',
            arguments: { channel: startupChannel },
          })
          .then((updRes) => {
            const parsed = updRes.structuredContent as UpdateCheckResult | undefined;
            if (!parsed || typeof parsed !== 'object') return;
            const normalized: UpdateCheckResult = {
              ...parsed,
              channel: parsed.channel ?? startupChannel,
            };
            if (!manualCheck.current && normalized.status === 'update_available') {
              setUpdateResult(normalized);
              if (normalized.mandatory) {
                const s = stringsRef.current;
                const chText =
                  normalized.channel === 'beta' ? s.updateChannelBeta : s.updateChannelStable;
                const verText = normalized.releaseTag || `v${normalized.latestVersion}`;
                setNotice(`${chText} · ${s.noticeMandatoryUpdate}: ${verText}`);
              }
            }
          })
          .catch(() => {
            // Silent background update check failure
          });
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
        const toolErr = res.isError ? extractToolErrorText(res) : '';
        if (res.isError || !res.structuredContent) {
          if (/unrecognized|invalid config patch|additional/i.test(toolErr)) {
            setNotice(stringsRef.current.noticeServerRestartRequired);
          } else {
            setNotice(`ERROR: ${toolErr || 'Server rejected config update'}`);
          }
          return;
        }
        applySnapshot(res.structuredContent);
        const nextLocale: StudioLocale =
          patch.locale === 'en' || patch.locale === 'zh'
            ? patch.locale
            : ((res.structuredContent as Partial<StudioSnapshot> | undefined)?.config?.locale === 'en'
                ? 'en'
                : 'zh');
        const snap = res.structuredContent as Partial<StudioSnapshot>;
        if (snap.runtimeStatus?.studioVersion && snap.runtimeStatus.studioVersion !== DEFAULT_STATUS.studioVersion) {
          setNotice(STUDIO_STRINGS[nextLocale].noticeServerRestartRequired);
        } else {
          setNotice(`${STUDIO_STRINGS[nextLocale].noticeApplied} // ${label}`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/unrecognized|invalid config patch|additional/i.test(msg)) {
          setNotice(stringsRef.current.noticeServerRestartRequired);
        } else {
          setNotice(`ERROR: ${msg}`);
        }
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
        if (res.isError || !res.structuredContent) {
          const toolErr = extractToolErrorText(res);
          setNotice(`ERROR: ${toolErr || 'Action failed'}`);
          return;
        }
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

  const injectAsar = useCallback(async (force = false): Promise<InjectAsarResult> => {
    const app = appRef.current;
    setInjectingAsar(true);
    setInjectFeedback(null);
    try {
      if (!app || !connectedRef.current) throw new Error(stringsRef.current.noticePreviewMode);
      const response = await app.callServerTool({
        name: 'ad_astra_ensure_auto_inject',
        arguments: { force: Boolean(force) },
      });
      const data = response.structuredContent;
      if (typeof data?.state !== 'string' || typeof data.message !== 'string') {
        const first = response.content?.[0];
        throw new Error(first?.type === 'text' ? first.text : stringsRef.current.noticeServerRestartRequired);
      }
      const result = { state: data.state, message: data.message };
      setInjectFeedback(result);
      try {
        const snapshot = await app.callServerTool({ name: 'ad_astra_get_config', arguments: {} });
        if (!snapshot.structuredContent) throw new Error(stringsRef.current.noticeServerRestartRequired);
        applySnapshot(snapshot.structuredContent);
      } catch (err) {
        setNotice(String(err));
      }
      return result;
    } catch (err) {
      const result = { state: 'error', message: err instanceof Error ? err.message : String(err) };
      setInjectFeedback(result);
      return result;
    } finally {
      setInjectingAsar(false);
    }
  }, [applySnapshot]);

  const updateChannel: UpdateChannel = config.updateChannel === 'beta' ? 'beta' : 'stable';

  const checkUpdates = useCallback(
    async (channelOverride?: UpdateChannel) => {
      const targetChannel: UpdateChannel = channelOverride ?? updateChannel;
      const chLabel =
        targetChannel === 'beta'
          ? stringsRef.current.updateChannelBeta
          : stringsRef.current.updateChannelStable;
      const app = appRef.current;
      if (!app || !connectedRef.current) {
        setUpdateResult({
          status: 'error',
          channel: targetChannel,
          currentVersion: status.studioVersion || STUDIO_UI_VERSION,
          latestVersion: status.studioVersion || STUDIO_UI_VERSION,
          latestCommitSha: '',
          latestCommitMessage: '',
          publishedAt: '',
          releaseUrl: REPO_FALLBACK_URL,
          repoUrl: REPO_FALLBACK_URL,
          checkedAt: new Date().toISOString(),
          errorCode: 'NETWORK_ERROR',
          errorMessage: stringsRef.current.noticeLocalOnlyUpdate,
        });
        setNotice(`${chLabel} · ${stringsRef.current.noticeLocalOnlyUpdate}`);
        return;
      }

      manualCheck.current = true;
      setCheckingUpdate(true);
      setInstallResult(null);
      setNotice(`${chLabel} · ${stringsRef.current.noticeCheckingUpdates}`);
      try {
        const res = await app.callServerTool({
          name: 'ad_astra_check_updates',
          arguments: { channel: targetChannel },
        });
        const parsed = res.structuredContent as UpdateCheckResult | undefined;
        if (parsed && typeof parsed === 'object') {
          const resultNormalized: UpdateCheckResult = {
            ...parsed,
            channel: parsed.channel ?? targetChannel,
          };
          const parsedChLabel =
            resultNormalized.channel === 'beta'
              ? stringsRef.current.updateChannelBeta
              : stringsRef.current.updateChannelStable;
          const verLabel = resultNormalized.releaseTag || `v${resultNormalized.latestVersion}`;
          setUpdateResult(resultNormalized);
          if (resultNormalized.status === 'up_to_date') {
            setNotice(`${parsedChLabel} · ${stringsRef.current.noticeUpToDate} (${verLabel})`);
          } else if (resultNormalized.status === 'update_available') {
            const statusLabel = resultNormalized.mandatory
              ? stringsRef.current.noticeMandatoryUpdate
              : stringsRef.current.noticeUpdateAvailable;
            setNotice(
              `${parsedChLabel} · ${statusLabel}: ${verLabel}${resultNormalized.latestCommitSha ? ` (${resultNormalized.latestCommitSha})` : ''}`
            );
          } else {
            setNotice(
              `${parsedChLabel} · ${stringsRef.current.noticeUpdateFailed}: ${resultNormalized.errorMessage || resultNormalized.errorCode || 'UNKNOWN'}`
            );
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setUpdateResult({
          status: 'error',
          channel: targetChannel,
          currentVersion: status.studioVersion || STUDIO_UI_VERSION,
          latestVersion: status.studioVersion || STUDIO_UI_VERSION,
          latestCommitSha: '',
          latestCommitMessage: '',
          publishedAt: '',
          releaseUrl: REPO_FALLBACK_URL,
          repoUrl: REPO_FALLBACK_URL,
          checkedAt: new Date().toISOString(),
          errorCode: 'NETWORK_ERROR',
          errorMessage: msg,
        });
        setNotice(`${chLabel} · ${stringsRef.current.noticeUpdateFailed}: ${msg}`);
      } finally {
        setCheckingUpdate(false);
      }
    },
    [status.studioVersion, updateChannel]
  );

  const setUpdateChannel = useCallback(
    async (nextChannel: UpdateChannel) => {
      setConfig((prev) => ({ ...prev, updateChannel: nextChannel }));
      setUpdateResult(null);
      setInstallResult(null);
      const chLabel =
        nextChannel === 'beta'
          ? stringsRef.current.updateChannelBeta
          : stringsRef.current.updateChannelStable;
      const label = `${stringsRef.current.noticeUpdateChannelLabel}: ${chLabel}`;
      if (connectedRef.current) {
        await updatePatch({ updateChannel: nextChannel }, label);
        await checkUpdates(nextChannel);
      } else {
        setNotice(`${stringsRef.current.noticeApplied} // ${label}`);
      }
    },
    [checkUpdates, updatePatch]
  );

  const installBusy = useRef(false);
  const installUpdate = useCallback(async () => {
    if (installBusy.current || updateResult?.status !== 'update_available') return;
    const app = appRef.current;
    if (!app || !connectedRef.current) {
      setNotice(stringsRef.current.noticeLocalOnlyUpdate);
      return;
    }

    installBusy.current = true;
    setInstallingUpdate(true);
    setNotice(stringsRef.current.noticeInstallingUpdate);
    try {
      const res = await app.callServerTool({
        name: 'ad_astra_install_update',
        arguments: { force: false, channel: updateResult.channel ?? updateChannel, targetVersion: updateResult.latestVersion },
      }, { timeout: 180_000 });
      const parsed = res.structuredContent as InstallUpdateResult | undefined;
      if (typeof parsed?.ok !== 'boolean') throw new Error(stringsRef.current.noticeUpdateInstallFailed);
      setInstallResult(parsed);
      setNotice(parsed.ok
        ? (parsed.needsAsarPatch
          ? stringsRef.current.noticeUpdateInstalledNeedsAsar
          : stringsRef.current.updateInstalledBadge.replace('{version}', parsed.installedVersion))
        : `${stringsRef.current.noticeUpdateInstallFailed}: ${parsed.errorMessage || parsed.errorCode || 'UNKNOWN'}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setInstallResult({
        ok: false,
        previousVersion: status.studioVersion || STUDIO_UI_VERSION,
        installedVersion: status.studioVersion || STUDIO_UI_VERSION,
        overlayUpdated: false,
        pluginUpdated: false,
        asarPatched: status.asarPatched,
        needsAsarPatch: !status.asarPatched,
        restartRequired: false,
        backupDir: '',
        releaseUrl: updateResult.releaseTag ? updateResult.releaseUrl : REPO_FALLBACK_URL + '/releases',
        message: msg,
        errorCode: 'DOWNLOAD_FAILED',
        errorMessage: msg,
      });
      setNotice(`${stringsRef.current.noticeUpdateInstallFailed}: ${msg}`);
    } finally {
      installBusy.current = false;
      setInstallingUpdate(false);
    }
  }, [status.asarPatched, status.studioVersion, updateResult, updateChannel]);

  const askAiToDeployUpdate = useCallback(async () => {
    const app = appRef.current;
    if (!app || !canMessage) return;

    const currentVer = status.studioVersion || STUDIO_UI_VERSION;
    const targetVer = updateResult?.latestVersion || installResult?.installedVersion || currentVer;
    const relUrl = updateResult?.releaseUrl || installResult?.releaseUrl || REPO_FALLBACK_URL;
    const needsPatch = !status.asarPatched || Boolean(installResult?.needsAsarPatch);
    const errLine =
      installResult && !installResult.ok
        ? locale === 'zh'
          ? `直装失败详情: [${installResult.errorCode || 'ERR'}] ${installResult.errorMessage || ''}`
          : `Direct install error: [${installResult.errorCode || 'ERR'}] ${installResult.errorMessage || ''}`
        : '';
    const chTag = updateChannel === 'beta' ? '测试版 (Beta)' : '正式版 (Stable)';
    const needsPatchInstructionZh = status.asarReadOnly
      ? 'macOS 官方 .app 为只读，请勿修改正在运行或已签名的应用包；请使用 packages/deployer/macos_offline_build.py 在 ~/Applications 构建并启动签名副本。'
      : '请检查 ~/.gemini/antigravity/ad-astra/assets 与 ~/.gemini/config/plugins/ad-astra-studio 是否已同步到最新版；若 app.asar 尚未注入，切勿直接修改正在运行的 app.asar，请指导我退出 Antigravity 或提供安全补丁命令完成注入。';
    const needsPatchInstructionEn = status.asarReadOnly
      ? 'The macOS .app bundle is read-only. Do not modify a running or signed application bundle; use packages/deployer/macos_offline_build.py to build and launch a signed copy under ~/Applications.'
      : 'Please verify ~/.gemini/antigravity/ad-astra/assets and ~/.gemini/config/plugins/ad-astra-studio are up to date, and since app.asar is not patched yet (never edit a live running app.asar), guide me to close Antigravity and run patch_asar.py safely.';

    const text =
      locale === 'zh'
        ? [
            `[${stringsRef.current.updatePromptHeader}]`,
            `请帮我把本地 Ad Astra // LONE TRAIL 从 v${currentVer} 更新/部署至${chTag}最新版 v${targetVer}：`,
            `- 更新通道: ${chTag}`,
            ...(updateResult?.mandatory
              ? [
                  `- 更新级别: 强制更新 (${updateResult.mandatoryReason || stringsRef.current.mandatoryBannerDefaultReason})`,
                ]
              : []),
            `- GitHub Release / 仓库地址: ${relUrl}`,
            `- 本地数据目录 (AD_ASTRA_HOME): ${status.homeDir}`,
            `- 配置路径: ${status.configPath}`,
            `- ASAR 注入状态: ${status.asarPatched ? '已注入' : '未注入'}${status.asarReadOnly ? '（macOS 只读）' : ''} (Antigravity: ${status.antigravityVersion})`,
            ...(errLine ? [`- ${errLine}`] : []),
            needsPatch ? needsPatchInstructionZh : '请从官方仓库或 Release 同步最新 overlay.js / overlay.css 至 ~/.gemini/antigravity/ad-astra/assets（并更新 deploy.json），以及同步 ad-astra-studio 插件至 ~/.gemini/config/plugins/ad-astra-studio 后校验文件完整性。',
          ].join('\n')
        : [
            `[${stringsRef.current.updatePromptHeader}]`,
            `Please update/deploy local Ad Astra // LONE TRAIL from v${currentVer} to v${targetVer}:`,
            ...(updateResult?.mandatory
              ? [
                  `- Update Level: MANDATORY (${updateResult.mandatoryReason || stringsRef.current.mandatoryBannerDefaultReason})`,
                ]
              : []),
            `- GitHub Release / Repo URL: ${relUrl}`,
            `- Local Home (AD_ASTRA_HOME): ${status.homeDir}`,
            `- Config Path: ${status.configPath}`,
            `- ASAR Status: ${status.asarPatched ? 'Patched' : 'Not Patched'}${status.asarReadOnly ? ' (macOS read-only)' : ''} (Antigravity: ${status.antigravityVersion})`,
            ...(errLine ? [`- ${errLine}`] : []),
            needsPatch ? needsPatchInstructionEn : 'Please sync the latest overlay.js / overlay.css into ~/.gemini/antigravity/ad-astra/assets (updating deploy.json) and sync the ad-astra-studio plugin into ~/.gemini/config/plugins/ad-astra-studio, then verify checksums/files.',
          ].join('\n');

    await app.sendMessage({
      role: 'user',
      content: [{ type: 'text', text }],
    });
    setNotice(stringsRef.current.noticeUpdatePromptSent);
  }, [canMessage, installResult, locale, status, updateResult]);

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

  const openRepoToStar = useCallback(async () => {
    const url = updateResult?.repoUrl || REPO_FALLBACK_URL;
    const app = appRef.current;
    if (app && connectedRef.current) {
      try {
        const res = await app.openLink({ url });
        if (!res?.isError) {
          setNotice(stringsRef.current.noticeStarOpened);
          return;
        }
      } catch {
        // Fall through to window.open / clipboard fallback
      }
    }
    try {
      const popup = window.open(url, '_blank', 'noopener,noreferrer');
      if (popup) {
        setNotice(stringsRef.current.noticeStarOpened);
        return;
      }
    } catch {
      // Ignore popup restrictions
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
    } catch {
      // Ignore clipboard failures in restricted webviews
    }
    setNotice(stringsRef.current.noticeStarCopiedFallback);
  }, [updateResult]);

  const sendSummaryToChat = useCallback(async () => {
    const app = appRef.current;
    if (!app || !canMessage) return;
    const text = [
      `[${stringsRef.current.summaryHeader} | rev #${config.revision}]`,
      `Engine: ${config.enabled ? 'ONLINE' : 'BYPASS'} | Phase: ${activePreset.name} (${activePreset.code}) | Power: ${config.lowPower ? 'ECO' : 'FULL'} | Locale: ${locale.toUpperCase()}`,
      `Schedule: ${config.schedule.enabled ? `${config.schedule.dayStartHour}:00 ${config.schedule.dayPreset} / ${config.schedule.nightStartHour}:00 ${config.schedule.nightPreset}` : 'MANUAL'} | Density: ${config.density}`,
      `Track A ASAR: ${status.asarPatched ? 'Patched' : 'Not Patched'} (${status.antigravityVersion}) | Studio: v${status.studioVersion}`,
    ].join('\n');

    await app.sendMessage({
      role: 'user',
      content: [{ type: 'text', text }],
    });
    setNotice(stringsRef.current.noticeSummarySent);
  }, [activePreset, canMessage, config, locale, status]);

  const openExternalUrl = useCallback(async (url: string, label?: string) => {
    const app = appRef.current;
    const suffix = label ? ` (${label})` : '';
    if (app && connectedRef.current) {
      try {
        const res = await app.openLink({ url });
        if (!res?.isError) {
          setNotice(`${stringsRef.current.noticeCompanionOpened}${suffix}`);
          return;
        }
      } catch {
        // Fall through to window.open / clipboard fallback
      }
    }
    try {
      const popup = window.open(url, '_blank', 'noopener,noreferrer');
      if (popup) {
        setNotice(`${stringsRef.current.noticeCompanionOpened}${suffix}`);
        return;
      }
    } catch {
      // Ignore popup restrictions
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
    } catch {
      // Ignore clipboard failures
    }
    setNotice(`${stringsRef.current.noticeCompanionCopied}: ${url}`);
  }, []);

  const askAiInstallCompanion = useCallback(
    async (companion: CompanionPluginStatus) => {
      const app = appRef.current;
      if (!app || !canMessage) return;
      const isUpgrade = companion.installed;
      const text =
        locale === 'zh'
          ? [
              `[Ad Astra 生态协同请求 // ${companion.name}]`,
              isUpgrade
                ? `请帮我从官方仓库把本地 ${companion.name} 插件（当前 v${companion.version || 'unknown'}）升级到最新版${companion.recommendedMinVersion ? `（建议 >= v${companion.recommendedMinVersion}）` : ''}：`
                : `请帮我从官方仓库下载并安装 ${companion.name} 插件（仅从官方渠道安装，不修改其源码）：`,
              `- 官方仓库: ${companion.repoUrl}`,
              `- Releases 下载: ${companion.releaseUrl}`,
              `- 本地插件目录: ~/.gemini/config/plugins/${companion.id}`,
              '请按官方仓库 README 中的安装/更新脚本安全部署并保持原仓库文件未被篡改。',
            ].join('\n')
          : [
              `[Ad Astra Companion Request // ${companion.name}]`,
              isUpgrade
                ? `Please help upgrade my local ${companion.name} plugin (currently v${companion.version || 'unknown'}) from its official repository${companion.recommendedMinVersion ? ` (recommended >= v${companion.recommendedMinVersion})` : ''}:`
                : `Please help install ${companion.name} from its official repository (do not alter its source code):`,
              `- Official Repo: ${companion.repoUrl}`,
              `- Releases: ${companion.releaseUrl}`,
              `- Local Plugin Dir: ~/.gemini/config/plugins/${companion.id}`,
              'Follow the official repository README install/update steps cleanly.',
            ].join('\n');

      await app.sendMessage({
        role: 'user',
        content: [{ type: 'text', text }],
      });
      setNotice(`${stringsRef.current.noticeCompanionPromptSent} (${companion.name})`);
    },
    [canMessage, locale]
  );

  const installDataDisplayPack = useCallback(async () => {
    const app = appRef.current;
    if (!app || !connectedRef.current) {
      setNotice(stringsRef.current.noticeLocalOnlyUpdate);
      return;
    }

    setInstallingDataPack(true);
    setNotice(stringsRef.current.noticeDataPackInstalling);
    try {
      const res = await app.callServerTool({
        name: 'ad_astra_install_data_display_pack',
        arguments: {},
      });
      const parsed = res.structuredContent as DataPackInstallResult | undefined;
      if (parsed && typeof parsed === 'object') {
        setDataPackResult(parsed);
        if (parsed.snapshot) {
          applySnapshot(parsed.snapshot);
        }
        setNotice(
          parsed.ok
            ? stringsRef.current.noticeDataPackInstalled
            : `${stringsRef.current.noticeDataPackFailed}: ${parsed.message}`
        );
      } else {
        const errText = extractToolErrorText(res) || stringsRef.current.noticeServerRestartRequired;
        setDataPackResult({
          ok: false,
          adapted: false,
          restartRequired: false,
          capsule: {
            id: 'agy-capsule',
            name: 'AGY Capsule',
            ok: false,
            version: '',
            sourceUrl: 'https://github.com/Lumidarin/agy-capsule',
            message: errText,
          },
          dashboard: {
            id: 'antigravity-pulse',
            name: 'Antigrative Dashboard',
            ok: false,
            version: '',
            sourceUrl: 'https://github.com/ATtacK030130/antigrative-dashboard',
            message: errText,
          },
          message: errText,
        });
        setNotice(`${stringsRef.current.noticeDataPackFailed}: ${errText}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDataPackResult({
        ok: false,
        adapted: false,
        restartRequired: false,
        capsule: {
          id: 'agy-capsule',
          name: 'AGY Capsule',
          ok: false,
          version: '',
          sourceUrl: 'https://github.com/Lumidarin/agy-capsule',
          message: msg,
        },
        dashboard: {
          id: 'antigravity-pulse',
          name: 'Antigrative Dashboard',
          ok: false,
          version: '',
          sourceUrl: 'https://github.com/ATtacK030130/antigrative-dashboard',
          message: msg,
        },
        message: msg,
      });
      setNotice(`${stringsRef.current.noticeDataPackFailed}: ${msg}`);
    } finally {
      setInstallingDataPack(false);
    }
  }, [applySnapshot]);

  const askAiInstallDataPack = useCallback(async () => {
    const app = appRef.current;
    if (!app || !canMessage) return;
    const text =
      locale === 'zh'
        ? [
            '[Ad Astra 《数据显示优化》一键安装与适配请求]',
            '请帮我从官方仓库安装并启用以下两款联动插件（零修改各自源码），随后确保 Ad Astra 的双插件智能统合处于开启状态：',
            '1. AGY Capsule (@鹿介): https://github.com/Lumidarin/agy-capsule',
            '2. Antigrative Dashboard (@不会起名字啊哈啊): https://github.com/ATtacK030130/antigrative-dashboard (Releases >= v0.9.25)',
            '请按各自官方安装脚本部署至 ~/.gemini/config/plugins 后通知我重启 Antigravity。',
          ].join('\n')
        : [
            '[Ad Astra Data Display Optimization Pack Request]',
            'Please install/upgrade both companion plugins from their official GitHub releases cleanly (zero edits to upstream files) and keep Ad Astra telemetry fusion enabled:',
            '1. AGY Capsule: https://github.com/Lumidarin/agy-capsule',
            '2. Antigrative Dashboard: https://github.com/ATtacK030130/antigrative-dashboard (>= v0.9.25)',
          ].join('\n');
    await app.sendMessage({
      role: 'user',
      content: [{ type: 'text', text }],
    });
    setNotice(`${stringsRef.current.noticeCompanionPromptSent} (《数据显示优化》)`);
  }, [canMessage, locale]);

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
    askAiInstallCompanion,
    installingDataPack,
    dataPackResult,
    installDataDisplayPack,
    askAiInstallDataPack,
  };
}
