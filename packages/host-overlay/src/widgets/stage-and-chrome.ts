import { NASALIZATION_AD_ASTRA_SVG, NASALIZATION_LONE_TRAIL_SVG, type HomeStyleId, type PhasePreset } from '@ad-astra/design-tokens';
import { getMainWorkspace, hasRenderedMessages } from '../dom-adapters/host-adapter';

const START_TS = Date.now();
let lastHeroHidden: boolean | null = null;
let lastHeroLeft = '';
let lastHeroEpigraph = '';
let lastHeroGeomKey = '';

export function formatMET(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `T+${h}:${m}:${s}`;
}

function buildCornerRegistrationMarks(): string {
  const corners = [
    { cls: 'adastra-cm-tl', rot: '0', tag: 'TRM-01 // 359°N', tx: '8', ty: '52', anchor: 'start' },
    { cls: 'adastra-cm-tr', rot: '90', tag: 'CRT-01 // SYNC', tx: '50', ty: '52', anchor: 'end' },
    { cls: 'adastra-cm-br', rot: '180', tag: 'RHINE // OS.3.6', tx: '50', ty: '10', anchor: 'end' },
    { cls: 'adastra-cm-bl', rot: '270', tag: 'ARC-01 // LOCK', tx: '8', ty: '10', anchor: 'start' },
  ];
  return corners
    .map(
      (c) =>
        `<svg class="adastra-corner-mark ${c.cls}" viewBox="0 0 64 58" fill="none">` +
          `<g transform="rotate(${c.rot} 28 28)">` +
            '<path d="M4 20V4H20" stroke="currentColor" stroke-width="1"/>' +
            '<path class="adastra-cm-accent" d="M10 14H18M14 10V18" stroke="currentColor" stroke-width="1"/>' +
            '<circle class="adastra-cm-accent" cx="14" cy="14" r="2.1" fill="currentColor" fill-opacity="0.35"/>' +
            '<path d="M26 4V8M34 4V7M42 4V9M4 26H8M4 34H7M4 42H9" stroke="currentColor" stroke-width="0.8" stroke-opacity="0.7"/>' +
          '</g>' +
          `<text x="${c.tx}" y="${c.ty}" text-anchor="${c.anchor}" fill="currentColor" fill-opacity="0.46" font-family="monospace" font-size="5.5" letter-spacing="0.8">${c.tag}</text>` +
        '</svg>'
    )
    .join('');
}

function hasHomeScreenContent(main: HTMLElement): boolean {
  if (
    main.querySelector(
      '.agy-home, [data-testid="home-screen"], .surface-composer ~ div h1, .ag-cs-home-panel, [data-ag-cs-home-sheet="1"], iframe, webview'
    ) !== null
  ) {
    return true;
  }
  const headings = main.querySelectorAll('h1, h2');
  for (let i = 0; i < headings.length; i += 1) {
    const text = headings[i].textContent?.trim();
    if (text && text.length > 0) return true;
  }
  return false;
}

const PRISM_FILTER_VER = '2';

function ensurePrismFilterDefs(enabled: boolean): void {
  const existing = document.getElementById('adastra-prism-filters');
  if (!enabled || !document.body) {
    existing?.remove();
    return;
  }
  if (existing && existing.getAttribute('data-astra-prism-ver') === PRISM_FILTER_VER) return;

  const svg =
    existing ||
    (typeof document.createElementNS === 'function'
      ? document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      : document.createElement('svg'));
  svg.id = 'adastra-prism-filters';
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('data-astra-prism-ver', PRISM_FILTER_VER);
  svg.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none;overflow:hidden';
  svg.innerHTML =
    '<defs>' +
      '<filter id="adastra-prism-lunar" color-interpolation-filters="sRGB">' +
        '<feColorMatrix type="matrix" values="-0.031 0.191 0.44 0 0.36  0.44 -0.031 0.191 0 0.35  0.191 0.44 -0.031 0 0.32  0 0 0 1 0"/>' +
      '</filter>' +
      '<filter id="adastra-prism-starfield" color-interpolation-filters="sRGB">' +
        '<feColorMatrix type="matrix" values="-0.035 0.32 0.675 0 0  0.675 -0.035 0.32 0 0  0.32 0.675 -0.035 0 0  0 0 0 1 0"/>' +
      '</filter>' +
      '<filter id="adastra-prism-rhine" color-interpolation-filters="sRGB">' +
        '<feColorMatrix type="matrix" values="0.28 0.18 0.24 0 0.46  0.14 0.22 0.16 0 0.40  0.08 0.16 0.10 0 0.36  0 0 0 1 0"/>' +
      '</filter>' +
      '<filter id="adastra-prism-stasis" color-interpolation-filters="sRGB">' +
        '<feColorMatrix type="matrix" values="0.54 0.38 0.48 0 0  0.32 0.36 0.30 0 0  0.22 0.26 0.22 0 0  0 0 0 1 0"/>' +
      '</filter>' +
    '</defs>';
  if (!existing) document.body.appendChild(svg);
}

export function syncStageLayer(enabled: boolean, preset: PhasePreset, sshHost?: string | null): void {
  ensurePrismFilterDefs(enabled);
  if (!enabled || !document.body) {
    document.getElementById('adastra-topbar-drag-strip')?.remove();
    document.getElementById('adastra-stage-layer')?.remove();
    document.getElementById('adastra-cinema-ribbon')?.remove();
    document.getElementById('adastra-deck-brand')?.remove();
    return;
  }

  let dragStrip = document.getElementById('adastra-topbar-drag-strip');
  if (!dragStrip) {
    dragStrip = document.createElement('div');
    dragStrip.id = 'adastra-topbar-drag-strip';
    dragStrip.className = 'notranslate';
    dragStrip.setAttribute('aria-hidden', 'true');
  }
  if (typeof document.body.insertBefore === 'function' && document.body.firstChild) {
    if (dragStrip.parentElement !== document.body || document.body.firstChild !== dragStrip) {
      document.body.insertBefore(dragStrip, document.body.firstChild);
    }
  } else {
    document.body.appendChild(dragStrip);
  }

  let stage = document.getElementById('adastra-stage-layer');
  if (!stage) {
    stage = document.createElement('div');
    stage.id = 'adastra-stage-layer';
    stage.className = 'notranslate';
    stage.setAttribute('aria-hidden', 'true');
    stage.innerHTML =
      '<canvas id="adastra-fx-canvas"></canvas>' +
      '<div class="adastra-stage-scanline" aria-hidden="true"></div>' +
      buildCornerRegistrationMarks();
    const root = document.getElementById('root');
    if (root) document.body.insertBefore(stage, root);
    else document.body.appendChild(stage);
  }
  stage.style.pointerEvents = 'none';
  stage.style.zIndex = '-1';
  const root = document.getElementById('root');
  if (root && stage.parentElement === document.body && stage.nextElementSibling !== root) {
    document.body.insertBefore(stage, root);
  }

  // Background atmosphere is rendered via WebGL optical field (#adastra-fx-canvas)
  // instead of heavy rotating wireframe SVG overlays; clean up any legacy SVG stages.
  document.getElementById('adastra-orbital-stage')?.remove();
  document.getElementById('adastra-survey-rings')?.remove();

  const isCrtPreset = preset.id === 'monochrome' || preset.id === 'cathode';
  let tvStage = document.getElementById('adastra-crt-tv-stage');
  const tvMode = preset.id === 'cathode' ? 'dark' : 'light';
  if (isCrtPreset) {
    const crtVeil =
      '<div class="adastra-tv-scanlines"></div>' +
      '<div class="adastra-tv-vignette"></div>' +
      `<div class="adastra-tv-osd">${tvMode === 'dark' ? 'CH 06 · FRISTON · 60Hz' : 'CH 05 · PRESERVER · 60Hz'}</div>`;
    if (!tvStage) {
      tvStage = document.createElement('div');
      tvStage.id = 'adastra-crt-tv-stage';
      tvStage.setAttribute('aria-hidden', 'true');
      tvStage.setAttribute('data-tv-mode', tvMode);
      tvStage.innerHTML = crtVeil;
      stage.appendChild(tvStage);
    } else if (tvStage.getAttribute('data-tv-mode') !== tvMode) {
      tvStage.setAttribute('data-tv-mode', tvMode);
      tvStage.innerHTML = crtVeil;
    }
  } else {
    tvStage?.remove();
  }

  // Mount Cinema Ribbon directly on body with high z-index so sidebar never covers bottom-left
  if (!document.getElementById('adastra-cinema-ribbon')) {
    const ribbon = document.createElement('div');
    ribbon.id = 'adastra-cinema-ribbon';
    ribbon.className = 'adastra-cinema-ribbon notranslate';
    ribbon.setAttribute('aria-hidden', 'true');
    ribbon.innerHTML =
      '<span class="adastra-rib-left">' +
        '<span class="adastra-rib-beacon"></span>' +
        '<span class="adastra-rib-ssh" id="adastra-rib-ssh" hidden></span>' +
        '<span><span class="adastra-rib-stripe" aria-hidden="true"></span> RHINE LAB PIONEER PROJECT // <span class="adastra-rib-phase" id="adastra-rib-phase">TRIMOUNT DOME</span></span>' +
      '</span>' +
      '<span class="adastra-rib-mid">' +
        '<span class="adastra-rib-eq"><i></i><i></i><i></i></span>' +
        '<span id="adastra-rib-clock">T+00:00:00</span>' +
        '<span id="adastra-rib-callsign">CRT-01 · F1-F6 DECK · ARCHIVE DRIVE</span>' +
        '<span id="adastra-rib-optics" class="adastra-rib-optics">OPTICS // LIVE</span>' +
      '</span>';
    document.body.appendChild(ribbon);
  }

  const ribSsh = document.getElementById('adastra-rib-ssh') as HTMLElement | null;
  if (ribSsh) {
    const hostText = typeof sshHost === 'string' && sshHost.trim() ? sshHost.trim() : '';
    if (hostText) {
      ribSsh.hidden = false;
      ribSsh.textContent = `SSH // ${hostText}`;
      ribSsh.title = `当前 SSH 远程主机：${hostText}`;
    } else {
      ribSsh.hidden = true;
      ribSsh.textContent = '';
      ribSsh.removeAttribute('title');
    }
  }

  const phEl = document.getElementById('adastra-rib-phase');
  if (phEl) phEl.textContent = preset.english;
  const callsign = document.getElementById('adastra-rib-callsign');
  if (callsign) callsign.textContent = `${preset.code} · ${preset.english} · ARCHIVE DRIVE`;
  const isEco =
    document.documentElement.getAttribute('data-astra-power') === 'low' ||
    document.documentElement.getAttribute('data-astra-motion') === 'off';
  const optics = document.getElementById('adastra-rib-optics');
  if (optics) optics.textContent = isEco ? 'OPTICS // ECO STATIC' : 'OPTICS // LIVE';
  refreshStageClock();
}

export function refreshStageClock(): void {
  if (document.hidden) return;
  const ribClock = document.getElementById('adastra-rib-clock');
  if (ribClock) ribClock.textContent = formatMET(Date.now() - START_TS);
  const isEco =
    document.documentElement.getAttribute('data-astra-power') === 'low' ||
    document.documentElement.getAttribute('data-astra-motion') === 'off';
  const optics = document.getElementById('adastra-rib-optics');
  if (optics) optics.textContent = isEco ? 'OPTICS // ECO STATIC' : 'OPTICS // LIVE';
}

export function syncSidebarCrest(_enabled: boolean): void {
  // Brand nameplate & function keycaps now live inside Shadow DOM #adastra-command-deck-host
  document.getElementById('adastra-sidebar-crest')?.remove();
  document.getElementById('adastra-deck-brand')?.remove();
}

export function syncEmptyHero(enabled: boolean, _constellation: boolean, preset: PhasePreset, homeStyle: HomeStyleId = 'ad-astra'): void {
  let hero = document.getElementById('adastra-empty-hero');
  const main = getMainWorkspace();
  if (!enabled || homeStyle === 'obsidian-prism' || !main || !document.body) {
    hero?.remove();
    lastHeroHidden = null;
    lastHeroLeft = '';
    lastHeroEpigraph = '';
    lastHeroGeomKey = '';
    return;
  }

  const shouldHide = hasRenderedMessages() || hasHomeScreenContent(main);
  if (!hero) {
    if (shouldHide) {
      // Skip mounting empty hero altogether inside active conversations or native home screens
      return;
    }
    hero = document.createElement('div');
    hero.id = 'adastra-empty-hero';
    hero.className = 'notranslate';
    hero.style.pointerEvents = 'none';
    hero.style.zIndex = '0';
    hero.innerHTML =
      '<div class="adastra-eh-ephemeris" id="adastra-eh-ephemeris">EPHEMERIS // STANDBY</div>' +
      '<div class="adastra-eh-kicker">RHINE LAB PIONEER PROJECT</div>' +
      `<div class="adastra-eh-title adastra-eh-wordmark" aria-label="Ad Astra">${NASALIZATION_AD_ASTRA_SVG}</div>` +
      `<div class="adastra-eh-lone-trail" aria-label="Lone Trail">${NASALIZATION_LONE_TRAIL_SVG}</div>` +
      '<div class="adastra-eh-stripe"></div>' +
      '<div class="adastra-eh-sub" id="adastra-eh-epigraph"></div>';

    document.body.appendChild(hero);
    lastHeroHidden = null;
    lastHeroLeft = '';
    lastHeroEpigraph = '';
  }

  hero.style.pointerEvents = 'none';
  hero.style.zIndex = '0';

  if (lastHeroHidden !== shouldHide) {
    lastHeroHidden = shouldHide;
    hero.classList.toggle('hidden', shouldHide);
    hero.style.display = shouldHide ? 'none' : '';
  }

  // Zero layout reads or DOM writes while hero is hidden
  if (shouldHide) {
    lastHeroGeomKey = '';
    return;
  }

  if (lastHeroEpigraph !== preset.epigraph) {
    lastHeroEpigraph = preset.epigraph;
    const ep = document.getElementById('adastra-eh-epigraph');
    if (ep) ep.textContent = preset.epigraph;
  }

  const heroGeomKey = `${window.innerWidth || 0}x${window.innerHeight || 0}:${document.documentElement.style.getPropertyValue('--astra-archive-width')}:${document.documentElement.getAttribute('data-astra-has-aux') || ''}`;
  if (heroGeomKey === lastHeroGeomKey && lastHeroLeft) {
    return;
  }
  lastHeroGeomKey = heroGeomKey;

  const monitor = document.querySelector('[data-astra-module="crt-monitor"]') as HTMLElement | null;
  const targetBox = monitor || main;
  const mainRect = targetBox.getBoundingClientRect();
  const nextLeft = mainRect.width > 120 ? `${Math.round(mainRect.left + mainRect.width / 2)}px` : '42%';
  if (nextLeft !== lastHeroLeft) {
    lastHeroLeft = nextLeft;
    hero.style.left = nextLeft;
  }
}
