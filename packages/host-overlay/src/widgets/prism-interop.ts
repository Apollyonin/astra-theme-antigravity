import type { PhasePreset } from '@ad-astra/design-tokens';

const DOCK_COMPAT_STYLE_ID = 'adastra-prism-dock-compat';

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

function buildDockCompatCss(preset: PhasePreset): string {
  const isDark = preset.polarity === 'dark';
  const p = preset.palette;
  const isMono = preset.id === 'monochrome' || preset.id === 'cathode';
  const triStripe = isMono
    ? `linear-gradient(90deg, ${p.ink} 0 34%, ${p.ink2} 34% 67%, ${p.line} 67% 100%)`
    : `linear-gradient(90deg, ${p.accent} 0 34%, ${p.ochre} 34% 67%, ${p.teal} 67% 100%)`;
  const rGroup = preset.id === 'rhine' ? '6px' : preset.id === 'stasis' ? '4px' : '12px';
  const rCtrl = preset.id === 'rhine' ? '4.5px' : preset.id === 'stasis' ? '4px' : '8px';
  const shadowColor = isDark ? 'rgba(0, 0, 0, 0.56)' : 'rgba(24, 26, 31, 0.14)';

  return (
    `[data-testid="prism-dock-ctrl-cornerStyle"],[data-prism-control="cornerStyle"],[data-field-id="cornerStyle"]{display:none!important;}` +
    `:host,:host([data-theme="light"]),:host([data-theme="dark"]){` +
      `color-scheme:${preset.polarity} !important;` +
      `--font-sans:'Space Grotesk','Noto Sans SC','PingFang SC',system-ui,sans-serif !important;` +
      `--font-mono:'IBM Plex Mono','Cascadia Mono',ui-monospace,monospace !important;` +
      `--rail-bg:${p.side} !important;` +
      `--dock-bg:${p.bg} !important;` +
      `--dock-solid:${p.bg} !important;` +
      `--group-bg:${p.elev} !important;` +
      `--group-hover:${p.sideHover} !important;` +
      `--recessed:${p.bg2} !important;` +
      `--recessed-focus:${p.bg} !important;` +
      `--ink-primary:${p.ink} !important;` +
      `--ink-secondary:${p.ink2} !important;` +
      `--ink-muted:${p.ink3} !important;` +
      `--ink-on-accent:${p.rowActiveInk} !important;` +
      `--seg-active-bg:${p.pop} !important;` +
      `--seg-active-ink:${p.ink} !important;` +
      `--accent:${p.accent} !important;` +
      `--accent-soft:${p.accentSoft} !important;` +
      `--accent-edge:${p.accentRing} !important;` +
      `--prism-blade:${p.accent} !important;` +
      `--prism-blade-glow:${p.ochre} !important;` +
      `--prism-top-sheen:${triStripe} !important;` +
      `--hairline:${p.lineSoft} !important;` +
      `--hairline-strong:${p.line} !important;` +
      `--radius-group:${rGroup} !important;` +
      `--radius-control:${rCtrl} !important;` +
      `--dock-shadow:0 24px 64px ${shadowColor}, -1.5px 0 0 ${p.sideBorder} !important;` +
    `}` +
    `.dock-drawer,.dock-panel,.prism-dock{background:${p.bg} !important;color:${p.ink} !important;border-left:1.5px solid ${p.sideBorder} !important;}` +
    `.dock-rail{background:${p.side} !important;border-left:1px solid ${p.lineSoft} !important;}` +
    `.dock-head{background:${p.side} !important;background-image:${triStripe} !important;background-size:100% 3px !important;background-position:top left !important;background-repeat:no-repeat !important;border-bottom:1px solid ${p.lineSoft} !important;}` +
    `.dock-title{color:${p.ink} !important;letter-spacing:0.02em;}` +
    `.head-btn,.rail-btn{border-radius:${rCtrl} !important;}` +
    `.rail-btn.is-active,.rail-btn[aria-selected="true"]{background:${p.elev} !important;color:${p.accent} !important;border:0 !important;box-shadow:inset 0 0 0 1px ${p.sideBorder}, 0 2px 6px rgba(0,0,0,${isDark ? '0.28' : '0.06'}) !important;}` +
    `.dock-section,.group-card,.dock-card,.prism-card{background:${p.elev} !important;border:1px solid ${p.sideBorder} !important;border-radius:${rGroup} !important;}` +
    `.dock-search-input,.prism-input{background:${p.bg2} !important;color:${p.ink} !important;border:1px solid ${p.sideBorder} !important;border-radius:${rCtrl} !important;}` +
    `.seg-group,.prism-seg,.dock-segment{background:${p.bg2} !important;border:1px solid ${p.line} !important;border-radius:${rCtrl} !important;}` +
    `:is(.seg-group,.prism-seg,.dock-segment) :is(button[aria-pressed="true"],button.is-active,.seg-btn.is-active){background:${p.pop} !important;color:${p.ink} !important;border:0 !important;border-radius:calc(${rCtrl} - 1.5px) !important;box-shadow:inset 0 0 0 1px ${p.sideBorder}, 0 1px 3px rgba(0,0,0,${isDark ? '0.32' : '0.08'}) !important;}` +
    `.dock-btn-primary{background:${p.accent} !important;color:${p.rowActiveInk} !important;border:1px solid ${p.accentStrong} !important;border-radius:${rCtrl} !important;}` +
    `.dock-btn-subtle,.btn-subtle{background:${p.bg2} !important;color:${p.ink} !important;border:1px solid ${p.line} !important;border-radius:${rCtrl} !important;}` +
    `:is(.prism-switch,.dock-switch){background:${p.bg2} !important;border:0 !important;box-shadow:inset 0 0 0 1px ${p.sideBorder} !important;}` +
    `:is(.prism-switch,.dock-switch):is([aria-checked="true"],.is-on,[data-checked="true"]){background:${p.accent} !important;border:0 !important;box-shadow:inset 0 0 0 1px ${p.accentStrong} !important;}` +
    `.dock-notice-soft,.group-notice{background:${p.bg2} !important;border:1px solid ${p.line} !important;color:${p.ink2} !important;border-radius:${rCtrl} !important;}` +
    `.ctrl-label,.dock-section-title{color:${p.ink} !important;}` +
    `.ctrl-desc,.dock-muted,.dock-section-sub{color:${p.ink2} !important;}` +
    `.micro-badge,.dock-modified-badge,.search-count{color:${p.ink} !important;border:1px solid ${p.sideBorder} !important;}`
  );
}

function syncPrismDockShadowStyle(enabled: boolean, preset: PhasePreset): void {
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

  const styleKey = `${preset.id}:${preset.polarity}`;
  if (!styleEl) {
    const el = document.createElement('style');
    el.id = DOCK_COMPAT_STYLE_ID;
    el.setAttribute('data-astra-key', styleKey);
    el.textContent = buildDockCompatCss(preset);
    sr.appendChild(el);
  } else if (styleEl.getAttribute('data-astra-key') !== styleKey) {
    styleEl.setAttribute('data-astra-key', styleKey);
    styleEl.textContent = buildDockCompatCss(preset);
  }
}

export function syncObsidianPrismInterop(enabled: boolean, preset: PhasePreset): void {
  try {
    syncPrismDockTheme(enabled, preset);
  } catch {
    // Never let third-party interop disrupt core overlay sync
  }
  try {
    syncPrismDockShadowStyle(enabled, preset);
  } catch {
    // Ignore
  }
}

export function resetObsidianPrismInterop(): void {
  lastSyncedPolarity = null;
  lastSyncDispatchAt = 0;
}
