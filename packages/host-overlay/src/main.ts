import './styles/index.css';
import type { AstraConfig, DensityId, PhaseId, PhasePreset } from '@ad-astra/design-tokens';
import {
  detectHostStreaming,
  resetTitleBarCache,
  syncNativeTitleBarOverlay,
} from './dom-adapters/host-adapter';
import { playRelaySound } from './effects/audio';
import { dismissBootSplash, hasBootedInSession, playBootSplash } from './effects/boot-splash';
import { CanvasFxController } from './effects/canvas-fx';
import { clearPhaseWave, playPhaseWave } from './effects/shockwave';
import { scanAndOverrideHostVars, type CssomSweepReport } from './theme-engine/cssom-sweeper';
import { AstraStateStore, type ActivityOverride } from './theme-engine/state';
import { refreshStageClock, syncEmptyHero, syncSidebarCrest, syncStageLayer } from './widgets/stage-and-chrome';
import { mountOrUpdateTopbarBadge } from './widgets/topbar-badge';

function safeRun<T>(label: string, fn: () => T): T | undefined {
  try {
    return fn();
  } catch (err) {
    console.warn(`[ad-astra] silent degradation in ${label}:`, err);
    return undefined;
  }
}

export interface AdAstraPublicApi {
  version: string;
  brand: string;
  enable: () => boolean;
  disable: () => boolean;
  toggle: () => boolean;
  setPreset: (presetId: PhaseId) => PhaseId;
  setMotion: (on: boolean) => boolean;
  setSound: (on: boolean) => boolean;
  setBootOnStart: (on: boolean) => boolean;
  setDensity: (density: DensityId) => DensityId;
  setConstellation: (on: boolean) => boolean;
  replayBoot: () => void;
  dismissBoot: () => void;
  setActivityState: (state: ActivityOverride) => void;
  getState: () => AstraConfig;
  listPresets: () => PhasePreset[];
  getSweepReport: () => CssomSweepReport;
  applyExternalConfig: (next: Partial<AstraConfig>) => void;
}

class AdAstraRuntime {
  private store = new AstraStateStore();
  private canvasFx = new CanvasFxController();
  private lastSweep: CssomSweepReport = {
    scannedSheets: 0,
    overriddenVars: [],
    skippedNonColorVars: [],
  };
  private lastHandledCommandId = '';
  private clockTimer = 0;
  private rafSyncId = 0;
  private observer: MutationObserver | null = null;
  private eventsBound = false;

  public start(): void {
    this.bindEvents();
    this.sync(false);
    this.startObserverAndClock();

    const cfg = this.store.getConfig();
    if (cfg.enabled && cfg.bootOnStart && !hasBootedInSession()) {
      safeRun('bootSplash', () => {
        playBootSplash(this.store.getActivePreset(), cfg.sound, cfg.motion);
      });
    }

    window.setTimeout(() => {
      safeRun('postHydrationSweep', () => {
        const current = this.store.getConfig();
        const preset = this.store.getActivePreset();
        this.lastSweep = scanAndOverrideHostVars(current.enabled, preset.palette);
        resetTitleBarCache();
        syncNativeTitleBarOverlay(current.enabled, preset);
      });
    }, 800);
  }

  public sync(withWave: boolean): void {
    const cfg = this.store.getConfig();
    const preset = this.store.getActivePreset();
    const manual = this.store.getActivityOverride();
    const streaming = manual ? manual === 'active' : detectHostStreaming();

    safeRun('rootAttrs', () => this.store.applyRootAttributes());
    safeRun('streamingAttr', () => {
      if (cfg.enabled && streaming) {
        document.documentElement.setAttribute('data-astra-streaming', '1');
      } else {
        document.documentElement.removeAttribute('data-astra-streaming');
      }
    });

    const report = safeRun('cssomSweep', () => scanAndOverrideHostVars(cfg.enabled, preset.palette));
    if (report) this.lastSweep = report;

    safeRun('stageLayer', () => syncStageLayer(cfg.enabled, preset));
    safeRun('canvasFx', () => {
      if (cfg.enabled && cfg.motion) {
        this.canvasFx.start(cfg.enabled, cfg.motion, () => this.store.getActivePreset());
      } else {
        this.canvasFx.stop();
      }
    });

    safeRun('sidebarCrest', () => syncSidebarCrest(cfg.enabled));
    safeRun('emptyHero', () => syncEmptyHero(cfg.enabled, cfg.constellation, preset));
    safeRun('topbarBadge', () =>
      mountOrUpdateTopbarBadge(cfg.enabled, streaming, preset, {
        onCyclePhase: () => {
          this.store.cyclePreset();
          playRelaySound(this.store.getConfig().sound, 'phase');
          this.sync(true);
        },
        onToggleEnabled: () => {
          const next = !this.store.getConfig().enabled;
          this.store.patchLocal({ enabled: next });
          playRelaySound(this.store.getConfig().sound, next ? 'on' : 'off');
          this.sync(next);
        },
      })
    );

    safeRun('titlebarOverlay', () => syncNativeTitleBarOverlay(cfg.enabled, preset));

    if (withWave && cfg.enabled) {
      safeRun('shockwave', () => playPhaseWave(cfg.enabled, cfg.motion));
    }
    if (!cfg.enabled) {
      safeRun('dismissEffects', () => {
        dismissBootSplash(true, cfg.motion);
        clearPhaseWave();
      });
    }
  }

  public getApi(): AdAstraPublicApi {
    return {
      version: '3.0.0',
      brand: 'Ad Astra',
      enable: () => {
        this.store.patchLocal({ enabled: true });
        this.sync(true);
        return true;
      },
      disable: () => {
        this.store.patchLocal({ enabled: false });
        this.sync(false);
        return false;
      },
      toggle: () => {
        const next = !this.store.getConfig().enabled;
        this.store.patchLocal({ enabled: next });
        this.sync(next);
        return next;
      },
      setPreset: (presetId: PhaseId) => {
        this.store.patchLocal({ preset: presetId, enabled: true });
        this.sync(true);
        return this.store.getConfig().preset;
      },
      setMotion: (on: boolean) => {
        this.store.patchLocal({ motion: !!on });
        this.sync(false);
        return !!on;
      },
      setSound: (on: boolean) => {
        this.store.patchLocal({ sound: !!on });
        return !!on;
      },
      setBootOnStart: (on: boolean) => {
        this.store.patchLocal({ bootOnStart: !!on });
        return !!on;
      },
      setDensity: (density: DensityId) => {
        this.store.patchLocal({ density });
        this.sync(false);
        return density;
      },
      setConstellation: (on: boolean) => {
        this.store.patchLocal({ constellation: !!on });
        this.sync(false);
        return !!on;
      },
      replayBoot: () => {
        const cfg = this.store.getConfig();
        if (!cfg.enabled) {
          this.store.patchLocal({ enabled: true });
          this.sync(false);
        }
        playBootSplash(this.store.getActivePreset(), this.store.getConfig().sound, this.store.getConfig().motion);
      },
      dismissBoot: () => dismissBootSplash(false, this.store.getConfig().motion),
      setActivityState: (state: ActivityOverride) => {
        this.store.setActivityOverride(state);
        this.sync(false);
      },
      getState: () => this.store.getConfig(),
      listPresets: () => this.store.listPresets(),
      getSweepReport: () => ({
        scannedSheets: this.lastSweep.scannedSheets,
        overriddenVars: [...this.lastSweep.overriddenVars],
        skippedNonColorVars: [...this.lastSweep.skippedNonColorVars],
      }),
      applyExternalConfig: (next: Partial<AstraConfig>) => {
        this.store.applyExternalConfig(next);
        this.sync(false);
        const cmd = next.pendingCommand;
        if (
          cmd &&
          cmd.type === 'replay_boot' &&
          cmd.id !== this.lastHandledCommandId &&
          Date.now() - cmd.issuedAt < 15_000
        ) {
          this.lastHandledCommandId = cmd.id;
          playBootSplash(this.store.getActivePreset(), this.store.getConfig().sound, this.store.getConfig().motion);
        }
      },
    };
  }

  private bindEvents(): void {
    if (this.eventsBound) return;
    this.eventsBound = true;

    window.addEventListener(
      'mousemove',
      (e) => {
        const cfg = this.store.getConfig();
        if (!cfg.enabled || !cfg.motion) return;
        const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
        const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5;
        this.canvasFx.setMouseOffset(nx, ny);
      },
      { passive: true }
    );

    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && document.getElementById('adastra-splash-root')) {
          e.preventDefault();
          dismissBootSplash(false, this.store.getConfig().motion);
          return;
        }
        if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey) {
          const k = String(e.key || '').toUpperCase();
          if (k === 'A') {
            e.preventDefault();
            const next = !this.store.getConfig().enabled;
            this.store.patchLocal({ enabled: next });
            playRelaySound(this.store.getConfig().sound, next ? 'on' : 'off');
            this.sync(next);
          } else if (k === 'B') {
            e.preventDefault();
            this.getApi().replayBoot();
          } else if (k === 'P') {
            e.preventDefault();
            this.store.cyclePreset();
            playRelaySound(this.store.getConfig().sound, 'phase');
            this.sync(true);
          }
        }
      },
      true
    );

    document.addEventListener('visibilitychange', () => {
      document.documentElement.classList.toggle('adastra-paused', document.hidden);
      const cfg = this.store.getConfig();
      if (document.hidden) {
        this.canvasFx.stop();
      } else {
        this.canvasFx.start(cfg.enabled, cfg.motion, () => this.store.getActivePreset());
      }
    });
  }

  private startObserverAndClock(): void {
    if (!this.observer && document.body) {
      this.observer = new MutationObserver(() => {
        if (this.rafSyncId) return;
        this.rafSyncId = window.requestAnimationFrame(() => {
          this.rafSyncId = 0;
          const cfg = this.store.getConfig();
          const preset = this.store.getActivePreset();
          const manual = this.store.getActivityOverride();
          const streaming = manual ? manual === 'active' : detectHostStreaming();

          safeRun('obsSidebar', () => syncSidebarCrest(cfg.enabled));
          safeRun('obsHero', () => syncEmptyHero(cfg.enabled, cfg.constellation, preset));
          safeRun('obsBadge', () =>
            mountOrUpdateTopbarBadge(cfg.enabled, streaming, preset, {
              onCyclePhase: () => {
                this.store.cyclePreset();
                playRelaySound(this.store.getConfig().sound, 'phase');
                this.sync(true);
              },
              onToggleEnabled: () => {
                const next = !this.store.getConfig().enabled;
                this.store.patchLocal({ enabled: next });
                playRelaySound(this.store.getConfig().sound, next ? 'on' : 'off');
                this.sync(next);
              },
            })
          );
        });
      });

      this.observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'data-selected', 'aria-selected'],
      });
    }

    if (!this.clockTimer) {
      this.clockTimer = window.setInterval(() => {
        safeRun('clockTick', () => refreshStageClock());
      }, 1000);
    }
  }
}

const runtime = new AdAstraRuntime();
const api = runtime.getApi();

const win = window as unknown as {
  __AD_ASTRA__?: AdAstraPublicApi;
  __ASTRA_ENGINE__?: AdAstraPublicApi;
};
win.__AD_ASTRA__ = api;
win.__ASTRA_ENGINE__ = api;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => runtime.start(), { once: true });
} else {
  runtime.start();
}
