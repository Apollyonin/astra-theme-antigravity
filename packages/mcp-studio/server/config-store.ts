import { getAdAstraHome, findInstalledLayout, findInstalledInstallDir } from './runtime-paths.js';
import { runtimeInjectStatus } from './auto-inject.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_ASTRA_CONFIG,
  DEFAULT_TELEMETRY_CONFIG,
  PRESETS,
  type AstraConfig,
  type PhasePreset,
  type StudioLocale,
  type TelemetryConfig,
  type UpdateChannel,
  DEFAULT_TYPOGRAPHY_CONFIG,
  LATIN_FONT_OPTIONS,
  CJK_FONT_OPTIONS,
  HEADING_FONT_OPTIONS,
  normalizeLatinFontId,
  normalizeCjkFontId,
  normalizeHeadingFontId,
  sanitizeFontFamily,
  type TypographyConfig,
} from '@ad-astra/design-tokens';
import { z } from 'zod';
import { STUDIO_VERSION } from './update-checker.js';

export const PhaseIdSchema = z.enum(['lunar', 'starfield', 'rhine', 'stasis', 'monochrome', 'cathode']);
export const DensityIdSchema = z.enum(['compact', 'standard', 'spacious']);
export const LocaleSchema = z.enum(['zh', 'en']);
export const UpdateChannelSchema = z.enum(['stable', 'beta']);
export const TypographyPatchSchema = z
  .object({
    latinFont: z.enum(LATIN_FONT_OPTIONS.map((x) => x.id) as [string, ...string[]]).optional(),
    cjkFont: z.enum(CJK_FONT_OPTIONS.map((x) => x.id) as [string, ...string[]]).optional(),
    headingFont: z.enum(HEADING_FONT_OPTIONS.map((x) => x.id) as [string, ...string[]]).optional(),
    customLatin: z.string().max(180).optional(),
    customCjk: z.string().max(180).optional(),
    hudBespoke: z.boolean().optional(),
    ceremonialSerif: z.boolean().optional(),
  })
  .strict();

export const SchedulePatchSchema = z
  .object({
    enabled: z.boolean().optional(),
    dayPreset: PhaseIdSchema.optional(),
    nightPreset: PhaseIdSchema.optional(),
    dayStartHour: z.number().int().min(0).max(23).optional(),
    nightStartHour: z.number().int().min(0).max(23).optional(),
  })
  .strict();

export const TelemetryPatchSchema = z
  .object({
    unifyEnabled: z.boolean().optional(),
    pulseSpeed: z.boolean().optional(),
    pulseCache: z.boolean().optional(),
    pulseContext: z.boolean().optional(),
    pulseQuota: z.boolean().optional(),
    capsuleQuota: z.boolean().optional(),
    capsuleContext: z.boolean().optional(),
  })
  .strict();

export const HomeStyleSchema = z.enum(['ad-astra', 'obsidian-prism']);

export const ConfigPatchSchema = z
  .object({
    enabled: z.boolean().optional(),
    preset: PhaseIdSchema.optional(),
    schedule: SchedulePatchSchema.optional(),
    telemetry: TelemetryPatchSchema.optional(),
    motion: z.boolean().optional(),
    bootOnStart: z.boolean().optional(),
    sound: z.boolean().optional(),
    density: DensityIdSchema.optional(),
    homeStyle: HomeStyleSchema.optional(),
    constellation: z.boolean().optional(),
    lowPower: z.boolean().optional(),
    locale: LocaleSchema.optional(),
    updateChannel: UpdateChannelSchema.optional(),
    customEpigraphs: z.record(PhaseIdSchema, z.string().max(240)).optional(),
    typography: TypographyPatchSchema.optional(),
  })
  .passthrough();

export type ConfigPatch = z.infer<typeof ConfigPatchSchema>;

export const ActionSchema = z.enum(['replay_boot', 'test_shockwave', 'reset_defaults']);
export type StudioAction = z.infer<typeof ActionSchema>;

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

export { getAdAstraHome };

export interface RuntimeStatus {
  autoInjectStatus: ReturnType<typeof runtimeInjectStatus>;
  autoInjectState: ReturnType<typeof runtimeInjectStatus>['state'];
  homeDir: string;
  configPath: string;
  deploySynced: boolean;
  overlayDistDir: string;
  asarPatched: boolean;
  asarReadOnly: boolean;
  antigravityVersion: string;
  studioVersion: string;
  updatedAt: string;
  companions?: CompanionPluginStatus[];
}

export interface StudioSnapshot {
  config: AstraConfig;
  presets: readonly PhasePreset[];
  runtimeStatus: RuntimeStatus;
}

function getConfigPath(): string {
  return path.join(getAdAstraHome(), 'config.json');
}

function readJsonSafe(filePath: string): Record<string, unknown> | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath: string, payload: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, filePath);
  try {
    const now = new Date();
    fs.utimesSync(filePath, now, now);
  } catch {
    // Ignore utimes failure on virtual/read-only filesystems
  }
}

export function readConfig(): AstraConfig {
  const raw = readJsonSafe(getConfigPath());
  if (!raw) {
    return {
      ...DEFAULT_ASTRA_CONFIG,
      schedule: { ...DEFAULT_ASTRA_CONFIG.schedule },
      telemetry: { ...DEFAULT_TELEMETRY_CONFIG },
      customEpigraphs: {},
    };
  }

  const parsedSchedule = raw.schedule && typeof raw.schedule === 'object'
    ? (raw.schedule as Partial<AstraConfig['schedule']>)
    : {};
  const parsedTelemetry = raw.telemetry && typeof raw.telemetry === 'object'
    ? (raw.telemetry as Partial<TelemetryConfig>)
    : {};
  const parsedEpigraphs = raw.customEpigraphs && typeof raw.customEpigraphs === 'object'
    ? (raw.customEpigraphs as AstraConfig['customEpigraphs'])
    : {};
  const parsedTypography = raw.typography && typeof raw.typography === 'object' ? raw.typography as Partial<TypographyConfig> : {};

  return {
    schemaVersion: 1,
    revision: typeof raw.revision === 'number' && raw.revision >= 1 ? raw.revision : 1,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : DEFAULT_ASTRA_CONFIG.updatedAt,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_ASTRA_CONFIG.enabled,
    preset: PhaseIdSchema.safeParse(raw.preset).success
      ? (raw.preset as AstraConfig['preset'])
      : DEFAULT_ASTRA_CONFIG.preset,
    schedule: {
      enabled:
        typeof parsedSchedule.enabled === 'boolean'
          ? parsedSchedule.enabled
          : DEFAULT_ASTRA_CONFIG.schedule.enabled,
      dayPreset: PhaseIdSchema.safeParse(parsedSchedule.dayPreset).success
        ? parsedSchedule.dayPreset!
        : DEFAULT_ASTRA_CONFIG.schedule.dayPreset,
      nightPreset: PhaseIdSchema.safeParse(parsedSchedule.nightPreset).success
        ? parsedSchedule.nightPreset!
        : DEFAULT_ASTRA_CONFIG.schedule.nightPreset,
      dayStartHour:
        typeof parsedSchedule.dayStartHour === 'number'
          ? parsedSchedule.dayStartHour
          : DEFAULT_ASTRA_CONFIG.schedule.dayStartHour,
      nightStartHour:
        typeof parsedSchedule.nightStartHour === 'number'
          ? parsedSchedule.nightStartHour
          : DEFAULT_ASTRA_CONFIG.schedule.nightStartHour,
    },
    motion: typeof raw.motion === 'boolean' ? raw.motion : DEFAULT_ASTRA_CONFIG.motion,
    bootOnStart:
      typeof raw.bootOnStart === 'boolean' ? raw.bootOnStart : DEFAULT_ASTRA_CONFIG.bootOnStart,
    sound: typeof raw.sound === 'boolean' ? raw.sound : DEFAULT_ASTRA_CONFIG.sound,
    density: DensityIdSchema.safeParse(raw.density).success
      ? (raw.density as AstraConfig['density'])
      : DEFAULT_ASTRA_CONFIG.density,
    homeStyle: raw.homeStyle === 'obsidian-prism' ? 'obsidian-prism' : 'ad-astra',
    constellation:
      typeof raw.constellation === 'boolean'
        ? raw.constellation
        : DEFAULT_ASTRA_CONFIG.constellation,
    lowPower:
      typeof raw.lowPower === 'boolean'
        ? raw.lowPower
        : Boolean(DEFAULT_ASTRA_CONFIG.lowPower),
    locale: LocaleSchema.safeParse(raw.locale).success
      ? (raw.locale as StudioLocale)
      : 'zh',
    updateChannel: UpdateChannelSchema.safeParse(raw.updateChannel).success
      ? (raw.updateChannel as UpdateChannel)
      : 'stable',
    telemetry: {
      unifyEnabled:
        typeof parsedTelemetry.unifyEnabled === 'boolean'
          ? parsedTelemetry.unifyEnabled
          : DEFAULT_TELEMETRY_CONFIG.unifyEnabled,
      pulseSpeed:
        typeof parsedTelemetry.pulseSpeed === 'boolean'
          ? parsedTelemetry.pulseSpeed
          : DEFAULT_TELEMETRY_CONFIG.pulseSpeed,
      pulseCache:
        typeof parsedTelemetry.pulseCache === 'boolean'
          ? parsedTelemetry.pulseCache
          : DEFAULT_TELEMETRY_CONFIG.pulseCache,
      pulseContext:
        typeof parsedTelemetry.pulseContext === 'boolean'
          ? parsedTelemetry.pulseContext
          : DEFAULT_TELEMETRY_CONFIG.pulseContext,
      pulseQuota:
        typeof parsedTelemetry.pulseQuota === 'boolean'
          ? parsedTelemetry.pulseQuota
          : DEFAULT_TELEMETRY_CONFIG.pulseQuota,
      capsuleQuota:
        typeof parsedTelemetry.capsuleQuota === 'boolean'
          ? parsedTelemetry.capsuleQuota
          : DEFAULT_TELEMETRY_CONFIG.capsuleQuota,
      capsuleContext:
        typeof parsedTelemetry.capsuleContext === 'boolean'
          ? parsedTelemetry.capsuleContext
          : DEFAULT_TELEMETRY_CONFIG.capsuleContext,
    },
    customEpigraphs: { ...parsedEpigraphs },
    typography: {
      ...DEFAULT_TYPOGRAPHY_CONFIG,
      latinFont: normalizeLatinFontId(parsedTypography.latinFont),
      cjkFont: normalizeCjkFontId(parsedTypography.cjkFont),
      headingFont: normalizeHeadingFontId(parsedTypography.headingFont),
      hudBespoke:
        typeof parsedTypography.hudBespoke === 'boolean'
          ? parsedTypography.hudBespoke
          : DEFAULT_TYPOGRAPHY_CONFIG.hudBespoke,
      ceremonialSerif:
        typeof parsedTypography.ceremonialSerif === 'boolean'
          ? parsedTypography.ceremonialSerif
          : (DEFAULT_TYPOGRAPHY_CONFIG.ceremonialSerif ?? true),
      customLatin:
        typeof parsedTypography.customLatin === 'string'
          ? sanitizeFontFamily(parsedTypography.customLatin)
          : undefined,
      customCjk:
        typeof parsedTypography.customCjk === 'string'
          ? sanitizeFontFamily(parsedTypography.customCjk)
          : undefined,
    },
    pendingCommand:
      raw.pendingCommand && typeof raw.pendingCommand === 'object'
        ? (raw.pendingCommand as AstraConfig['pendingCommand'])
        : null,
  };
}

interface LiveAsarInfo {
  antigravityVersion: string;
  asarPatched: boolean;
}

function inspectInstalledAsar(): LiveAsarInfo | null {
  const layout = findInstalledLayout();
  if (!layout) return null;
  const asarPath = layout.asarPath;
  const versionFile = path.join(layout.installDir, 'version');

  let shellVer = 'unknown';
  try {
    for (const candidate of [versionFile, path.join(layout.resourcesDir, 'version')]) {
      if (!fs.existsSync(candidate)) continue;
      const rawVer = fs.readFileSync(candidate, 'utf8').trim();
      if (rawVer) { shellVer = rawVer; break; }
    }
  } catch {
    // Ignore version file read error
  }

  let fd: number | null = null;
  try {
    fd = fs.openSync(asarPath, 'r');
    const hdrBuf = Buffer.alloc(16);
    if (fs.readSync(fd, hdrBuf, 0, 16, 0) < 16) return null;
    const outerSize = hdrBuf.readUInt32LE(4);
    const jsonSize = hdrBuf.readUInt32LE(12);
    if (jsonSize === 0 || jsonSize > 16 * 1024 * 1024) return null;

    const jsonBuf = Buffer.alloc(jsonSize);
    if (fs.readSync(fd, jsonBuf, 0, jsonSize, 16) < jsonSize) return null;
    const header = JSON.parse(jsonBuf.toString('utf8')) as {
      files?: {
        dist?: { files?: Record<string, { offset?: string; size?: number; unpacked?: boolean }> };
        'package.json'?: { offset?: string; size?: number; unpacked?: boolean };
      };
    };

    const dataBase = 8 + outerSize;
    const hasV3Main = Boolean(header.files?.dist?.files?.['ad-astra-main.js']);
    // The blob alone does not mount anything: the hook must also be present in
    // dist/utils.js, otherwise the runtime stays stock while status says patched.
    let hasHook = false;
    const utilsEntry = header.files?.dist?.files?.['utils.js'];
    if (
      utilsEntry &&
      !utilsEntry.unpacked &&
      typeof utilsEntry.offset === 'string' &&
      typeof utilsEntry.size === 'number' &&
      utilsEntry.size > 0 &&
      utilsEntry.size <= 16 * 1024 * 1024
    ) {
      const utilsOffset = dataBase + Number.parseInt(utilsEntry.offset, 10);
      if (Number.isFinite(utilsOffset) && utilsOffset >= dataBase) {
        const utilsBuf = Buffer.alloc(utilsEntry.size);
        if (fs.readSync(fd, utilsBuf, 0, utilsEntry.size, utilsOffset) === utilsEntry.size) {
          hasHook = utilsBuf.includes('ad-astra-overlay-v3') && utilsBuf.includes('registerWindowWebContents');
        }
      }
    }
    let appVer: string | null = null;
    const pkgEntry = header.files?.['package.json'];
    if (
      pkgEntry &&
      !pkgEntry.unpacked &&
      typeof pkgEntry.offset === 'string' &&
      typeof pkgEntry.size === 'number' &&
      pkgEntry.size > 0 &&
      pkgEntry.size <= 65536
    ) {
      const pkgOffset = dataBase + Number.parseInt(pkgEntry.offset, 10);
      if (Number.isFinite(pkgOffset) && pkgOffset >= dataBase) {
        const pkgBuf = Buffer.alloc(pkgEntry.size);
        if (fs.readSync(fd, pkgBuf, 0, pkgEntry.size, pkgOffset) === pkgEntry.size) {
          const pkgJson = JSON.parse(pkgBuf.toString('utf8')) as { version?: unknown };
          if (typeof pkgJson.version === 'string' && pkgJson.version.trim()) {
            appVer = pkgJson.version.trim();
          }
        }
      }
    }

    return {
      antigravityVersion: appVer ? `${appVer}+${shellVer}` : shellVer,
      asarPatched: hasV3Main && hasHook,
    };
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close errors
      }
    }
  }
}

function isSemverAtLeast(version: string, minVersion: string): boolean {
  const parse = (v: string): number[] =>
    String(v || '')
      .replace(/^v/i, '')
      .split(/[-+]/)[0]
      .split('.')
      .map((part) => {
        const n = Number.parseInt(part, 10);
        return Number.isFinite(n) ? n : 0;
      });
  const a = parse(version);
  const b = parse(minVersion);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av !== bv) return av > bv;
  }
  return true;
}

function inspectCompanionPlugins(): CompanionPluginStatus[] {
  const pluginsRoot = path.join(os.homedir(), '.gemini', 'config', 'plugins');
  const defs: Array<{
    id: CompanionPluginStatus['id'];
    name: string;
    repoUrl: string;
    releaseUrl: string;
    recommendedMinVersion?: string;
  }> = [
    {
      id: 'agy-capsule',
      name: 'AGY Capsule',
      repoUrl: 'https://github.com/Lumidarin/agy-capsule',
      releaseUrl: 'https://github.com/Lumidarin/agy-capsule/releases/latest',
    },
    {
      id: 'antigravity-pulse',
      name: 'Antigrative Dashboard',
      repoUrl: 'https://github.com/ATtacK030130/antigrative-dashboard',
      releaseUrl: 'https://github.com/ATtacK030130/antigrative-dashboard/releases/latest',
      recommendedMinVersion: '0.9.25',
    },
    {
      id: 'obsidian-prism',
      name: 'Obsidian Prism',
      repoUrl: 'https://github.com/RMvdesi/obsidian-prism',
      releaseUrl: 'https://github.com/RMvdesi/obsidian-prism/releases/latest',
      recommendedMinVersion: '1.0.9',
    },
  ];

  // Prism's own config stores theme preferences. Antigravity owns the enable switch.
  const registry = readJsonSafe(path.join(pluginsRoot, '..', 'config.json'));
  const plugins = registry?.plugins as Record<string, { enabled?: boolean }> | undefined;
  return defs.map((def) => {
    const manifestPath = path.join(pluginsRoot, def.id, 'plugin.json');
    const pkg = readJsonSafe(manifestPath);
    const version = pkg && typeof pkg.version === 'string' ? pkg.version.trim() : '';
    const installed = fs.existsSync(manifestPath);
    const base: CompanionPluginStatus = {
      id: def.id,
      name: def.name,
      installed,
      active: installed && plugins?.[def.id]?.enabled !== false,
      version,
      repoUrl: def.repoUrl,
      releaseUrl: def.releaseUrl,
      ...(def.recommendedMinVersion ? { recommendedMinVersion: def.recommendedMinVersion } : {}),
    };
    if (def.recommendedMinVersion) {
      base.supportsNativeApi = installed && Boolean(version) && isSemverAtLeast(version, def.recommendedMinVersion);
    }
    return base;
  });
}

export function readRuntimeStatus(): RuntimeStatus {
  const homeDir = getAdAstraHome();
  const deploy = readJsonSafe(path.join(homeDir, 'deploy.json'));
  const state = readJsonSafe(path.join(homeDir, 'state.json'));
  const layout = findInstalledLayout();
  const liveAsar = inspectInstalledAsar();
  const asarPatched = liveAsar ? liveAsar.asarPatched : Boolean(state && typeof state.patched_sha256 === 'string');
  const autoInjectStatus = runtimeInjectStatus(homeDir, layout?.installDir ?? findInstalledInstallDir(), asarPatched);

  return {
    homeDir,
    autoInjectStatus,
    autoInjectState: autoInjectStatus.state,
    configPath: getConfigPath(),
    deploySynced: Boolean(deploy && typeof deploy.overlayDistDir === 'string'),
    overlayDistDir:
      deploy && typeof deploy.overlayDistDir === 'string' ? deploy.overlayDistDir : '',
    asarPatched,
    asarReadOnly: Boolean(layout?.readOnly),
    antigravityVersion: liveAsar
      ? liveAsar.antigravityVersion
      : state && typeof state.version === 'string'
        ? state.version
        : 'unknown',
    studioVersion: STUDIO_VERSION,
    updatedAt:
      (deploy && typeof deploy.updatedAt === 'string' && deploy.updatedAt) ||
      (state && typeof state.updated_at === 'string' && state.updated_at) ||
      '',
    companions: inspectCompanionPlugins(),
  };
}

export function getSnapshot(): StudioSnapshot {
  return {
    config: readConfig(),
    presets: PRESETS,
    runtimeStatus: readRuntimeStatus(),
  };
}

export function updateConfig(patch: ConfigPatch): StudioSnapshot {
  const current = readConfig();
  const nextEpigraphs: AstraConfig['customEpigraphs'] = { ...current.customEpigraphs };

  if (patch.customEpigraphs) {
    for (const [k, v] of Object.entries(patch.customEpigraphs)) {
      const phase = k as keyof AstraConfig['customEpigraphs'];
      const trimmed = typeof v === 'string' ? v.trim() : '';
      if (trimmed) {
        nextEpigraphs[phase] = trimmed;
      } else {
        delete nextEpigraphs[phase];
      }
    }
  }

  const nextSchedule = {
    ...current.schedule,
    ...(patch.schedule ?? {}),
  };
  if (patch.preset && patch.schedule?.enabled !== true) {
    nextSchedule.enabled = false;
  }

  const nextTelemetry: TelemetryConfig = {
    ...DEFAULT_TELEMETRY_CONFIG,
    ...(current.telemetry ?? {}),
    ...(patch.telemetry ?? {}),
  };
  const nextTypography: TypographyConfig = { ...DEFAULT_TYPOGRAPHY_CONFIG, ...(current.typography ?? {}), ...(patch.typography ?? {}) } as TypographyConfig;

  const next: AstraConfig = {
    ...current,
    ...patch,
    homeStyle: patch.homeStyle ?? current.homeStyle ?? 'ad-astra',
    schemaVersion: 1,
    revision: current.revision + 1,
    updatedAt: new Date().toISOString(),
    schedule: nextSchedule,
    telemetry: nextTelemetry,
    typography: nextTypography,
    customEpigraphs: nextEpigraphs,
    pendingCommand: null,
  };

  writeJsonAtomic(getConfigPath(), next);
  return {
    config: next,
    presets: PRESETS,
    runtimeStatus: readRuntimeStatus(),
  };
}

export function triggerAction(action: StudioAction): StudioSnapshot {
  const current = readConfig();
  if (action === 'reset_defaults') {
    const next: AstraConfig = {
      ...DEFAULT_ASTRA_CONFIG,
      revision: current.revision + 1,
      updatedAt: new Date().toISOString(),
      schedule: { ...DEFAULT_ASTRA_CONFIG.schedule },
      telemetry: { ...DEFAULT_TELEMETRY_CONFIG },
      customEpigraphs: {},
      pendingCommand: null,
    };
    writeJsonAtomic(getConfigPath(), next);
    return {
      config: next,
      presets: PRESETS,
      runtimeStatus: readRuntimeStatus(),
    };
  }

  const cmdType = action === 'replay_boot' ? 'replay_boot' : 'replay_boot';
  const next: AstraConfig = {
    ...current,
    revision: current.revision + 1,
    updatedAt: new Date().toISOString(),
    pendingCommand: {
      id: `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      type: cmdType,
      issuedAt: Date.now(),
    },
  };

  // Preserve test_shockwave marker via dedicated property if needed by host bridge
  const payloadToWrite =
    action === 'test_shockwave'
      ? {
          ...next,
          pendingCommand: {
            id: `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            type: 'test_shockwave',
            issuedAt: Date.now(),
          },
        }
      : next;

  writeJsonAtomic(getConfigPath(), payloadToWrite);
  return {
    config: payloadToWrite as AstraConfig,
    presets: PRESETS,
    runtimeStatus: readRuntimeStatus(),
  };
}
