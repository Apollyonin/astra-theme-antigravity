import { resetHistory } from './dom-adapters/history';
import { resolveHomeStyle } from './dom-adapters/selectors';
import {
  showMandatoryUpdateBanner, previewMandatoryUpdateBanner, dismissMandatoryUpdateBanner, disposeUpdateBanner,
} from './widgets/update-banner';
import { syncHomeTerminal } from './widgets/home-terminal';
import './layout-shell/index.css';
import type { AstraConfig, DensityId, PhaseId, PhasePreset } from '@ad-astra/design-tokens';
import {
  detectHostStreaming,
  resetTitleBarCache,
  syncNativeTitleBarOverlay,
} from './dom-adapters/host-adapter';
import { HostDomObserver } from './dom-adapters/host-observer';
import { canReuseWorkstation, invalidateGeometryCache, hasDetachedCrtMonitor, isInternalResizePulse, syncComposerVeils, syncSidebarTaskStatuses, tagHostModules } from './dom-adapters/host-tagger';
import {
  getCachedSshRemoteInfo,
  refreshSshRemoteInfo,
  resetSshRemoteCache,
  syncSshRemoteRootAttr,
  type SshRemoteInfo,
} from './dom-adapters/ssh-remote';
import { copyLayoutSnapshotToClipboard } from './dom-adapters/layout-snapshot';
import { playRelaySound } from './effects/audio';
import { dismissBootSplash, hasBootedInSession, playBootSplash } from './effects/boot-splash';
import { CanvasFxController, isPrefersReducedMotion } from './effects/canvas-fx';
import {
  clearCrtTransition,
  playCrtViewTransition,
  type CrtTransitionKind,
} from './effects/crt-transition';
import {
  clearLoginTransition,
  playLoginTransition,
  type LoginTransitionPhase,
} from './effects/login-transition';
import { clearPhaseWave, playPhaseWave } from './effects/shockwave';
import { ConfigBridge, type DeployBootstrapMeta } from './theme-engine/config-bridge';
import { scanAndOverrideHostVars, type CssomSweepReport } from './theme-engine/cssom-sweeper';
import { ScheduleWatcher } from './theme-engine/schedule-watcher';
import { AstraStateStore, type ActivityOverride } from './theme-engine/state';
import { refreshStageClock, syncEmptyHero, syncSidebarCrest, syncStageLayer } from './widgets/stage-and-chrome';
import { resetObsidianPrismInterop, syncObsidianPrismInterop } from './widgets/prism-interop';
import { resetTelemetryInterop, syncTelemetryInterop } from './widgets/telemetry-interop';
import { mountOrUpdateTopbarBadge, resetTopbarBadgeCache } from './widgets/topbar-badge';
import { syncLoginHud, syncVintageDecks } from './widgets/vintage-decks';

const AUTH_HANDOFF_KEY = 'adastra-engine:auth-handoff:v1';

function markAuthHandoff(): void {
  try {
    window.sessionStorage?.setItem(AUTH_HANDOFF_KEY, String(Date.now()));
  } catch {
    // Ignore storage restriction
  }
}

function consumeRecentAuthHandoff(): boolean {
  try {
    const raw = window.sessionStorage?.getItem(AUTH_HANDOFF_KEY);
    if (!raw) return false;
    window.sessionStorage?.setItem(AUTH_HANDOFF_KEY, '');
    const ts = Number(raw);
    return Number.isFinite(ts) && ts > 0 && Date.now() - ts < 60000;
  } catch {
    return false;
  }
}

function recordAstraError(label: string, err: unknown): void {
  try {
    const win = window as unknown as { __AD_ASTRA_ERRORS__?: string[] };
    const list = (win.__AD_ASTRA_ERRORS__ = win.__AD_ASTRA_ERRORS__ || []);
    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    list.push(`${label}: ${msg}`);
    if (list.length > 10) list.shift();
  } catch {
    // Ignore diagnostics failure
  }
}

function safeRun<T>(label: string, fn: () => T): T | undefined {
  try {
    return fn();
  } catch (err) {
    console.warn(`[ad-astra] silent degradation in ${label}:`, err);
    recordAstraError(label, err);
    return undefined;
  }
}

export interface AdAstraPublicApi {
  showMandatoryUpdateBanner: typeof showMandatoryUpdateBanner;
  previewMandatoryUpdateBanner: typeof previewMandatoryUpdateBanner;
  dismissMandatoryUpdateBanner: typeof dismissMandatoryUpdateBanner;
  version: string;
  brand: string;
  enable: () => boolean;
  disable: () => boolean;
  toggle: () => boolean;
  setPreset: (presetId: PhaseId) => PhaseId;
  togglePolarity: () => PhaseId;
  setMotion: (on: boolean) => boolean;
  setLowPower: (on: boolean) => boolean;
  setSound: (on: boolean) => boolean;
  setBootOnStart: (on: boolean) => boolean;
  setDensity: (density: DensityId) => DensityId;
  setConstellation: (on: boolean) => boolean;
  replayBoot: () => void;
  dismissBoot: () => void;
  triggerCrtTransition?: (kind?: CrtTransitionKind) => void;
  triggerLoginTransition?: (phase?: LoginTransitionPhase) => void;
  setActivityState: (state: ActivityOverride) => void;
  getState: () => AstraConfig;
  listPresets: () => PhasePreset[];
  getSweepReport: () => CssomSweepReport;
  getBootstrapMeta: () => DeployBootstrapMeta;
  getSshRemoteInfo: () => SshRemoteInfo;
  copyLayoutSnapshot: () => Promise<boolean>;
  applyExternalConfig: (next: Partial<AstraConfig>) => void;
  __applyExternalConfig: (next: Partial<AstraConfig>) => void;
}

class AdAstraRuntime {
  private store = new AstraStateStore();
  private bridge = new ConfigBridge();
  private canvasFx = new CanvasFxController();
  private domObserver = new HostDomObserver();
  private scheduleWatcher = new ScheduleWatcher();
  private lastSweep: CssomSweepReport = {
    scannedSheets: 0,
    overriddenVars: [],
    skippedNonColorVars: [],
  };
  private clockTimer = 0;
  private hydrationTimer = 0;
  private deckHydrationTimer = 0;
  private authStateTimer = 0;
  private interactTimer = 0;
  private geometryTimer = 0;
  private geometryFrame = 0;
  private resizeDebounceTimer = 0;
  private lastViewMode: 'none' | 'login' | 'loading' | 'workstation' = 'none';
  private lastPrismPresetId = '';
  private prismResizePulse = false;
  private prismRimRaf = 0;
  private eventsBound = false;
  private eventAbort: AbortController | null = null;

  private beginInteractionYield(durationMs = 360): void {
    const docEl = document.documentElement;
    if (!docEl) return;
    docEl.classList.add('adastra-interacting');
    this.canvasFx.pauseFor(durationMs);
    if (this.interactTimer) {
      window.clearTimeout(this.interactTimer);
    }
    this.interactTimer = window.setTimeout(() => {
      this.interactTimer = 0;
      document.documentElement?.classList.remove('adastra-interacting');
    }, durationMs);
  }

  // Store updates stay synchronous. Clicks during capture share one render
  // of the latest phase, including changes received from Studio.
  private phaseTransition?: ViewTransition;
  private phasePending = false;

  private transitionPhase(): void {
    const cfg = this.store.getConfig();
    if (this.booting || !cfg.enabled || !cfg.motion || cfg.lowPower || document.hidden ||
        isPrefersReducedMotion() || !document.startViewTransition ||
        !CSS.supports('selector(:active-view-transition-type(astra-phase))')) {
      this.sync(true);
      return;
    }
    if (this.phasePending) return;
    if (!this.phaseTransition && document.documentElement.matches(':active-view-transition')) {
      this.sync(true);
      return;
    }
    this.phaseTransition?.skipTransition();
    this.phasePending = true;
    const update = () => {
      if (!this.phasePending) return;
      this.phasePending = false;
      this.sync(true);
    };
    try {
      const transition = document.startViewTransition({ types: ['astra-phase'], update });
      this.phaseTransition = transition;
      void transition.ready.catch(() => {}); // A newer click can skip the animation.
      const release = () => {
        if (this.phaseTransition === transition) this.phaseTransition = undefined;
      };
      void transition.finished.then(release, release);
    } catch {
      update();
    }
  }

  public dispose(): void {
    this.phasePending = false;
    this.phaseTransition?.skipTransition();
    disposeUpdateBanner();
    this.domObserver.stop();
    resetHistory();
    window.clearTimeout(this.geometryTimer);
    window.cancelAnimationFrame(this.geometryFrame);
    syncHomeTerminal(false);
    syncComposerVeils(false);
    this.eventAbort?.abort();
    this.eventAbort = null;
    dismissBootSplash(true, false);
    this.canvasFx.stop();
    this.scheduleWatcher.stop();
    clearCrtTransition();
    clearLoginTransition();
    if (this.authStateTimer) {
      window.clearTimeout(this.authStateTimer);
      this.authStateTimer = 0;
    }
    if (this.interactTimer) {
      window.clearTimeout(this.interactTimer);
      this.interactTimer = 0;
    }
    if (this.resizeDebounceTimer) {
      window.clearTimeout(this.resizeDebounceTimer);
      this.resizeDebounceTimer = 0;
    }
    if (this.prismRimRaf) {
      window.cancelAnimationFrame(this.prismRimRaf);
      this.prismRimRaf = 0;
    }
    this.lastPrismPresetId = '';
    this.prismResizePulse = false;
    resetObsidianPrismInterop();
    resetTelemetryInterop();
    resetSshRemoteCache();
    document.documentElement.classList.remove('adastra-interacting');
    document.documentElement.classList.remove('adastra-unfocused');
    this.store.clearTypographyOverrides();
    document.documentElement.removeAttribute('data-astra-login-state');
    if (this.clockTimer) {
      window.clearInterval(this.clockTimer);
      this.clockTimer = 0;
    }
    if (this.hydrationTimer) {
      window.clearTimeout(this.hydrationTimer);
      this.hydrationTimer = 0;
    }
    if (this.deckHydrationTimer) {
      window.clearTimeout(this.deckHydrationTimer);
      this.deckHydrationTimer = 0;
    }

    this.eventsBound = false;
  }

  public start(): void {
    safeRun('hydrateBootstrap', () => this.bridge.hydrateFromBootstrap(this.store));
    safeRun('bindEvents', () => this.bindEvents());
    let initialized = false;
    const hydrate = () => {
      safeRun('initialSync', () => this.sync(false));
      const update = window.__AD_ASTRA_MANDATORY_UPDATE__;
      if (update) safeRun('mandatoryUpdate', () => showMandatoryUpdateBanner(update));
      if (initialized) return;
      initialized = true;
      safeRun('startWatchers', () => this.startWatchers());
      this.scheduleHydrationChecks();
    };
    window.addEventListener('adastra-splash-ended', hydrate, { signal: this.eventAbort?.signal });

    const cfg = this.store.getConfig();
    const willBoot = cfg.enabled && cfg.bootOnStart && !hasBootedInSession();
    if (willBoot) {
      safeRun('bootTheme', () => this.store.applyRootAttributes());
      safeRun('bootSplash', () => {
        playBootSplash(this.store.getActivePreset(), cfg.sound, cfg.motion);
      });
    }

    if (!initialized && !this.booting) hydrate();
  }

  private get booting(): boolean {
    return document.documentElement.classList.contains('adastra-booting');
  }

  private scheduleHydrationChecks(): void {
    const sweep = () => {
      if (this.booting) return;
      window.clearTimeout(this.hydrationTimer);
      this.hydrationTimer = 0;
      safeRun('postHydrationSweep', () => {
        const current = this.store.getConfig();
        const preset = this.store.getActivePreset();
        this.lastSweep = scanAndOverrideHostVars(
          current.enabled,
          preset.palette,
          preset.polarity === 'dark'
        );
        resetTitleBarCache();
        syncNativeTitleBarOverlay(current.enabled, preset);
        tagHostModules(current.enabled);
        this.syncVintageDecksState(current.enabled, this.resolveStreamingState(), preset);
        this.syncSshRemoteState(true);
      });
    };
    this.hydrationTimer = window.setTimeout(sweep, 800);
    this.deckHydrationTimer = window.setTimeout(() => {
      this.deckHydrationTimer = 0;
      if (this.booting) return;
      safeRun('deckHydrationRecheck', () => {
        const current = this.store.getConfig();
        const host = document.getElementById('adastra-command-deck-host');
        const rail = host?.shadowRoot?.getElementById('keycap-rail');
        if (current.enabled && (!rail || rail.children.length === 0)) {
          const preset = this.store.getActivePreset();
          tagHostModules(current.enabled);
          this.syncVintageDecksState(current.enabled, this.resolveStreamingState(), preset);
        }
      });
    }, 2500);
  }

  public sync(withWave: boolean): void {
    // A direct API/config update supersedes a queued visual update.
    if (this.phasePending) {
      this.phasePending = false;
      this.phaseTransition?.skipTransition();
    }
    if (this.booting) {
      if (!this.store.getConfig().enabled) dismissBootSplash(true, false);
      return;
    }
    const cfg = this.store.getConfig();
    const preset = this.store.getActivePreset();
    const streaming = Boolean(safeRun('resolveStreaming', () => this.resolveStreamingState()));

    const effectiveHomeStyle = resolveHomeStyle(cfg.homeStyle);
    const root = document.documentElement;
    const reuseGeometry = withWave && cfg.enabled && root.dataset.astraEngine === 'on' &&
      root.dataset.astraPreset !== preset.id &&
      root.dataset.astraDensity === cfg.density && root.dataset.astraHomeStyle === effectiveHomeStyle;
    safeRun('rootAttrs', () => this.store.applyRootAttributes(effectiveHomeStyle));
    safeRun('syncStreaming', () => this.syncStreamingAttr(cfg.enabled, streaming));

    const report = safeRun('cssomSweep', () =>
      scanAndOverrideHostVars(cfg.enabled, preset.palette, preset.polarity === 'dark')
    );
    if (report) this.lastSweep = report;

    const sshInfo = getCachedSshRemoteInfo();
    const sshHost = cfg.enabled && sshInfo.isRemote ? sshInfo.host : null;
    safeRun('sshRootAttr', () => syncSshRemoteRootAttr(cfg.enabled, sshInfo));
    safeRun('stageLayer', () => syncStageLayer(cfg.enabled, preset, sshHost));
    safeRun('canvasFx', () => {
      if (cfg.enabled) {
        this.canvasFx.start(
          cfg.enabled,
          cfg.motion,
          () => this.store.getActivePreset(),
          Boolean(cfg.lowPower)
        );
        if (cfg.lowPower) {
          const stage = document.getElementById('adastra-stage-layer');
          if (stage) {
            stage.style.setProperty('--astra-mx', '0');
            stage.style.setProperty('--astra-my', '0');
          }
        }
      } else {
        this.canvasFx.stop(true);
      }
    });

    // The observer owns structural changes. Do not walk the transcript again
    // when a user cycles palettes on an already measured workstation.
    if (!reuseGeometry || !canReuseWorkstation()) {
      safeRun('hostTagger', () => tagHostModules(cfg.enabled));
    }
    safeRun('sidebarCrest', () => syncSidebarCrest(cfg.enabled));
    safeRun('vintageDecks', () => this.syncVintageDecksState(cfg.enabled, streaming, preset));
    safeRun('loginHud', () => this.syncLoginHudState(cfg.enabled, preset));
    safeRun('viewTransitions', () => this.syncViewTransitions(cfg.enabled, cfg.motion, cfg.sound, preset));
    this.syncHome(cfg, preset, effectiveHomeStyle);
    safeRun('topbarBadge', () => this.syncTopbarBadge(cfg.enabled, streaming, preset));
    safeRun('titlebarOverlay', () => syncNativeTitleBarOverlay(cfg.enabled, preset));
    safeRun('prismRimSync', () => this.notifyPrismRimRadiusChange(cfg.enabled, preset.id));
    safeRun('telemetryInterop', () => syncTelemetryInterop(cfg.enabled, preset, cfg.telemetry));
    safeRun('scheduleBaseline', () => this.scheduleWatcher.syncBaseline(this.store));
    if (cfg.enabled) {
      safeRun('sshRemoteRefresh', () => this.syncSshRemoteState(false));
    }

    if (!cfg.motion || isPrefersReducedMotion()) {
      clearPhaseWave();
      clearCrtTransition();
    } else if (withWave && cfg.enabled) {
      this.canvasFx.pauseFor(300);
      safeRun('shockwave', () => playPhaseWave(cfg.enabled, cfg.motion, preset));
    }
    if (!cfg.enabled) {
      safeRun('dismissEffects', () => {
        dismissBootSplash(true, cfg.motion);
        clearPhaseWave();
        clearCrtTransition();
        clearLoginTransition();
        document.documentElement.removeAttribute('data-astra-login-state');
      });
    }
  }

  private syncViewTransitions(
    enabled: boolean,
    motion: boolean,
    sound: boolean,
    preset: PhasePreset
  ): void {
    if (!enabled) {
      this.lastViewMode = 'none';
      clearLoginTransition();
      return;
    }

    const viewAttr = document.documentElement.getAttribute('data-astra-view');
    const hasWs = Boolean(document.querySelector('[data-astra-shell="workstation"]'));
    const nextMode: 'none' | 'login' | 'loading' | 'workstation' =
      viewAttr === 'login' ? 'login' : viewAttr === 'loading' ? 'loading' : hasWs ? 'workstation' : 'none';

    if (nextMode === this.lastViewMode) return;
    const prevMode = this.lastViewMode;
    this.lastViewMode = nextMode;

    if (nextMode === 'login') {
      markAuthHandoff();
    } else if (nextMode === 'loading') {
      markAuthHandoff();
      if (prevMode === 'login') {
        playLoginTransition('loading-enter', preset, enabled, motion);
      }
    } else if (nextMode === 'workstation') {
      const fromRecentAuth = consumeRecentAuthHandoff();
      const splashActive = document.documentElement.classList.contains('adastra-booting');
      if ((prevMode === 'login' || prevMode === 'loading' || fromRecentAuth) && !splashActive) {
        document.documentElement.removeAttribute('data-astra-login-state');
        playLoginTransition('workstation-enter', preset, enabled, motion);
        playRelaySound(sound, 'phase');
      }
    }
  }

  private notifyPrismRimRadiusChange(enabled: boolean, presetId: PhaseId): void {
    const docEl = document.documentElement;
    if (!docEl.hasAttribute('data-ag-cs-style') && !docEl.hasAttribute('data-ag-prism')) {
      return;
    }
    if (!enabled) {
      this.lastPrismPresetId = '';
      return;
    }
    if (presetId === this.lastPrismPresetId) return;
    this.lastPrismPresetId = presetId;

    if (this.prismRimRaf) {
      window.cancelAnimationFrame(this.prismRimRaf);
    }
    this.prismRimRaf = window.requestAnimationFrame(() => {
      this.prismRimRaf = 0;
      this.prismResizePulse = true;
      try {
        window.dispatchEvent(new Event('resize'));
        window.dispatchEvent(new Event('ag-prism-composer-geom-dirty'));
        (window as unknown as { __agPrismRimSync?: () => void }).__agPrismRimSync?.();
      } catch {
        // Silent degradation
      } finally {
        this.prismResizePulse = false;
      }
    });
  }

  private resolveStreamingState(): boolean {
    const manual = this.store.getActivityOverride();
    return manual ? manual === 'active' : detectHostStreaming();
  }

  private syncStreamingAttr(enabled: boolean, streaming: boolean): void {
    if (enabled && streaming) {
      document.documentElement.setAttribute('data-astra-streaming', '1');
      if (!this.store.getConfig().lowPower) {
        this.canvasFx.wake();
      }
    } else {
      document.documentElement.removeAttribute('data-astra-streaming');
    }
  }

  private syncTopbarBadge(enabled: boolean, streaming: boolean, preset: PhasePreset): void {
    mountOrUpdateTopbarBadge(enabled, streaming, preset, {
      onCyclePhase: () => {
        this.store.cyclePreset();
        playRelaySound(this.store.getConfig().sound, 'phase');
        this.transitionPhase();
      },
      onToggleEnabled: () => {
        const next = !this.store.getConfig().enabled;
        this.store.patchLocal({ enabled: next });
        playRelaySound(this.store.getConfig().sound, next ? 'on' : 'off');
        this.sync(next);
      },
    });
  }

  private syncLoginHudState(enabled: boolean, preset: PhasePreset): void {
    syncLoginHud(enabled, preset, {
      onCyclePhase: () => {
        this.store.cyclePreset();
        playRelaySound(this.store.getConfig().sound, 'phase');
        this.transitionPhase();
      },
      onTogglePolarity: () => {
        this.store.togglePolarity();
        playRelaySound(this.store.getConfig().sound, 'phase');
        this.transitionPhase();
      },
      onToggleEnabled: () => {
        const next = !this.store.getConfig().enabled;
        this.store.patchLocal({ enabled: next });
        playRelaySound(this.store.getConfig().sound, next ? 'on' : 'off');
        this.sync(next);
      },
    });
  }

  private syncSshRemoteState(force = false): void {
    void refreshSshRemoteInfo((info) => {
      if (this.booting) return;
      const cfg = this.store.getConfig();
      const preset = this.store.getActivePreset();
      const host = cfg.enabled && info.isRemote ? info.host : null;
      safeRun('sshRootAttr', () => syncSshRemoteRootAttr(cfg.enabled, info));
      safeRun('sshStageLayer', () => syncStageLayer(cfg.enabled, preset, host));
      safeRun('sshDecks', () => this.syncVintageDecksState(cfg.enabled, this.resolveStreamingState(), preset));
    }, force);
  }

  private syncVintageDecksState(enabled: boolean, streaming: boolean, preset: PhasePreset): void {
    const sshInfo = getCachedSshRemoteInfo();
    const sshHost = enabled && sshInfo.isRemote ? sshInfo.host : null;
    syncVintageDecks(enabled, streaming, preset, {
      onCyclePhase: () => {
        this.store.cyclePreset();
        playRelaySound(this.store.getConfig().sound, 'phase');
        this.transitionPhase();
      },
      onTogglePolarity: () => {
        this.store.togglePolarity();
        playRelaySound(this.store.getConfig().sound, 'phase');
        this.transitionPhase();
      },
      onToggleEnabled: () => {
        const next = !this.store.getConfig().enabled;
        this.store.patchLocal({ enabled: next });
        playRelaySound(this.store.getConfig().sound, next ? 'on' : 'off');
        this.sync(next);
      },
      onKeyClick: () => {
        playRelaySound(this.store.getConfig().sound, 'phase');
      },
      onViewSwitch: (kind) => {
        this.refreshPaneGeometry();
        const cfg = this.store.getConfig();
        playCrtViewTransition(cfg.enabled, cfg.motion, kind, this.store.getActivePreset());
      },
    }, sshHost);
  }

  private syncHome(cfg: AstraConfig, preset: PhasePreset, effectiveHomeStyle = resolveHomeStyle(cfg.homeStyle)): void {
    safeRun('prismInterop', () => syncObsidianPrismInterop(cfg.enabled, preset, effectiveHomeStyle));
    safeRun('homeTerminal', () => syncHomeTerminal(cfg.enabled, preset, effectiveHomeStyle));
    safeRun('emptyHero', () => syncEmptyHero(cfg.enabled, cfg.constellation, preset, effectiveHomeStyle));
  }

  private refreshPaneGeometry(): void {
    // Deck callbacks run before the proxied native click. Read after navigation,
    // then again once the host has mounted its replacement content.
    invalidateGeometryCache();
    const measure = () => {
      if (this.booting || !this.store.getConfig().enabled) return;
      safeRun('paneGeometry', () => tagHostModules(true));
    };
    window.cancelAnimationFrame(this.geometryFrame);
    window.clearTimeout(this.geometryTimer);
    this.geometryFrame = window.requestAnimationFrame(measure);
    this.geometryTimer = window.setTimeout(() => {
      if (!this.booting && this.store.getConfig().enabled) {
        safeRun('paneGeometry', () => tagHostModules(true, { skipUnchangedGeometry: true }));
      }
    }, 120);
  }

  private applyExternal(next: Partial<AstraConfig>): void {
    const outcome = safeRun('applyExternalConfig', () =>
      this.bridge.applyExternalConfig(this.store, next)
    );
    if (outcome?.phaseChanged && !outcome.commandToRun) {
      this.transitionPhase();
    } else {
      this.sync(Boolean(outcome?.phaseChanged));
    }

    if (outcome?.phaseChanged) {
      playRelaySound(this.store.getConfig().sound, 'phase');
    }

    if (outcome?.commandToRun === 'replay_boot') {
      const cfg = this.store.getConfig();
      if (!cfg.enabled) {
        this.store.patchLocal({ enabled: true });
        this.sync(false);
      }
      playBootSplash(this.store.getActivePreset(), this.store.getConfig().sound, this.store.getConfig().motion);
    } else if (outcome?.commandToRun === 'test_shockwave') {
      const cfg = this.store.getConfig();
      playPhaseWave(cfg.enabled, cfg.motion, this.store.getActivePreset());
    }
  }

  public getApi(): AdAstraPublicApi {
    const applyExternalBound = (next: Partial<AstraConfig>): void => {
      this.applyExternal(next);
    };

    return {
      version: '1.3.2.5',
      brand: 'Ad Astra',
      showMandatoryUpdateBanner,
      previewMandatoryUpdateBanner,
      dismissMandatoryUpdateBanner,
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
      togglePolarity: () => {
        const next = this.store.togglePolarity();
        playRelaySound(this.store.getConfig().sound, 'phase');
        this.sync(true);
        return next;
      },
      setMotion: (on: boolean) => {
        this.store.patchLocal({ motion: !!on });
        this.sync(false);
        return !!on;
      },
      setLowPower: (on: boolean) => {
        this.store.patchLocal({ lowPower: !!on });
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
      dismissBoot: () => dismissBootSplash(true, this.store.getConfig().motion),
      triggerCrtTransition: (kind: CrtTransitionKind = 'chat') => {
        const cfg = this.store.getConfig();
        playCrtViewTransition(cfg.enabled, cfg.motion, kind, this.store.getActivePreset());
      },
      triggerLoginTransition: (phase: LoginTransitionPhase = 'workstation-enter') => {
        const cfg = this.store.getConfig();
        playLoginTransition(phase, this.store.getActivePreset(), cfg.enabled, cfg.motion);
      },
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
      getBootstrapMeta: () => this.bridge.getDeployMeta(),
      getSshRemoteInfo: () => getCachedSshRemoteInfo(),
      copyLayoutSnapshot: () => copyLayoutSnapshotToClipboard(),
      applyExternalConfig: applyExternalBound,
      __applyExternalConfig: applyExternalBound,
    };
  }

  private bindEvents(): void {
    if (this.eventsBound) return;
    this.eventsBound = true;
    this.eventAbort = new AbortController();
    const { signal } = this.eventAbort;

    // Coalesce high-frequency pointer events before reading configuration,
    // viewport dimensions or touching any rendering state.
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let mouseRaf = 0;
    let pointerX = 0;
    let pointerY = 0;
    let prevStageMx = 0;
    let prevStageMy = 0;
    signal.addEventListener('abort', () => window.cancelAnimationFrame(mouseRaf), { once: true });
    window.addEventListener('mousemove', (event) => {
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (mouseRaf) return;
      mouseRaf = window.requestAnimationFrame(() => {
        mouseRaf = 0;
        const root = document.documentElement;
        if (this.booting || root.dataset.astraEngine !== 'on' || root.dataset.astraMotion !== 'on' ||
            root.dataset.astraPower === 'low' || root.classList.contains('adastra-interacting') ||
            reducedMotion.matches) return;
        const nx = pointerX / Math.max(1, window.innerWidth) - 0.5;
        const ny = pointerY / Math.max(1, window.innerHeight) - 0.5;
        this.canvasFx.setMouseOffset(nx, ny);
        const mx = Math.max(-1, Math.min(1, nx * 2));
        const my = Math.max(-1, Math.min(1, ny * 2));
        if (Math.abs(mx - prevStageMx) < 0.008 && Math.abs(my - prevStageMy) < 0.008) return;
        const stage = document.getElementById('adastra-stage-layer');
        if (!stage) return;
        prevStageMx = mx;
        prevStageMy = my;
        stage.style.setProperty('--astra-mx', mx.toFixed(3));
        stage.style.setProperty('--astra-my', my.toFixed(3));
      });
    }, { passive: true, signal });

    // Inertial scrolling continues after wheel/touch input ends. Yield the
    // decorative canvas without changing root styles or delaying host input.
    document.addEventListener('scroll', () => this.canvasFx.pauseFor(120),
      { passive: true, capture: true, signal });

    window.addEventListener(
      'focus',
      () => {
        document.documentElement.classList.remove('adastra-unfocused');
        this.canvasFx.setWindowFocused(true);
        safeRun('focusClock', () => refreshStageClock());
        if (this.store.getConfig().enabled) {
          safeRun('focusSshRemote', () => this.syncSshRemoteState(false));
        }
      },
      { signal }
    );
    window.addEventListener(
      'blur',
      () => {
        document.documentElement.classList.add('adastra-unfocused');
        this.canvasFx.setWindowFocused(false);
      },
      { signal }
    );

    document.addEventListener(
      'keydown',
      (e) => {
        const keyCfg = this.store.getConfig();
        if (keyCfg.enabled && keyCfg.motion && !keyCfg.lowPower) {
          this.canvasFx.wake();
        }
        if ((e.ctrlKey || e.metaKey) && !e.altKey) {
          const k = String(e.key || '').toLowerCase();
          if (k === 'n' && !e.shiftKey) {
            const cfg = this.store.getConfig();
            playCrtViewTransition(cfg.enabled, cfg.motion, 'chat', this.store.getActivePreset());
          } else if (e.key === ',') {
            const cfg = this.store.getConfig();
            playCrtViewTransition(cfg.enabled, cfg.motion, 'settings', this.store.getActivePreset());
          }
        }
        if (e.key === 'Escape' && document.getElementById('adastra-splash-root')) {
          e.preventDefault();
          dismissBootSplash(true, this.store.getConfig().motion);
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
            this.transitionPhase();
          } else if (k === 'T') {
            e.preventDefault();
            this.store.togglePolarity();
            playRelaySound(this.store.getConfig().sound, 'phase');
            this.transitionPhase();
          } else if (k === 'D') {
            e.preventDefault();
            void copyLayoutSnapshotToClipboard();
          }
        }
      },
      { capture: true, signal }
    );

    document.addEventListener(
      'pointerdown',
      (e) => {
        const target = e.target;
        if (!(target instanceof Element)) return;
        const cfg = this.store.getConfig();
        if (!cfg.enabled) return;
        if (
          target.closest(
            'button[data-testid="sidebar-toggle"], [data-astra-module="split-gutter"], button[aria-label*="Sidebar"], button[aria-label*="侧边栏"], .agy-aux-tab'
          )
        ) {
          this.beginInteractionYield(360);
        }
      },
      { capture: true, passive: true, signal }
    );

    document.addEventListener(
      'click',
      (e) => {
        const target = e.target;
        if (!(target instanceof Element)) return;
        const cfg = this.store.getConfig();
        if (!cfg.enabled) return;

        if (
          target.closest(
            'button[data-testid="sidebar-toggle"], button[aria-label*="Sidebar"], button[aria-label*="侧边栏"], .agy-aux-tab, div[data-testid="conversation-row-sidebar"]'
          )
        ) {
          this.beginInteractionYield(360);
        }

        if (!cfg.motion) return;
        if (!cfg.lowPower) {
          this.canvasFx.wake();
        }

        if (
          target.closest(
            'div[data-testid="conversation-row-sidebar"], a[data-testid="new-conversation-button"], button[data-testid="app-icon-new-conversation-button"]'
          )
        ) {
          playCrtViewTransition(cfg.enabled, cfg.motion, 'chat', this.store.getActivePreset());
        } else if (
          target.closest(
            '[data-testid="sidebar-navigation-items"] a, [data-testid="sidebar-navigation-items"] button, .agy-aux-tab'
          )
        ) {
          playCrtViewTransition(cfg.enabled, cfg.motion, 'subview', this.store.getActivePreset());
        } else if (target.closest('button[data-testid="settings-button"]')) {
          playCrtViewTransition(cfg.enabled, cfg.motion, 'settings', this.store.getActivePreset());
        } else if (target.closest('[data-astra-login-btn]')) {
          markAuthHandoff();
          document.documentElement.setAttribute('data-astra-login-state', 'authenticating');
          if (this.authStateTimer) {
            window.clearTimeout(this.authStateTimer);
          }
          this.authStateTimer = window.setTimeout(() => {
            this.authStateTimer = 0;
            document.documentElement.removeAttribute('data-astra-login-state');
          }, 12000);
          playRelaySound(cfg.sound, 'phase');
        }
      },
      { capture: true, signal }
    );

    let resizeRaf = 0;
    window.addEventListener(
      'resize',
      () => {
        if (isInternalResizePulse() || this.prismResizePulse) return;
        const cfg = this.store.getConfig();
        if (cfg.enabled) {
          this.beginInteractionYield(280);
        }
        if (this.resizeDebounceTimer) {
          window.clearTimeout(this.resizeDebounceTimer);
        }
        this.resizeDebounceTimer = window.setTimeout(() => {
          this.resizeDebounceTimer = 0;
          if (resizeRaf) return;
          resizeRaf = window.requestAnimationFrame(() => {
            resizeRaf = 0;
            if (this.booting) return;
            const latestCfg = this.store.getConfig();
            const preset = this.store.getActivePreset();
            const streaming = this.resolveStreamingState();
            resetTopbarBadgeCache();
            safeRun('resizeTagger', () => tagHostModules(latestCfg.enabled));
            safeRun('resizeBadge', () => this.syncTopbarBadge(latestCfg.enabled, streaming, preset));
            safeRun('resizeTitlebarOverlay', () => syncNativeTitleBarOverlay(latestCfg.enabled, preset));
            this.syncHome(latestCfg, preset);
          });
        }, 64);
      },
      { passive: true, signal }
    );

    document.addEventListener(
      'visibilitychange',
      () => {
        document.documentElement.classList.toggle('adastra-paused', document.hidden);
        document.documentElement.classList.toggle('adastra-hidden', document.hidden);
        const cfg = this.store.getConfig();
        if (document.hidden) {
          this.canvasFx.setWindowFocused(false);
        } else {
          this.domObserver.flushPendingIfVisible();
          if (cfg.enabled) {
            this.canvasFx.setWindowFocused(true);
            this.canvasFx.start(
              cfg.enabled,
              cfg.motion,
              () => this.store.getActivePreset(),
              Boolean(cfg.lowPower)
            );
          }
        }
      },
      { signal }
    );
  }

  private startWatchers(): void {
    const syncHostUiNow = (fromObserver: boolean): void => {
      if (this.booting) return;
      const cfg = this.store.getConfig();
      const preset = this.store.getActivePreset();
      const streaming = this.resolveStreamingState();

      safeRun('obsStreaming', () => this.syncStreamingAttr(cfg.enabled, streaming));
      safeRun('obsTagger', () =>
        tagHostModules(cfg.enabled, { skipUnchangedGeometry: fromObserver })
      );
      safeRun('obsSidebar', () => syncSidebarCrest(cfg.enabled));
      safeRun('obsDecks', () => this.syncVintageDecksState(cfg.enabled, streaming, preset));
      safeRun('obsLoginHud', () => this.syncLoginHudState(cfg.enabled, preset));
      safeRun('obsViewTransitions', () => this.syncViewTransitions(cfg.enabled, cfg.motion, cfg.sound, preset));
      this.syncHome(cfg, preset);
      safeRun('obsBadge', () => this.syncTopbarBadge(cfg.enabled, streaming, preset));
      safeRun('obsTelemetryInterop', () => syncTelemetryInterop(cfg.enabled, preset, cfg.telemetry));
      if (cfg.enabled) {
        safeRun('obsSshRemote', () => this.syncSshRemoteState(false));
      }
    };

    const handleUrgentViewSwitch = (): boolean => {
      if (this.booting) return false;
      const cfg = this.store.getConfig();
      if (!cfg.enabled) return false;
      const hasWorkstationDom = Boolean(
        document.querySelector('[data-testid="sidebar-split"], div[role="navigation"].bg-sidebar, .surface-composer')
      );
      const currentView = document.documentElement.getAttribute('data-astra-view');
      const loginGone = currentView === 'login' && !document.querySelector('[data-astra-login-btn]');
      const detachedCrt = hasDetachedCrtMonitor();
      if (!hasWorkstationDom && !loginGone && !detachedCrt) {
        return false;
      }
      syncHostUiNow(false);
      return true;
    };

    this.domObserver.start(
      () => syncHostUiNow(true),
      handleUrgentViewSwitch,
      () => {
        const cfg = this.store.getConfig();
        if (cfg.enabled) {
          if (this.booting) return;
          safeRun('obsSidebarTasks', () => syncSidebarTaskStatuses(true));
          safeRun('obsSidebarDecks', () =>
            this.syncVintageDecksState(cfg.enabled, this.resolveStreamingState(), this.store.getActivePreset())
          );
        }
      },
      () => {
        this.refreshPaneGeometry();
        if (!this.booting) this.syncHome(this.store.getConfig(), this.store.getActivePreset());
      }
    );

    this.scheduleWatcher.start(this.store, () => {
      playRelaySound(this.store.getConfig().sound, 'phase');
      this.transitionPhase();
    });

    if (!this.clockTimer) {
      let clockTickCount = 0;
      this.clockTimer = window.setInterval(() => {
        if (document.hidden || document.documentElement.classList.contains('adastra-unfocused')) {
          return;
        }
        clockTickCount += 1;
        const cfg = this.store.getConfig();
        if (cfg.lowPower && clockTickCount % 15 !== 0) {
          return;
        }
        safeRun('clockTick', () => refreshStageClock());
      }, 1000);
    }
  }
}

try {
  const win = window as unknown as {
    __AD_ASTRA__?: AdAstraPublicApi;
    __ASTRA_ENGINE__?: AdAstraPublicApi;
    __AD_ASTRA_DISPOSE__?: () => void;
  };

  if (typeof win.__AD_ASTRA_DISPOSE__ === 'function') {
    safeRun('disposePreviousRuntime', () => win.__AD_ASTRA_DISPOSE__?.());
  }

  const runtime = new AdAstraRuntime();
  const api = runtime.getApi();

  win.__AD_ASTRA__ = api;
  win.__ASTRA_ENGINE__ = api;
  win.__AD_ASTRA_DISPOSE__ = () => runtime.dispose();

  const boot = (): void => {
    safeRun('runtimeStart', () => runtime.start());
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
} catch (err) {
  console.error('[ad-astra] fatal bootstrap error:', err);
  recordAstraError('fatalBootstrap', err);
}
