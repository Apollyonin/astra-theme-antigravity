import { resolveHomeStyle } from '../dom-adapters/selectors';
import {
  DEFAULT_ASTRA_CONFIG,
  DEFAULT_TELEMETRY_CONFIG,
  PHASE_ORDER,
  PRESET_MAP,
  PRESETS,
  getPreset,
  type AstraConfig,
  type DensityId,
  type PhaseId,
  type PhasePreset,
  resolveTypographyStacks,
} from '@ad-astra/design-tokens';

const LOCAL_OVERRIDE_KEY = 'adastra-engine:state:v3';

export type ActivityOverride = 'nominal' | 'active' | null;

export interface LocalOverrides {
  baseRevision: number;
  enabled?: boolean;
  preset?: PhaseId;
  motion?: boolean;
  sound?: boolean;
  bootOnStart?: boolean;
  density?: DensityId;
  constellation?: boolean;
  lowPower?: boolean;
}

export function resolveEffectivePresetId(config: AstraConfig, now = new Date()): PhaseId {
  if (!config.schedule?.enabled) {
    return PRESET_MAP.has(config.preset) ? config.preset : 'lunar';
  }
  const hour = now.getHours();
  const { dayStartHour, nightStartHour, dayPreset, nightPreset } = config.schedule;
  const isDay =
    dayStartHour <= nightStartHour
      ? hour >= dayStartHour && hour < nightStartHour
      : hour >= dayStartHour || hour < nightStartHour;
  const candidate = isDay ? dayPreset : nightPreset;
  return PRESET_MAP.has(candidate) ? candidate : 'lunar';
}

export function loadLocalOverrides(): LocalOverrides | null {
  try {
    const raw = localStorage.getItem(LOCAL_OVERRIDE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalOverrides;
    if (typeof parsed.baseRevision !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalOverrides(overrides: LocalOverrides | null): void {
  try {
    if (!overrides) {
      localStorage.removeItem(LOCAL_OVERRIDE_KEY);
    } else {
      localStorage.setItem(LOCAL_OVERRIDE_KEY, JSON.stringify(overrides));
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export class AstraStateStore {
  private baseConfig: AstraConfig = { ...DEFAULT_ASTRA_CONFIG };
  private hasHydrated = false;
  private overrides: LocalOverrides | null = loadLocalOverrides();
  private activityOverride: ActivityOverride = null;
  private listeners = new Set<() => void>();

  private getActiveLocalOverrides(): LocalOverrides | null {
    return this.overrides && this.overrides.baseRevision === this.baseConfig.revision
      ? this.overrides
      : null;
  }

  public getConfig(): AstraConfig {
    const ov = this.getActiveLocalOverrides();

    return {
      ...this.baseConfig,
      enabled: typeof ov?.enabled === 'boolean' ? ov.enabled : this.baseConfig.enabled,
      preset: ov?.preset && PRESET_MAP.has(ov.preset) ? ov.preset : this.baseConfig.preset,
      motion: typeof ov?.motion === 'boolean' ? ov.motion : this.baseConfig.motion,
      sound: typeof ov?.sound === 'boolean' ? ov.sound : this.baseConfig.sound,
      bootOnStart: typeof ov?.bootOnStart === 'boolean' ? ov.bootOnStart : this.baseConfig.bootOnStart,
      density: ov?.density ?? this.baseConfig.density,
      constellation: typeof ov?.constellation === 'boolean' ? ov.constellation : this.baseConfig.constellation,
      lowPower: typeof ov?.lowPower === 'boolean' ? ov.lowPower : Boolean(this.baseConfig.lowPower),
      telemetry: { ...DEFAULT_TELEMETRY_CONFIG, ...(this.baseConfig.telemetry ?? {}) },
    };
  }

  public getActivePreset(): PhasePreset {
    const cfg = this.getConfig();
    const ov = this.getActiveLocalOverrides();
    const effectiveId =
      ov?.preset && PRESET_MAP.has(ov.preset) ? ov.preset : resolveEffectivePresetId(cfg);
    const base = getPreset(effectiveId);
    const customEp = cfg.customEpigraphs?.[effectiveId]?.trim();
    return customEp ? { ...base, epigraph: customEp } : base;
  }

  public clearManualPresetOverride(): void {
    const ov = this.getActiveLocalOverrides();
    if (!ov || !('preset' in ov)) return;
    const { preset: _dropped, ...rest } = ov;
    const remainingKeys = Object.keys(rest).filter((k) => k !== 'baseRevision');
    if (remainingKeys.length === 0) {
      this.overrides = null;
      saveLocalOverrides(null);
    } else {
      this.overrides = rest;
      saveLocalOverrides(this.overrides);
    }
  }

  public getActivityOverride(): ActivityOverride {
    return this.activityOverride;
  }

  public setActivityOverride(state: ActivityOverride): void {
    this.activityOverride = state;
    this.notify();
  }

  public applyExternalConfig(next: Partial<AstraConfig>): void {
    const prevRev = this.baseConfig.revision;
    const prevPreset = this.baseConfig.preset;
    const prevSchedule = this.baseConfig.schedule;
    const wasHydrated = this.hasHydrated;
    this.hasHydrated = true;

    this.baseConfig = {
      ...DEFAULT_ASTRA_CONFIG,
      ...next,
      homeStyle: next.homeStyle === 'obsidian-prism' ? 'obsidian-prism' : 'ad-astra',
      schedule: {
        ...DEFAULT_ASTRA_CONFIG.schedule,
        ...(next.schedule ?? {}),
      },
      telemetry: {
        ...DEFAULT_TELEMETRY_CONFIG,
        ...(next.telemetry ?? {}),
      },
      customEpigraphs: {
        ...(next.customEpigraphs ?? {}),
      },
    };
    if (this.baseConfig.revision !== prevRev) {
      const scheduleChanged =
        this.baseConfig.schedule.enabled !== prevSchedule.enabled ||
        this.baseConfig.schedule.dayPreset !== prevSchedule.dayPreset ||
        this.baseConfig.schedule.nightPreset !== prevSchedule.nightPreset ||
        this.baseConfig.schedule.dayStartHour !== prevSchedule.dayStartHour ||
        this.baseConfig.schedule.nightStartHour !== prevSchedule.nightStartHour;

      if (
        wasHydrated &&
        !scheduleChanged &&
        prevSchedule.enabled &&
        this.baseConfig.schedule.enabled &&
        next.preset &&
        next.preset !== prevPreset
      ) {
        this.overrides = {
          baseRevision: this.baseConfig.revision,
          preset: next.preset,
          enabled: true,
        };
        saveLocalOverrides(this.overrides);
      } else {
        this.overrides = null;
        saveLocalOverrides(null);
      }
    }
    this.notify();
  }

  public patchLocal(partial: Omit<LocalOverrides, 'baseRevision'>): AstraConfig {
    const current = this.overrides && this.overrides.baseRevision === this.baseConfig.revision
      ? this.overrides
      : { baseRevision: this.baseConfig.revision };
    this.overrides = { ...current, ...partial, baseRevision: this.baseConfig.revision };
    saveLocalOverrides(this.overrides);
    this.notify();
    return this.getConfig();
  }

  public cyclePreset(): PhaseId {
    const current = this.getActivePreset().id;
    const idx = PHASE_ORDER.indexOf(current);
    const next = PHASE_ORDER[(idx + 1) % PHASE_ORDER.length];
    this.patchLocal({ preset: next, enabled: true });
    return next;
  }

  public togglePolarity(): PhaseId {
    const current = this.getActivePreset().id;
    const pairMap: Record<PhaseId, PhaseId> = {
      lunar: 'starfield',
      starfield: 'lunar',
      rhine: 'stasis',
      stasis: 'rhine',
      monochrome: 'cathode',
      cathode: 'monochrome',
    };
    const next = pairMap[current] || 'starfield';
    this.patchLocal({ preset: next, enabled: true });
    return next;
  }

  public applyRootAttributes(effectiveHomeStyle = resolveHomeStyle(this.getConfig().homeStyle)): void {
    const root = document.documentElement;
    if (!root) return;
    const cfg = this.getConfig();
    const preset = this.getActivePreset();

    root.setAttribute('data-astra-engine', cfg.enabled ? 'on' : 'off');
    if (cfg.enabled) root.setAttribute('data-astra-home-style', effectiveHomeStyle);
    else root.removeAttribute('data-astra-home-style');
    root.setAttribute('data-astra-preset', preset.id);
    root.setAttribute('data-astra-density', cfg.density || 'standard');
    root.setAttribute('data-astra-motion', cfg.motion ? 'on' : 'off');
    if (cfg.lowPower) {
      root.setAttribute('data-astra-power', 'low');
    } else {
      root.removeAttribute('data-astra-power');
    }
    if (preset.polarity === 'dark') {
      root.setAttribute('data-astra-dark', '1');
    } else {
      root.removeAttribute('data-astra-dark');
    }
    if (cfg.enabled) {
      const fonts = resolveTypographyStacks(cfg.typography);
      root.style.setProperty('--astra-font-logo', fonts.logo);
      root.style.setProperty('--astra-font-ui', fonts.ui);
      root.style.setProperty('--astra-font-display', fonts.display);
      root.style.setProperty('--astra-font-mono', fonts.mono);
      root.style.setProperty('--astra-font-stamp', fonts.stamp);
      root.style.setProperty('--astra-font-serif', fonts.serif);
      root.style.setProperty('--astra-font-latin', fonts.latin);
      root.style.setProperty('--astra-font-cjk', fonts.cjk);
    } else {
      this.clearTypographyOverrides();
    }
  }

  public clearTypographyOverrides(): void {
    const root = document.documentElement;
    if (!root) return;
    for (const key of [
      '--astra-font-logo',
      '--astra-font-ui',
      '--astra-font-display',
      '--astra-font-mono',
      '--astra-font-stamp',
      '--astra-font-serif',
      '--astra-font-latin',
      '--astra-font-cjk',
    ]) {
      root.style.removeProperty(key);
    }
  }

  public listPresets(): PhasePreset[] {
    return PRESETS.map((p) => ({ ...p, palette: { ...p.palette } }));
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // Silent listener safeguard
      }
    });
  }
}
