import type { PhasePreset } from '@ad-astra/design-tokens';
import { getMainWorkspace, hasRenderedMessages } from '../dom-adapters/host-adapter';

const START_TS = Date.now();
let lastHeroHidden: boolean | null = null;
let lastHeroLeft = '';
let lastHeroEpigraph = '';
let lastHeroConstellation: boolean | null = null;

const CONSTELLATION_NODES = [
  { id: 'TRM-01', x: 34, y: 42, label: 'TRIMOUNT // 359°N' },
  { id: 'AST-02', x: 80, y: 26, label: 'ORBITAL HORIZON // +18.4 AU' },
  { id: 'RHN-03', x: 128, y: 58, label: 'GI-DB ARCHIVE // 04:12' },
  { id: 'ARC-04', x: 112, y: 122, label: 'HALL OF STASIS // 0.00 G' },
  { id: 'LNT-05', x: 46, y: 118, label: 'LONE TRAIL // LIFTOFF' },
];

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
  if (main.querySelector('[data-testid="home-screen"], .surface-composer ~ div h1') !== null) {
    return true;
  }
  const headings = main.querySelectorAll('h1, h2');
  for (let i = 0; i < headings.length; i += 1) {
    const text = headings[i].textContent?.trim();
    if (text && text.length > 0) return true;
  }
  return false;
}

export function syncStageLayer(enabled: boolean, preset: PhasePreset): void {
  if (!enabled || !document.body) {
    document.getElementById('adastra-stage-layer')?.remove();
    document.getElementById('adastra-cinema-ribbon')?.remove();
    document.getElementById('adastra-deck-brand')?.remove();
    return;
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
      buildCornerRegistrationMarks() +
      '<svg class="adastra-stage-ripples" viewBox="0 0 640 640" fill="none">' +
        '<g class="adastra-spin-slow">' +
          '<circle cx="320" cy="320" r="290" stroke="currentColor" stroke-width="1" stroke-dasharray="6 10"/>' +
          '<circle cx="320" cy="320" r="245" stroke="currentColor" stroke-width="0.9"/>' +
          '<circle cx="320" cy="320" r="200" stroke="currentColor" stroke-width="0.8" stroke-dasharray="3 7"/>' +
          '<line x1="320" y1="16" x2="320" y2="624" stroke="currentColor" stroke-width="0.7" stroke-dasharray="4 10"/>' +
          '<line x1="16" y1="320" x2="624" y2="320" stroke="currentColor" stroke-width="0.7" stroke-dasharray="4 10"/>' +
          '<path d="M320 22V38M320 602V618M22 320H38M602 320H618" stroke="currentColor" stroke-width="1.1"/>' +
          '<path d="M115 115L125 125M515 515L525 525M525 115L515 125M125 515L115 525" stroke="currentColor" stroke-width="0.9"/>' +
        '</g>' +
        '<g class="adastra-spin-rev">' +
          '<ellipse class="adastra-ripple-hi" cx="320" cy="320" rx="268" ry="122" transform="rotate(-26 320 320)" stroke="currentColor" stroke-width="1.2" stroke-dasharray="10 6"/>' +
          '<ellipse cx="320" cy="320" rx="196" ry="84" transform="rotate(24 320 320)" stroke="currentColor" stroke-width="1"/>' +
          '<circle class="adastra-ripple-hi" cx="508" cy="238" r="5" fill="currentColor"/>' +
        '</g>' +
      '</svg>' +
      '<svg class="adastra-stage-compass" viewBox="0 0 420 420" fill="none">' +
        '<g class="adastra-compass-outer">' +
          '<circle cx="210" cy="210" r="192" stroke="currentColor" stroke-width="0.9" stroke-dasharray="3 9"/>' +
          '<circle cx="210" cy="210" r="158" stroke="currentColor" stroke-width="0.8" stroke-dasharray="32 14 8 14"/>' +
          '<path d="M210 10V24M210 396V410M10 210H24M396 210H410" stroke="currentColor" stroke-width="1.1"/>' +
        '</g>' +
        '<g class="adastra-compass-inner">' +
          '<circle cx="210" cy="210" r="118" stroke="currentColor" stroke-width="0.9" stroke-dasharray="18 10"/>' +
          '<path d="M98 210 L114 206 L114 214 Z" fill="var(--astra-ochre, #e59a38)" fill-opacity="0.72"/>' +
          '<circle cx="328" cy="210" r="3.6" fill="var(--astra-ochre, #e59a38)" fill-opacity="0.78"/>' +
        '</g>' +
      '</svg>';
    document.body.appendChild(stage);
  }
  stage.style.pointerEvents = 'none';
  stage.style.zIndex = '0';

  // Mount Cinema Ribbon directly on body with high z-index so sidebar never covers bottom-left
  if (!document.getElementById('adastra-cinema-ribbon')) {
    const ribbon = document.createElement('div');
    ribbon.id = 'adastra-cinema-ribbon';
    ribbon.className = 'adastra-cinema-ribbon notranslate';
    ribbon.setAttribute('aria-hidden', 'true');
    ribbon.innerHTML =
      '<span class="adastra-rib-left">' +
        '<span class="adastra-rib-beacon"></span>' +
        '<span>RHINE LAB PIONEER PROJECT // <span class="adastra-rib-phase" id="adastra-rib-phase">LUNAR WHITE</span></span>' +
      '</span>' +
      '<span class="adastra-rib-mid">' +
        '<span class="adastra-rib-eq"><i></i><i></i><i></i></span>' +
        '<span id="adastra-rib-clock">T+00:00:00</span>' +
        '<span>CRT-01 · F1-F6 DECK · ARCHIVE DRIVE</span>' +
      '</span>';
    document.body.appendChild(ribbon);
  }

  const phEl = document.getElementById('adastra-rib-phase');
  if (phEl) phEl.textContent = preset.english;
  refreshStageClock();
}

export function refreshStageClock(): void {
  const ribClock = document.getElementById('adastra-rib-clock');
  if (ribClock) ribClock.textContent = formatMET(Date.now() - START_TS);
}

export function syncSidebarCrest(_enabled: boolean): void {
  // Brand nameplate & function keycaps now live inside Shadow DOM #adastra-command-deck-host
  document.getElementById('adastra-sidebar-crest')?.remove();
  document.getElementById('adastra-deck-brand')?.remove();
}

export function syncEmptyHero(enabled: boolean, constellation: boolean, preset: PhasePreset): void {
  let hero = document.getElementById('adastra-empty-hero');
  const main = getMainWorkspace();
  if (!enabled || !main || !document.body) {
    hero?.remove();
    lastHeroHidden = null;
    lastHeroLeft = '';
    lastHeroEpigraph = '';
    lastHeroConstellation = null;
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
      '<svg class="adastra-eh-rings" viewBox="0 0 160 160" fill="none">' +
        '<circle cx="80" cy="80" r="68" stroke="currentColor" stroke-opacity="0.26" stroke-width="1" stroke-dasharray="4 6"/>' +
        '<circle cx="80" cy="80" r="48" stroke="currentColor" stroke-opacity="0.4" stroke-width="1"/>' +
        '<ellipse cx="80" cy="80" rx="64" ry="24" transform="rotate(-24 80 80)" stroke="var(--astra-accent, #b93a32)" stroke-width="1.4"/>' +
        '<g id="adastra-eh-constellation">' +
          '<polyline points="34,42 80,26 128,58 112,122 46,118 34,42" stroke="var(--astra-teal, #74b8ae)" stroke-opacity="0.45" stroke-width="0.9" stroke-dasharray="2 3"/>' +
          CONSTELLATION_NODES.map(
            (n) =>
              `<circle class="adastra-eh-node" data-ephemeris="${n.label}" cx="${n.x}" cy="${n.y}" r="3.4" fill="var(--astra-ochre, #e59a38)"/>`
          ).join('') +
        '</g>' +
        '<circle cx="80" cy="80" r="4" fill="var(--astra-ochre, #e59a38)"/>' +
      '</svg>' +
      '<div class="adastra-eh-ephemeris" id="adastra-eh-ephemeris">EPHEMERIS // STANDBY</div>' +
      '<div class="adastra-eh-kicker">RHINE LAB PIONEER PROJECT</div>' +
      '<div class="adastra-eh-title">Ad Astra</div>' +
      '<div class="adastra-eh-stripe"></div>' +
      '<div class="adastra-eh-sub" id="adastra-eh-epigraph"></div>';

    document.body.appendChild(hero);
    lastHeroHidden = null;
    lastHeroLeft = '';
    lastHeroEpigraph = '';
    lastHeroConstellation = null;
  }

  hero.style.pointerEvents = 'none';
  hero.style.zIndex = '0';

  if (lastHeroHidden !== shouldHide) {
    lastHeroHidden = shouldHide;
    hero.classList.toggle('hidden', shouldHide);
    hero.style.display = shouldHide ? 'none' : '';
  }

  // Zero layout reads or DOM writes while hero is hidden
  if (shouldHide) return;

  if (lastHeroConstellation !== constellation) {
    lastHeroConstellation = constellation;
    const constellationEl = hero.querySelector('#adastra-eh-constellation') as SVGGElement | null;
    if (constellationEl) {
      constellationEl.style.display = constellation ? '' : 'none';
    }
  }
  if (lastHeroEpigraph !== preset.epigraph) {
    lastHeroEpigraph = preset.epigraph;
    const ep = document.getElementById('adastra-eh-epigraph');
    if (ep) ep.textContent = preset.epigraph;
  }

  const monitor = document.querySelector('[data-astra-module="crt-monitor"]') as HTMLElement | null;
  const targetBox = monitor || main;
  const mainRect = targetBox.getBoundingClientRect();
  const nextLeft = mainRect.width > 120 ? `${Math.round(mainRect.left + mainRect.width / 2)}px` : '42%';
  if (nextLeft !== lastHeroLeft) {
    lastHeroLeft = nextLeft;
    hero.style.left = nextLeft;
  }
}
