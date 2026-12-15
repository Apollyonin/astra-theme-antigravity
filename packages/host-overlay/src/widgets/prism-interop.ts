import { prismWallpaperActive } from '../dom-adapters/selectors';
import type { HomeStyleId, PhasePreset } from '@ad-astra/design-tokens';

const DOCK_COMPAT_STYLE_ID = 'adastra-prism-dock-compat';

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

export function syncObsidianPrismInterop(enabled: boolean, preset: PhasePreset, homeStyle: HomeStyleId = 'ad-astra'): void {
  try {
    // Prism owns its theme, dock state and wallpaper. Only manage our stylesheet.
    const root = document.documentElement;
    if (enabled && root.dataset.astraHomeStyle !== homeStyle) root.dataset.astraHomeStyle = homeStyle;
    if (!enabled) root.removeAttribute('data-astra-home-style');
    syncPrismDockShadowStyle(enabled && !prismWallpaperActive(), preset);
  } catch {
    // Ignore
  }
}

export function resetObsidianPrismInterop(): void {
  document.documentElement.removeAttribute('data-astra-home-style');
  document.querySelector('[data-testid="ag-prism-dock-host"], #ag-prism-overlay-portal > [data-dock-layout]')
    ?.shadowRoot?.getElementById(DOCK_COMPAT_STYLE_ID)?.remove();
}
