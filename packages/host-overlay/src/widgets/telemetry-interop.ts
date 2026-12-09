import {
  DEFAULT_TELEMETRY_CONFIG,
  type PhasePreset,
  type TelemetryConfig,
} from '@ad-astra/design-tokens';

const PULSE_COMPAT_STYLE_ID = 'adastra-pulse-compat';
const PULSE_USAGE_COMPAT_STYLE_ID = 'adastra-pulse-usage-compat';
const CAPSULE_COMPAT_STYLE_ID = 'adastra-capsule-compat';

interface AntigrativeVisibilityPatch {
  speed?: boolean | null;
  cache?: boolean | null;
  context?: boolean | null;
  quota?: boolean | null;
}

interface AntigrativeDashboardApi {
  readonly version?: number;
  setVisibility?: (patch: AntigrativeVisibilityPatch) => unknown;
  resetVisibility?: () => unknown;
  setTheme?: (theme: Record<string, unknown>) => unknown;
  resetTheme?: () => unknown;
  getState?: () => unknown;
}

interface TelemetryWindowInterop {
  antigrativeDashboard?: AntigrativeDashboardApi;
}

let lastAppliedThemePreset: string | null = null;
let lastAppliedVisibilityKey: string | null = null;
let lastKnownArgs: {
  enabled: boolean;
  preset: PhasePreset;
  telemetry: TelemetryConfig;
} | null = null;
let readyListenerAttached = false;
let readyListenerFn: ((ev: Event) => void) | null = null;
let capturedHostThemeClass: 'dark' | 'light' | null = null;
let dockRemeasureRaf = 0;

function syncHostPolarityClass(enabled: boolean, preset: PhasePreset, activeCompanion: boolean): void {
  const docEl = document.documentElement;
  const body = document.body;
  if (!docEl || !body) return;

  if (capturedHostThemeClass === null) {
    capturedHostThemeClass =
      body.classList.contains('theme-dark') || docEl.classList.contains('theme-dark')
        ? 'dark'
        : 'light';
  }

  if (!enabled) {
    if (capturedHostThemeClass) {
      const addCls = `theme-${capturedHostThemeClass}`;
      const removeCls = capturedHostThemeClass === 'dark' ? 'theme-light' : 'theme-dark';
      docEl.classList.remove(removeCls);
      docEl.classList.add(addCls);
      body.classList.remove(removeCls);
      body.classList.add(addCls);
    }
    return;
  }

  if (!activeCompanion) return;

  const targetTheme: 'dark' | 'light' = preset.polarity === 'dark' ? 'dark' : 'light';
  const addCls = `theme-${targetTheme}`;
  const removeCls = targetTheme === 'dark' ? 'theme-light' : 'theme-dark';
  if (docEl.classList.contains(removeCls)) docEl.classList.remove(removeCls);
  if (!docEl.classList.contains(addCls)) docEl.classList.add(addCls);
  if (body.classList.contains(removeCls)) body.classList.remove(removeCls);
  if (!body.classList.contains(addCls)) body.classList.add(addCls);
}

function resolveTelemetryConfig(telemetry?: Partial<TelemetryConfig>): TelemetryConfig {
  return {
    ...DEFAULT_TELEMETRY_CONFIG,
    ...(telemetry ?? {}),
  };
}

function getCornerRadii(preset: PhasePreset): { card: string; chip: string } {
  if (preset.id === 'rhine') return { card: '6px', chip: '4.5px' };
  if (preset.id === 'stasis') return { card: '4px', chip: '4px' };
  return { card: '10px', chip: '6px' };
}

function buildPulsePaletteMap(preset: PhasePreset): Record<string, string> {
  const isDark = preset.polarity === 'dark';
  const p = preset.palette;
  const mutedFg = isDark ? 'rgba(242, 236, 224, 0.78)' : p.ink2;
  const subtleFg = isDark ? 'rgba(242, 236, 224, 0.68)' : p.ink3;
  const trackBg = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(24, 26, 31, 0.14)';
  const hoverBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(24, 26, 31, 0.06)';
  const chipWell = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(24, 26, 31, 0.035)';

  return {
    page: p.bg,
    background: p.bg,
    card: p.pop,
    'card-end': p.elev,
    menu: p.pop,
    hover: hoverBg,
    control: chipWell,
    selected: p.accentSoft,
    shadow: isDark ? 'rgba(0, 0, 0, 0.58)' : 'rgba(24, 26, 31, 0.18)',
    foreground: p.ink,
    chip: p.ink,
    muted: mutedFg,
    subtle: subtleFg,
    label: mutedFg,
    'hover-text': p.ink,
    'control-text': p.ink,
    border: p.line,
    separator: p.line,
    track: trackBg,
    ring: p.accent,
    'ring-track': trackBg,
    dot: mutedFg,
    accent: p.accent,
    emphasis: p.ochre,
  };
}

function upsertShadowStyle(sr: ShadowRoot, id: string, key: string, cssText: string): void {
  let styleEl: Element | null = null;
  try {
    styleEl = sr.getElementById ? sr.getElementById(id) : sr.querySelector(`#${id}`);
  } catch {
    styleEl = null;
  }

  if (!styleEl) {
    const el = document.createElement('style');
    el.id = id;
    el.setAttribute('data-astra-key', key);
    el.textContent = cssText;
    sr.appendChild(el);
  } else if (styleEl.getAttribute('data-astra-key') !== key) {
    styleEl.setAttribute('data-astra-key', key);
    styleEl.textContent = cssText;
  }
}

function removeShadowStyle(sr: ShadowRoot | null | undefined, id: string): void {
  if (!sr) return;
  try {
    const old = sr.getElementById ? sr.getElementById(id) : sr.querySelector(`#${id}`);
    old?.remove?.();
  } catch {
    // Ignore read-only / detached shadow root
  }
}

function computeEffectiveVisibility(
  cfg: TelemetryConfig,
  hasCapsule: boolean,
  hasPulse: boolean
): {
  pulse: { speed: boolean; cache: boolean; context: boolean; quota: boolean };
  capsule: { quota: boolean; context: boolean };
} {
  if (!cfg.unifyEnabled) {
    return {
      pulse: { speed: true, cache: true, context: true, quota: true },
      capsule: { quota: true, context: true },
    };
  }
  return {
    pulse: {
      speed: cfg.pulseSpeed,
      cache: cfg.pulseCache,
      context: cfg.pulseContext,
      quota: hasCapsule ? cfg.pulseQuota : true,
    },
    capsule: {
      quota: cfg.capsuleQuota,
      context: hasPulse ? cfg.capsuleContext : true,
    },
  };
}

function buildPulseCompatCss(
  preset: PhasePreset,
  applyFallbackVisibility: boolean,
  vis: { speed: boolean; cache: boolean; context: boolean; quota: boolean }
): string {
  const isDark = preset.polarity === 'dark';
  const p = preset.palette;
  const radii = getCornerRadii(preset);
  const mutedFg = isDark ? 'rgba(242, 236, 224, 0.78)' : p.ink2;
  const subtleFg = isDark ? 'rgba(242, 236, 224, 0.68)' : p.ink3;
  const trackBg = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(24, 26, 31, 0.14)';
  const hoverBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(24, 26, 31, 0.06)';
  const chipWell = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(24, 26, 31, 0.035)';

  let hideCss = '';
  if (applyFallbackVisibility) {
    if (!vis.quota) {
      hideCss += `.quota-bar-head,.quota-details,#quota-error,#quota-siblings{display:none!important;}`;
    }
    if (!vis.speed) {
      hideCss += `.bar [data-card="speed"],#speed-card{display:none!important;}`;
    }
    if (!vis.cache) {
      hideCss += `.bar [data-card="cache"],#cache-card{display:none!important;}`;
    }
    if (!vis.context) {
      hideCss += `.bar [data-card="context"],#context-card{display:none!important;}`;
    }
    if (!vis.speed && !vis.cache && !vis.context) {
      hideCss += `:host{display:none!important;}`;
    }
  }

  return (
    `:host{` +
      `color-scheme:${preset.polarity} !important;` +
      `--pulse-scheme:${preset.polarity} !important;` +
      `--pulse-page:${p.bg} !important;` +
      `--pulse-background:${p.bg} !important;` +
      `--pulse-card:${p.pop} !important;` +
      `--pulse-card-end:${p.elev} !important;` +
      `--pulse-menu:${p.pop} !important;` +
      `--pulse-control:${chipWell} !important;` +
      `--pulse-selected:${p.accentSoft} !important;` +
      `--pulse-foreground:${p.ink} !important;` +
      `--pulse-chip:${p.ink} !important;` +
      `--pulse-muted:${mutedFg} !important;` +
      `--pulse-subtle:${subtleFg} !important;` +
      `--pulse-label:${mutedFg} !important;` +
      `--pulse-border:${p.line} !important;` +
      `--pulse-separator:${p.line} !important;` +
      `--pulse-hover:${hoverBg} !important;` +
      `--pulse-hover-text:${p.ink} !important;` +
      `--pulse-control-text:${p.ink} !important;` +
      `--pulse-accent:${p.accent} !important;` +
      `--pulse-emphasis:${p.ochre} !important;` +
      `--pulse-ring:${p.accent} !important;` +
      `--pulse-ring-track:${trackBg} !important;` +
      `--pulse-dot:${mutedFg} !important;` +
      `--pulse-font:var(--astra-font-ui,'Space Grotesk',sans-serif) !important;` +
      `--pulse-font-mono:var(--astra-font-mono,'IBM Plex Mono',monospace) !important;` +
      `--scm:${preset.polarity} !important;` +
      `--pg:${p.bg} !important;` +
      `--bg:${p.bg} !important;` +
      `--cd:${p.elev} !important;` +
      `--ce:${p.bg2} !important;` +
      `--c:${p.elev} !important;` +
      `--b:${p.line} !important;` +
      `--d:${p.line} !important;` +
      `--f:${p.ink} !important;` +
      `--ch:${p.ink} !important;` +
      `--mu:${mutedFg} !important;` +
      `--lb:${mutedFg} !important;` +
      `--ct:${chipWell} !important;` +
      `--ac:${p.accent} !important;` +
      `--em:${p.ochre} !important;` +
      `--rt:${trackBg} !important;` +
    `}` +
    `.bar,.bar .chip,.bar .chip strong,.bar .chip .val{color:${p.ink} !important;font-variant-numeric:tabular-nums;}` +
    `.bar .chip{border-radius:${radii.chip} !important;}` +
    `.bar .chip:hover,.bar .chip[aria-expanded="true"]{background:${p.sideHover} !important;color:${p.ink} !important;}` +
    `.bar .chip .dim,.bar .chip .unit,.bar .dot,.bar .sep{color:${mutedFg} !important;opacity:0.92 !important;}` +
    `.bar .chip svg{color:inherit !important;}` +
    `#speed-card,#context-card,#cache-card{background:${p.pop} !important;color:${p.ink} !important;border:1px solid ${p.sideBorder} !important;border-radius:${radii.card} !important;box-shadow:0 14px 36px rgba(0,0,0,${isDark ? '0.58' : '0.18'}) !important;}` +
    `#speed-card:not([hidden]),#speed-card:popover-open{min-width:316px !important;max-width:min(360px,calc(100vw - 24px)) !important;opacity:1 !important;visibility:visible !important;}` +
    `#speed-card :is(dt,.speed-unit,#speed-times,#tokens,#speed-basis-tag,.heading span,[data-i18n]){color:${mutedFg} !important;opacity:1 !important;}` +
    `#speed-card :is(dd,strong,.heading,#latest-rate){color:${p.ink} !important;opacity:1 !important;}` +
    `#speed-card .card,#speed-card .pv-kpi,#speed-card .stat,#speed-card dl > div{background:${chipWell} !important;border-color:${p.line} !important;border-radius:${radii.chip} !important;}` +
    `.pvl-kv,.pvl-pct{color:${p.ink} !important;}` +
    `.pvl-kl,.pvl-sub{color:${mutedFg} !important;}` +
    hideCss
  );
}

function buildUsageDashboardCompatCss(preset: PhasePreset): string {
  const isDark = preset.polarity === 'dark';
  const p = preset.palette;
  const radii = getCornerRadii(preset);
  const mutedFg = isDark ? 'rgba(242, 236, 224, 0.78)' : p.ink2;
  const subtleFg = isDark ? 'rgba(242, 236, 224, 0.68)' : p.ink3;
  const trackBg = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(24, 26, 31, 0.14)';
  const hoverBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(24, 26, 31, 0.06)';
  const chipWell = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(24, 26, 31, 0.035)';

  return (
    `:host{` +
      `color-scheme:${preset.polarity} !important;` +
      `--pulse-scheme:${preset.polarity} !important;` +
      `--pulse-background:${p.bg} !important;` +
      `--pulse-card:${p.pop} !important;` +
      `--pulse-menu:${p.pop} !important;` +
      `--pulse-control:${chipWell} !important;` +
      `--pulse-hover:${hoverBg} !important;` +
      `--pulse-foreground:${p.ink} !important;` +
      `--pulse-muted:${mutedFg} !important;` +
      `--pulse-subtle:${subtleFg} !important;` +
      `--pulse-label:${mutedFg} !important;` +
      `--pulse-border:${p.line} !important;` +
      `--pulse-separator:${p.line} !important;` +
      `--pulse-track:${trackBg} !important;` +
      `--pulse-accent:${p.accent} !important;` +
      `--pulse-warning:${p.ochre} !important;` +
      `--pulse-shadow:rgba(0,0,0,${isDark ? '0.58' : '0.18'}) !important;` +
      `--pulse-font:var(--astra-font-ui,'Space Grotesk',sans-serif) !important;` +
    `}` +
    `.page,.page-head,.table th{background:${p.bg} !important;color:${p.ink} !important;}` +
    `.seg,.scope-seg,.year-trigger{border-radius:${radii.chip} !important;}` +
    `.tip,.year-menu,.usage-intro{border-radius:${radii.card} !important;background:${p.pop} !important;border-color:${p.sideBorder} !important;}`
  );
}

function buildCapsuleCompatCss(
  preset: PhasePreset,
  isMainHost: boolean,
  unifyEnabled: boolean,
  vis: { quota: boolean; context: boolean },
  isBottomDocked: boolean
): string {
  const isDark = preset.polarity === 'dark';
  const p = preset.palette;
  const radii = getCornerRadii(preset);
  const mutedFg = isDark ? 'rgba(242, 236, 224, 0.78)' : p.ink2;
  const popShadow = isDark
    ? '0 16px 38px rgba(0, 0, 0, 0.58), 0 0 0 1px rgba(255, 255, 255, 0.04)'
    : '0 12px 30px rgba(24, 26, 31, 0.16)';

  let hideCss = '';
  if (isMainHost && unifyEnabled) {
    if (!vis.context) {
      hideCss += `#deck-metrics-strip [data-el="grpCtx"],#deck-metrics-strip [data-el="grpUsage"]{display:none!important;}`;
    }
    if (!vis.quota) {
      hideCss += `#deck-metrics-strip [data-el="grpQuota"]{display:none!important;}`;
    }
    if (!vis.context && !vis.quota) {
      hideCss += `#deck-metrics-strip{margin-left:0!important;margin-right:0!important;}`;
    }
  }

  const dockStripCss = isBottomDocked
    ? `#deck-metrics-strip{margin:0!important;gap:4px!important;height:26px!important;align-items:center!important;}` +
      `#deck-metrics-strip.dk-hide-all{display:inline-flex!important;}` +
      (vis.quota
        ? `#deck-metrics-strip.dk-hide-quota [data-el="grpQuota"]:not([hidden]){display:inline-flex!important;}` +
          `#deck-metrics-strip.dk-hide-wk [data-el="pairWk"]:not([hidden]),#deck-metrics-strip.dk-hide-5h [data-el="pair5h"]:not([hidden]){display:inline-flex!important;}` +
          `#deck-metrics-strip[class*="dk-hide-"] .dk-pill-quota{gap:10px!important;}` +
          `#deck-metrics-strip.dk-hide-qval [data-el="grpQuota"] .dk-val{display:inline!important;}` +
          `#deck-metrics-strip.dk-hide-qval [data-el="grpQuota"] .dk-q-pair{gap:4px!important;}`
        : '') +
      (vis.context
        ? `#deck-metrics-strip.dk-hide-ctx [data-el="grpCtx"]:not([hidden]){display:inline-flex!important;}` +
          `#deck-metrics-strip.dk-hide-cval [data-el="grpCtx"] .dk-val{display:inline!important;}`
        : '') +
      `#deck-metrics-strip .dk-pill{padding:3px 5px!important;gap:5px!important;}`
    : '';

  return (
    `:host{` +
      `color-scheme:${preset.polarity} !important;` +
      `--card:${p.pop} !important;` +
      `--popover:${p.pop} !important;` +
      `--background:${p.bg} !important;` +
      `--foreground:${p.ink} !important;` +
      `--muted-foreground:${mutedFg} !important;` +
      `--secondary:${p.bg2} !important;` +
      `--secondary-foreground:${p.ink} !important;` +
      `--border:${p.line} !important;` +
      `--dk-pop-shadow:${popShadow} !important;` +
    `}` +
    `#deck-metrics-strip{font-family:var(--astra-font-ui,'Space Grotesk','Noto Sans SC',system-ui,sans-serif) !important;font-size:11px !important;line-height:18px !important;font-variant-numeric:tabular-nums !important;color:${p.ink} !important;}` +
    `#deck-metrics-strip .dk-pill{border-radius:${radii.chip} !important;color:${p.ink} !important;line-height:18px !important;}` +
    `#deck-metrics-strip .dk-pill:hover{background:${p.sideHover} !important;color:${p.ink} !important;}` +
    `#deck-metrics-strip .dk-q-pair{gap:4px !important;}` +
    `#deck-metrics-strip .dk-svg{width:13px !important;height:13px !important;color:${mutedFg} !important;}` +
    `#deck-metrics-strip .dk-val{font-size:11px !important;font-weight:550 !important;color:${p.ink} !important;}` +
    `#deck-metrics-strip .dk-pop{background:${p.pop} !important;color:${p.ink2} !important;border:1px solid ${p.sideBorder} !important;border-radius:${radii.card} !important;box-shadow:${popShadow} !important;}` +
    hideCss +
    dockStripCss
  );
}

function syncPulseNativeApi(
  enabled: boolean,
  preset: PhasePreset,
  cfg: TelemetryConfig,
  effPulse: { speed: boolean; cache: boolean; context: boolean; quota: boolean }
): boolean {
  const api = (window as unknown as TelemetryWindowInterop).antigrativeDashboard;
  if (!api || typeof api.setVisibility !== 'function') {
    return false;
  }

  if (!enabled) {
    if (lastAppliedVisibilityKey !== null) {
      try {
        api.resetVisibility?.();
      } catch {
        // Ignore third-party cleanup errors
      }
      lastAppliedVisibilityKey = null;
    }
    if (lastAppliedThemePreset !== null) {
      try {
        api.resetTheme?.();
      } catch {
        // Ignore third-party cleanup errors
      }
      lastAppliedThemePreset = null;
    }
    return true;
  }

  if (lastAppliedThemePreset !== preset.id && typeof api.setTheme === 'function') {
    const tokens = buildPulsePaletteMap(preset);
    try {
      api.setTheme({
        mode: preset.polarity,
        common: {
          font: "'Space Grotesk','Noto Sans SC','PingFang SC',system-ui,sans-serif",
          'font-mono': "'IBM Plex Mono','Cascadia Mono',ui-monospace,monospace",
        },
        dark: tokens,
        light: tokens,
      });
      lastAppliedThemePreset = preset.id;
    } catch {
      // Ignore third-party theme error
    }
  }

  if (!cfg.unifyEnabled) {
    if (lastAppliedVisibilityKey !== 'reset') {
      try {
        api.resetVisibility?.();
      } catch {
        // Ignore
      }
      lastAppliedVisibilityKey = 'reset';
    }
  } else {
    const visKey = `${effPulse.speed ? 1 : 0}${effPulse.cache ? 1 : 0}${effPulse.context ? 1 : 0}${effPulse.quota ? 1 : 0}`;
    if (lastAppliedVisibilityKey !== visKey) {
      try {
        api.setVisibility(effPulse);
        lastAppliedVisibilityKey = visKey;
      } catch {
        // Ignore
      }
    }
  }

  return true;
}

function ensureReadyListener(): void {
  if (readyListenerAttached || typeof window.addEventListener !== 'function') return;
  readyListenerFn = () => {
    lastAppliedThemePreset = null;
    lastAppliedVisibilityKey = null;
    if (lastKnownArgs) {
      syncTelemetryInterop(lastKnownArgs.enabled, lastKnownArgs.preset, lastKnownArgs.telemetry);
    }
  };
  window.addEventListener('antigrative-dashboard:ready', readyListenerFn);
  readyListenerAttached = true;
}

export function syncTelemetryInterop(
  enabled: boolean,
  preset: PhasePreset,
  telemetry?: Partial<TelemetryConfig>
): void {
  const cfg = resolveTelemetryConfig(telemetry);
  lastKnownArgs = { enabled, preset, telemetry: cfg };
  ensureReadyListener();

  let capsuleHosts: NodeListOf<Element> | null = null;
  let pulseBars: NodeListOf<Element> | null = null;
  try {
    capsuleHosts = document.querySelectorAll('[data-agy-capsule-main], [data-agy-capsule-subagent]');
    pulseBars = document.querySelectorAll(
      '#ag-pulse-status-bar, [data-ag-pulse-bar="true"], #ag-prism-pulse-bar, [data-ag-prism-pulse-bar="true"]'
    );
  } catch {
    return;
  }

  const hasCapsule = Boolean(document.querySelector('[data-agy-capsule-main]'));
  const hasPulse = Boolean(pulseBars && pulseBars.length > 0);
  const eff = computeEffectiveVisibility(cfg, hasCapsule, hasPulse);

  syncHostPolarityClass(enabled, preset, hasCapsule || hasPulse);
  const hasNativePulseApi = syncPulseNativeApi(enabled, preset, cfg, eff.pulse);

  if (pulseBars && pulseBars.length > 0) {
    const targetTheme: 'dark' | 'light' = preset.polarity === 'dark' ? 'dark' : 'light';
    const targetLightAttr = targetTheme === 'light' ? '1' : '0';
    const fallbackHide = !hasNativePulseApi && cfg.unifyEnabled;
    const styleKey = `${preset.id}:${targetTheme}:${fallbackHide ? 1 : 0}:${eff.pulse.speed ? 1 : 0}${eff.pulse.cache ? 1 : 0}${eff.pulse.context ? 1 : 0}${eff.pulse.quota ? 1 : 0}`;
    const pulseCss = enabled ? buildPulseCompatCss(preset, fallbackHide, eff.pulse) : '';
    const usageCss = enabled ? buildUsageDashboardCompatCss(preset) : '';

    for (let i = 0; i < pulseBars.length; i += 1) {
      const host = pulseBars[i] as HTMLElement;
      const sr = host.shadowRoot;

      if (!enabled) {
        removeShadowStyle(sr, PULSE_COMPAT_STYLE_ID);
        if (sr) {
          const usageShell = sr.querySelector('dialog#usage-dashboard > div') as HTMLElement | null;
          removeShadowStyle(usageShell?.shadowRoot, PULSE_USAGE_COMPAT_STYLE_ID);
        }
        continue;
      }

      if (host.getAttribute('data-pulse-theme') !== targetTheme) {
        host.setAttribute('data-pulse-theme', targetTheme);
      }
      if (host.getAttribute('data-pv-light') !== targetLightAttr) {
        host.setAttribute('data-pv-light', targetLightAttr);
      }
      if (!sr) continue;

      upsertShadowStyle(sr, PULSE_COMPAT_STYLE_ID, styleKey, pulseCss);
      const usageShell = sr.querySelector('dialog#usage-dashboard > div') as HTMLElement | null;
      if (usageShell?.shadowRoot) {
        upsertShadowStyle(
          usageShell.shadowRoot,
          PULSE_USAGE_COMPAT_STYLE_ID,
          `${preset.id}:${targetTheme}`,
          usageCss
        );
      }
    }
  }

  const clearCardDock = (card: HTMLElement): void => {
    if (card.hasAttribute('data-astra-bottom-dock')) {
      card.removeAttribute('data-astra-bottom-dock');
    }
    card.style.removeProperty('--astra-dock-bottom');
    card.style.removeProperty('--astra-dock-left');
    card.style.removeProperty('--astra-dock-h');
    card.style.removeProperty('--astra-capsule-dock-w');
  };

  const dockedCards = new Set<HTMLElement>();
  const canDockBottom =
    enabled &&
    cfg.unifyEnabled &&
    (eff.capsule.quota || eff.capsule.context) &&
    (eff.pulse.speed || eff.pulse.cache || eff.pulse.context);

  const syncedCards = new WeakSet<HTMLElement>();
  if (capsuleHosts && capsuleHosts.length > 0) {
    for (let i = 0; i < capsuleHosts.length; i += 1) {
      const host = capsuleHosts[i] as HTMLElement;
      const isMainHost = host.hasAttribute('data-agy-capsule-main');
      const card = isMainHost ? (host.closest('.surface-composer-card') as HTMLElement | null) : null;
      const pulse =
        card && canDockBottom
          ? (card.querySelector('[data-ag-pulse-bar="true"][data-own-row="true"], #ag-pulse-status-bar[data-own-row="true"]') as HTMLElement | null)
          : null;
      const pulseRect = pulse?.getBoundingClientRect?.();
      const shouldDock = Boolean(card && pulse && pulseRect && pulseRect.height >= 16);
      if (shouldDock && card) {
        dockedCards.add(card);
        syncedCards.add(card);
      }

      const sr = host.shadowRoot;
      if (!sr) continue;

      if (!enabled) {
        removeShadowStyle(sr, CAPSULE_COMPAT_STYLE_ID);
        continue;
      }

      const key = `${preset.id}:${preset.polarity}:${isMainHost ? 1 : 0}:${cfg.unifyEnabled ? 1 : 0}:${eff.capsule.quota ? 1 : 0}${eff.capsule.context ? 1 : 0}:${shouldDock ? 1 : 0}`;
      const cssText = buildCapsuleCompatCss(preset, isMainHost, cfg.unifyEnabled, eff.capsule, shouldDock);
      upsertShadowStyle(sr, CAPSULE_COMPAT_STYLE_ID, key, cssText);

      if (shouldDock && card && pulse && pulseRect) {
        const cardRect = card.getBoundingClientRect();
        const strip = sr.getElementById ? sr.getElementById('deck-metrics-strip') : sr.querySelector('#deck-metrics-strip');
        const stripRect = strip?.getBoundingClientRect?.();
        const rawW = stripRect ? Math.ceil(stripRect.width) : 0;
        const capW = rawW > 0 ? Math.max(48, Math.min(260, rawW)) : 84;
        const dockBottom = Math.max(0, Math.round(cardRect.bottom - pulseRect.bottom));
        const dockLeft = Math.max(8, Math.round(pulseRect.left - cardRect.left + 10));
        const dockH = Math.max(22, Math.round(pulseRect.height));
        if (card.getAttribute('data-astra-bottom-dock') !== '1') {
          card.setAttribute('data-astra-bottom-dock', '1');
        }
        card.style.setProperty('--astra-dock-bottom', `${dockBottom}px`);
        card.style.setProperty('--astra-dock-left', `${dockLeft}px`);
        card.style.setProperty('--astra-dock-h', `${dockH}px`);
        card.style.setProperty('--astra-capsule-dock-w', `${capW}px`);
        if (rawW === 0 && !dockRemeasureRaf && typeof window.requestAnimationFrame === 'function') {
          dockRemeasureRaf = window.requestAnimationFrame(() => {
            dockRemeasureRaf = 0;
            if (lastKnownArgs) {
              syncTelemetryInterop(lastKnownArgs.enabled, lastKnownArgs.preset, lastKnownArgs.telemetry);
            }
          });
        }
      }
    }
  }

  try {
    const allCards = document.querySelectorAll('.surface-composer-card[data-astra-bottom-dock="1"]');
    for (let i = 0; i < allCards.length; i += 1) {
      const card = allCards[i] as HTMLElement;
      if (!syncedCards.has(card) || !dockedCards.has(card)) {
        clearCardDock(card);
      }
    }
  } catch {
    // Ignore DOM cleanup errors
  }
}

export function resetTelemetryInterop(): void {
  lastAppliedThemePreset = null;
  lastAppliedVisibilityKey = null;
  lastKnownArgs = null;
  if (dockRemeasureRaf && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(dockRemeasureRaf);
    dockRemeasureRaf = 0;
  }
  try {
    const allCards = document.querySelectorAll('.surface-composer-card[data-astra-bottom-dock="1"]');
    for (let i = 0; i < allCards.length; i += 1) {
      const card = allCards[i] as HTMLElement;
      card.removeAttribute('data-astra-bottom-dock');
      card.style.removeProperty('--astra-dock-bottom');
      card.style.removeProperty('--astra-dock-left');
      card.style.removeProperty('--astra-dock-h');
      card.style.removeProperty('--astra-capsule-dock-w');
    }
  } catch {
    // Ignore
  }
  if (readyListenerAttached && readyListenerFn && typeof window.removeEventListener === 'function') {
    window.removeEventListener('antigrative-dashboard:ready', readyListenerFn);
    readyListenerAttached = false;
    readyListenerFn = null;
  }
}
