import type { PhasePreset } from '@ad-astra/design-tokens';

const DOCK_COMPAT_STYLE_ID = 'adastra-prism-dock-compat';
const PULSE_COMPAT_STYLE_ID = 'adastra-pulse-compat';

interface PrismWindowInterop {
  __agPrism?: {
    saveSettingsBatch?: (patch: Record<string, unknown>) => void;
    sync?: (patch?: Record<string, unknown>) => void;
    syncHostEnhancer?: () => void;
  };
  __agPrismDockStore?: {
    getState?: () => { config?: Record<string, unknown>; resolvedTheme?: string; themeOverride?: string } | null;
    syncFromShell?: (payload: Record<string, unknown>) => void;
  };
  __agPrismToggleTheme?: (mode?: string) => { effectiveTheme?: string; themeOverride?: string } | void;
}

let lastSyncedPolarity: 'dark' | 'light' | null = null;
let lastSyncDispatchAt = 0;

function isObsidianPrismPresent(docEl: Element, win: PrismWindowInterop): boolean {
  return (
    docEl.hasAttribute('data-ag-prism') ||
    docEl.hasAttribute('data-ag-cs-style') ||
    Boolean(win.__agPrism) ||
    Boolean(win.__agPrismDockStore)
  );
}

function syncThemeClasses(targetTheme: 'dark' | 'light'): void {
  const addCls = `theme-${targetTheme}`;
  const removeCls = targetTheme === 'dark' ? 'theme-light' : 'theme-dark';
  const docEl = document.documentElement;
  docEl.classList?.remove?.(removeCls);
  docEl.classList?.add?.(addCls);
  if (document.body) {
    document.body.classList?.remove?.(removeCls);
    document.body.classList?.add?.(addCls);
  }
}

function syncPrismDockTheme(enabled: boolean, preset: PhasePreset): void {
  const docEl = document.documentElement;
  const win = window as unknown as PrismWindowInterop;
  if (!isObsidianPrismPresent(docEl, win)) {
    lastSyncedPolarity = null;
    return;
  }

  if (!enabled) {
    lastSyncedPolarity = null;
    return;
  }

  // Respect Prism Wallpaper dark optics when wallpaper mode is explicitly active
  if (docEl.getAttribute('data-ag-prism-wallpaper') === 'on') {
    return;
  }

  const targetTheme: 'dark' | 'light' = preset.polarity === 'dark' ? 'dark' : 'light';
  syncThemeClasses(targetTheme);

  const curTheme = docEl.getAttribute('data-ag-cs-theme');
  const curOverride = docEl.getAttribute('data-ag-cs-theme-override');
  const dockHost = document.querySelector('[data-testid="ag-prism-dock-host"]') as HTMLElement | null;
  const dockHostTheme = dockHost?.getAttribute('data-theme');
  let dockCfgOverride: unknown;
  try {
    dockCfgOverride = win.__agPrismDockStore?.getState?.()?.config?.themeOverride;
  } catch {
    dockCfgOverride = undefined;
  }

  if (dockHost && dockHostTheme !== targetTheme) {
    dockHost.setAttribute('data-theme', targetTheme);
  }

  const needsSync =
    lastSyncedPolarity !== targetTheme ||
    curTheme !== targetTheme ||
    curOverride !== targetTheme ||
    dockCfgOverride !== targetTheme;

  const now = Date.now();
  if (!needsSync) return;
  if (lastSyncedPolarity === targetTheme && now - lastSyncDispatchAt < 500) {
    return;
  }

  lastSyncedPolarity = targetTheme;
  lastSyncDispatchAt = now;

  try {
    win.__agPrism?.saveSettingsBatch?.({ themeOverride: targetTheme });
  } catch {
    // Ignore read-only / mock prism errors
  }

  try {
    win.__agPrism?.sync?.({ themeOverride: targetTheme });
  } catch {
    // Ignore mock errors
  }

  try {
    const store = win.__agPrismDockStore;
    if (store?.syncFromShell) {
      const curCfg = store.getState?.()?.config || {};
      store.syncFromShell({
        config: { ...curCfg, themeOverride: targetTheme },
        themeOverride: targetTheme,
        resolvedTheme: targetTheme,
      });
    }
  } catch {
    // Ignore mock errors
  }

  try {
    if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent('ag-prism-theme-switch', {
          detail: {
            mode: targetTheme,
            resolvedTheme: targetTheme,
            themeOverride: targetTheme,
            effectiveTheme: targetTheme,
            forceSlotSync: true,
          },
        })
      );
    }
  } catch {
    // Ignore mock window without CustomEvent
  }

  try {
    win.__agPrism?.syncHostEnhancer?.();
  } catch {
    // Ignore mock errors
  }
}

function syncPrismDockShadowStyle(enabled: boolean): void {
  let dockHost: Element | null = null;
  try {
    dockHost = document.querySelector(
      '[data-testid="ag-prism-dock-host"], #ag-prism-overlay-portal > [data-dock-layout]'
    );
  } catch {
    return;
  }
  const sr = (dockHost as HTMLElement | null)?.shadowRoot;
  if (!sr) return;

  let styleEl: Element | null = null;
  try {
    styleEl = sr.getElementById ? sr.getElementById(DOCK_COMPAT_STYLE_ID) : sr.querySelector(`#${DOCK_COMPAT_STYLE_ID}`);
  } catch {
    styleEl = null;
  }

  if (!enabled) {
    styleEl?.remove?.();
    return;
  }

  if (!styleEl) {
    const el = document.createElement('style');
    el.id = DOCK_COMPAT_STYLE_ID;
    el.textContent =
      '[data-testid="prism-dock-ctrl-cornerStyle"],[data-prism-control="cornerStyle"],[data-field-id="cornerStyle"]{display:none!important;}';
    sr.appendChild(el);
  }
}

function buildPulseCompatCss(preset: PhasePreset): string {
  const isDark = preset.polarity === 'dark';
  const p = preset.palette;
  const mutedFg = isDark ? 'rgba(242, 236, 224, 0.78)' : p.ink2;
  const subtleFg = isDark ? 'rgba(242, 236, 224, 0.68)' : p.ink3;
  const trackBg = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(24, 26, 31, 0.14)';
  const hoverBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(24, 26, 31, 0.06)';
  const chipWell = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(24, 26, 31, 0.035)';

  return `:host{` +
    `--pulse-scheme:${preset.polarity} !important;` +
    `--pulse-page:${p.bg} !important;` +
    `--pulse-background:${p.bg} !important;` +
    `--pulse-card:${p.pop} !important;` +
    `--pulse-card-end:${p.elev} !important;` +
    `--pulse-foreground:${p.ink} !important;` +
    `--pulse-chip:${p.ink} !important;` +
    `--pulse-muted:${mutedFg} !important;` +
    `--pulse-subtle:${subtleFg} !important;` +
    `--pulse-label:${mutedFg} !important;` +
    `--pulse-border:${p.line} !important;` +
    `--pulse-separator:${p.line} !important;` +
    `--pulse-hover:${hoverBg} !important;` +
    `--pulse-hover-text:${p.ink} !important;` +
    `--pulse-accent:${p.accent} !important;` +
    `--pulse-emphasis:${p.ochre} !important;` +
    `--pulse-ring:${p.accent} !important;` +
    `--pulse-ring-track:${trackBg} !important;` +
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
  `.bar,.bar .chip,.bar .chip strong,.bar .chip .val{color:${p.ink} !important;}` +
  `.bar .chip .dim,.bar .chip .unit,.bar .dot,.bar .sep{color:${mutedFg} !important;opacity:0.92 !important;}` +
  `.bar .chip svg{color:inherit !important;}` +
  `#speed-card,#context-card,#cache-card{background:${p.elev} !important;color:${p.ink} !important;border:1px solid ${p.line} !important;box-shadow:0 14px 36px rgba(0,0,0,${isDark ? '0.58' : '0.18'}) !important;}` +
  `#speed-card:not([hidden]),#speed-card:popover-open{min-width:316px !important;max-width:min(360px,calc(100vw - 24px)) !important;opacity:1 !important;visibility:visible !important;}` +
  `#speed-card :is(dt,.speed-unit,#speed-times,#tokens,#speed-basis-tag,.heading span,[data-i18n]){color:${mutedFg} !important;opacity:1 !important;}` +
  `#speed-card :is(dd,strong,.heading,#latest-rate){color:${p.ink} !important;opacity:1 !important;}` +
  `#speed-card .card,#speed-card .pv-kpi,#speed-card .stat,#speed-card dl > div{background:${chipWell} !important;border-color:${p.line} !important;}` +
  `.pvl-kv,.pvl-pct{color:${p.ink} !important;}` +
  `.pvl-kl,.pvl-sub{color:${mutedFg} !important;}`;
}

function syncPulseStatusBarCompat(enabled: boolean, preset: PhasePreset): void {
  let bars: NodeListOf<Element>;
  try {
    bars = document.querySelectorAll('#ag-pulse-status-bar, [data-ag-pulse-bar="true"]');
  } catch {
    return;
  }
  if (!bars.length) return;

  const targetTheme: 'dark' | 'light' = preset.polarity === 'dark' ? 'dark' : 'light';
  const targetLightAttr = targetTheme === 'light' ? '1' : '0';
  const styleKey = `${preset.id}:${targetTheme}`;
  const cssText = enabled ? buildPulseCompatCss(preset) : '';

  for (let i = 0; i < bars.length; i += 1) {
    const host = bars[i] as HTMLElement;
    const sr = host.shadowRoot;

    if (!enabled) {
      try {
        const old = sr?.getElementById ? sr.getElementById(PULSE_COMPAT_STYLE_ID) : sr?.querySelector?.(`#${PULSE_COMPAT_STYLE_ID}`);
        old?.remove?.();
      } catch {
        // ignore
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
    let styleEl: Element | null = null;
    try {
      styleEl = sr.getElementById ? sr.getElementById(PULSE_COMPAT_STYLE_ID) : sr.querySelector(`#${PULSE_COMPAT_STYLE_ID}`);
    } catch {
      styleEl = null;
    }

    if (!styleEl) {
      const el = document.createElement('style');
      el.id = PULSE_COMPAT_STYLE_ID;
      el.setAttribute('data-astra-key', styleKey);
      el.textContent = cssText;
      sr.appendChild(el);
    } else if (styleEl.getAttribute('data-astra-key') !== styleKey) {
      styleEl.setAttribute('data-astra-key', styleKey);
      styleEl.textContent = cssText;
    }
  }
}

export function syncObsidianPrismInterop(enabled: boolean, preset: PhasePreset): void {
  try {
    syncPrismDockTheme(enabled, preset);
  } catch {
    // Never let third-party interop disrupt core overlay sync
  }
  try {
    syncPrismDockShadowStyle(enabled);
  } catch {
    // Ignore
  }
  try {
    syncPulseStatusBarCompat(enabled, preset);
  } catch {
    // Ignore
  }
}

export function resetObsidianPrismInterop(): void {
  lastSyncedPolarity = null;
  lastSyncDispatchAt = 0;
}
