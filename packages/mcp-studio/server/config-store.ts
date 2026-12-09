import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_ASTRA_CONFIG,
  PRESETS,
  type AstraConfig,
  type PhasePreset,
  type StudioLocale,
  type UpdateChannel,
} from '@ad-astra/design-tokens';
import { z } from 'zod';
import { STUDIO_VERSION } from './update-checker.js';

export const PhaseIdSchema = z.enum(['lunar', 'starfield', 'rhine', 'stasis', 'monochrome', 'cathode']);
export const DensityIdSchema = z.enum(['compact', 'standard', 'spacious']);
export const LocaleSchema = z.enum(['zh', 'en']);
export const UpdateChannelSchema = z.enum(['stable', 'beta']);

export const SchedulePatchSchema = z
  .object({
    enabled: z.boolean().optional(),
    dayPreset: PhaseIdSchema.optional(),
    nightPreset: PhaseIdSchema.optional(),
    dayStartHour: z.number().int().min(0).max(23).optional(),
    nightStartHour: z.number().int().min(0).max(23).optional(),
  })
  .strict();

export const ConfigPatchSchema = z
  .object({
    enabled: z.boolean().optional(),
    preset: PhaseIdSchema.optional(),
    schedule: SchedulePatchSchema.optional(),
    motion: z.boolean().optional(),
    bootOnStart: z.boolean().optional(),
    sound: z.boolean().optional(),
    density: DensityIdSchema.optional(),
    constellation: z.boolean().optional(),
    lowPower: z.boolean().optional(),
    locale: LocaleSchema.optional(),
    updateChannel: UpdateChannelSchema.optional(),
    customEpigraphs: z.record(PhaseIdSchema, z.string().max(240)).optional(),
  })
  .passthrough();

export type ConfigPatch = z.infer<typeof ConfigPatchSchema>;

export const ActionSchema = z.enum(['replay_boot', 'test_shockwave', 'reset_defaults']);
export type StudioAction = z.infer<typeof ActionSchema>;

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
  presets: readonly PhasePreset[];
  runtimeStatus: RuntimeStatus;
}

export function getAdAstraHome(): string {
  const override = process.env.AD_ASTRA_HOME?.trim();
  if (override) return path.resolve(override);
  return path.join(os.homedir(), '.gemini', 'antigravity', 'ad-astra');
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
      customEpigraphs: {},
    };
  }

  const parsedSchedule = raw.schedule && typeof raw.schedule === 'object'
    ? (raw.schedule as Partial<AstraConfig['schedule']>)
    : {};
  const parsedEpigraphs = raw.customEpigraphs && typeof raw.customEpigraphs === 'object'
    ? (raw.customEpigraphs as AstraConfig['customEpigraphs'])
    : {};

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
    customEpigraphs: { ...parsedEpigraphs },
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

function findInstalledInstallDir(): string | null {
  const envDir = process.env.ANTIGRAVITY_INSTALL_DIR?.trim();
  const candidates: string[] = [];
  if (envDir) candidates.push(path.resolve(envDir));
  const localApp = process.env.LOCALAPPDATA?.trim() || path.join(os.homedir(), 'AppData', 'Local');
  const progFiles = process.env.ProgramFiles?.trim();
  candidates.push(
    path.join(localApp, 'Programs', 'antigravity'),
    path.join(localApp, 'Programs', 'Antigravity')
  );
  if (progFiles) {
    candidates.push(path.join(progFiles, 'Antigravity'));
  }
  if (process.platform === 'darwin') {
    candidates.push('/Applications/Antigravity.app/Contents');
  }
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'resources', 'app.asar'))) {
      return dir;
    }
  }
  return null;
}

function inspectInstalledAsar(): LiveAsarInfo | null {
  const installDir = findInstalledInstallDir();
  if (!installDir) return null;
  const asarPath = path.join(installDir, 'resources', 'app.asar');
  const versionFile = path.join(installDir, 'version');

  let shellVer = 'unknown';
  try {
    if (fs.existsSync(versionFile)) {
      const rawVer = fs.readFileSync(versionFile, 'utf8').trim();
      if (rawVer) shellVer = rawVer;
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

    const hasV3Main = Boolean(header.files?.dist?.files?.['ad-astra-main.js']);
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
      const dataBase = 8 + outerSize;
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
      asarPatched: hasV3Main,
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

export function readRuntimeStatus(): RuntimeStatus {
  const homeDir = getAdAstraHome();
  const deploy = readJsonSafe(path.join(homeDir, 'deploy.json'));
  const state = readJsonSafe(path.join(homeDir, 'state.json'));
  const liveAsar = inspectInstalledAsar();

  return {
    homeDir,
    configPath: getConfigPath(),
    deploySynced: Boolean(deploy && typeof deploy.overlayDistDir === 'string'),
    overlayDistDir:
      deploy && typeof deploy.overlayDistDir === 'string' ? deploy.overlayDistDir : '',
    asarPatched: liveAsar ? liveAsar.asarPatched : Boolean(state && typeof state.patched_sha256 === 'string'),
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

  const next: AstraConfig = {
    ...current,
    ...patch,
    schemaVersion: 1,
    revision: current.revision + 1,
    updatedAt: new Date().toISOString(),
    schedule: nextSchedule,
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
