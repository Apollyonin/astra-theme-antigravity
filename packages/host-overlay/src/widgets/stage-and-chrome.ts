import type { PhasePreset } from '@ad-astra/design-tokens';
import { getMainWorkspace, hasRenderedMessages } from '../dom-adapters/host-adapter';

const START_TS = Date.now();
let lastHeroHidden: boolean | null = null;
let lastHeroLeft = '';
let lastHeroEpigraph = '';
let lastHeroConstellation: boolean | null = null;
let lastHeroGeomKey = '';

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
  if (
    main.querySelector(
      '[data-testid="home-screen"], .surface-composer ~ div h1, .ag-cs-home-panel, [data-ag-cs-home-sheet="1"], iframe, webview'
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

function buildOrbitalStageMarkup(): string {
  return (
    '<svg class="adastra-stage-vernier" viewBox="0 0 420 260" fill="none">' +
      '<path d="M14 26 H188 M14 26 V168" stroke="currentColor" stroke-width="0.9" stroke-opacity="0.72"/>' +
      '<path d="M40 20V26M70 22V26M100 18V26M130 22V26M160 20V26" stroke="currentColor" stroke-width="0.8"/>' +
      '<path d="M8 52H14M10 78H14M6 104H14M10 130H14M8 156H14" stroke="currentColor" stroke-width="0.8"/>' +
      '<rect x="20" y="34" width="12" height="2" fill="var(--astra-accent, #b93a32)" fill-opacity="0.75"/>' +
      '<rect x="34" y="34" width="12" height="2" fill="var(--astra-ochre, #e59a38)" fill-opacity="0.75"/>' +
      '<rect x="48" y="34" width="12" height="2" fill="var(--astra-teal, #74b8ae)" fill-opacity="0.75"/>' +
      '<line x1="20" y1="54" x2="218" y2="210" stroke="currentColor" stroke-width="0.75" stroke-dasharray="4 6" stroke-opacity="0.55"/>' +
      '<circle cx="138" cy="147" r="14" stroke="currentColor" stroke-width="0.85" stroke-dasharray="3 4"/>' +
      '<circle cx="138" cy="147" r="2.6" fill="var(--astra-ochre, #e59a38)" fill-opacity="0.8"/>' +
      '<path d="M128 147 H148 M138 137 V157" stroke="currentColor" stroke-width="0.7" stroke-opacity="0.75"/>' +
      '<text x="20" y="48" fill="currentColor" fill-opacity="0.72" font-family="monospace" font-size="7.5" letter-spacing="1.4">FAR-SIGHT OPTICS // SEC-04</text>' +
      '<text x="20" y="182" fill="currentColor" fill-opacity="0.55" font-family="monospace" font-size="7" letter-spacing="1.2">RHINE LAB · PIONEER // RA 14h29m · DEC -62°40\'</text>' +
    '</svg>' +
    '<svg class="adastra-stage-horizon" viewBox="0 0 960 460" fill="none">' +
      '<g class="adastra-horizon-drift">' +
        '<path d="M72 456 Q 520 148 952 292" stroke="currentColor" stroke-width="1.15" stroke-opacity="0.78"/>' +
        '<path d="M148 458 Q 542 192 954 334" stroke="var(--astra-teal, #74b8ae)" stroke-width="1" stroke-dasharray="5 7" stroke-opacity="0.7"/>' +
        '<path d="M22 456 Q 486 98 948 242" stroke="var(--astra-ochre, #e59a38)" stroke-width="0.85" stroke-dasharray="2 8" stroke-opacity="0.62"/>' +
        '<path d="M360 278 L368 266 M480 245 L484 231 M600 232 L600 218 M720 238 L716 224 M836 262 L828 249" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.65"/>' +
        '<circle cx="484" cy="245" r="5.5" stroke="var(--astra-ochre, #e59a38)" stroke-width="1.1"/>' +
        '<circle cx="484" cy="245" r="2.4" fill="var(--astra-ochre, #e59a38)"/>' +
        '<circle cx="720" cy="238" r="4.5" stroke="var(--astra-accent, #b93a32)" stroke-width="1.1"/>' +
        '<circle cx="720" cy="238" r="2" fill="var(--astra-accent, #b93a32)"/>' +
        '<circle cx="600" cy="278" r="3" fill="var(--astra-teal, #74b8ae)"/>' +
        '<g transform="translate(808, 300) scale(0.95)" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.72">' +
          '<path d="M10 18c-3.3 0-6-2.7-6-6s2.7-6 6-6c4.2 0 7.2 4.2 10 6 2.8 1.8 5.8 6 10 6 3.3 0 6-2.7 6-6s-2.7-6-6-6c-4.2 0-7.2 4.2-10 6-2.8 1.8-5.8 6-10 6z"/>' +
          '<line x1="7.5" y1="12" x2="12.5" y2="12" stroke-width="1.1"/>' +
          '<line x1="10" y1="9.5" x2="10" y2="14.5" stroke-width="1.1"/>' +
          '<line x1="27.5" y1="12" x2="32.5" y2="12" stroke-width="1.1"/>' +
        '</g>' +
        '<text x="484" y="216" text-anchor="middle" fill="currentColor" fill-opacity="0.72" font-family="monospace" font-size="8" letter-spacing="1.8">ORBITAL HORIZON // ALT 408.2 KM</text>' +
        '<text x="720" y="212" text-anchor="middle" fill="var(--astra-ochre, #e59a38)" fill-opacity="0.78" font-family="monospace" font-size="7.5" letter-spacing="1.6">APOGEE SYNC</text>' +
        '<text x="760" y="348" text-anchor="end" fill="currentColor" fill-opacity="0.58" font-family="monospace" font-size="7.5" letter-spacing="1.5">LONE TRAIL · VECTOR +359°</text>' +
      '</g>' +
    '</svg>' +
    '<svg class="adastra-stage-ripples" viewBox="0 0 640 640" fill="none">' +
      '<g class="adastra-spin-slow">' +
        '<circle cx="320" cy="320" r="290" stroke="currentColor" stroke-width="1" stroke-dasharray="6 10"/>' +
        '<circle cx="320" cy="320" r="245" stroke="currentColor" stroke-width="0.9"/>' +
        '<circle cx="320" cy="320" r="200" stroke="currentColor" stroke-width="0.8" stroke-dasharray="3 7"/>' +
        '<line x1="320" y1="16" x2="320" y2="624" stroke="currentColor" stroke-width="0.7" stroke-dasharray="4 10"/>' +
        '<line x1="16" y1="320" x2="624" y2="320" stroke="currentColor" stroke-width="0.7" stroke-dasharray="4 10"/>' +
        '<path d="M320 22V38M320 602V618M22 320H38M602 320H618" stroke="currentColor" stroke-width="1.1"/>' +
        '<path d="M115 115L125 125M515 515L525 525M525 115L515 125M125 515L115 525" stroke="currentColor" stroke-width="0.9"/>' +
        '<text x="326" y="42" fill="currentColor" fill-opacity="0.65" font-family="monospace" font-size="8" letter-spacing="1.2">000°N</text>' +
        '<text x="580" y="314" fill="currentColor" fill-opacity="0.65" font-family="monospace" font-size="8" letter-spacing="1.2">090°E</text>' +
        '<text x="326" y="608" fill="currentColor" fill-opacity="0.65" font-family="monospace" font-size="8" letter-spacing="1.2">180°S</text>' +
        '<text x="42" y="314" fill="currentColor" fill-opacity="0.65" font-family="monospace" font-size="8" letter-spacing="1.2">270°W</text>' +
      '</g>' +
      '<g class="adastra-spin-rev">' +
        '<ellipse class="adastra-ripple-hi" cx="320" cy="320" rx="268" ry="122" transform="rotate(-26 320 320)" stroke="currentColor" stroke-width="1.2" stroke-dasharray="10 6"/>' +
        '<ellipse cx="320" cy="320" rx="196" ry="84" transform="rotate(24 320 320)" stroke="currentColor" stroke-width="1"/>' +
        '<circle class="adastra-ripple-hi" cx="508" cy="238" r="5" fill="currentColor"/>' +
        '<circle cx="152" cy="402" r="3.6" fill="var(--astra-teal, #74b8ae)"/>' +
        '<circle cx="152" cy="402" r="8" stroke="var(--astra-teal, #74b8ae)" stroke-opacity="0.48" stroke-width="0.9"/>' +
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
    '</svg>' +
    '<svg class="adastra-stage-station" viewBox="0 0 360 320" fill="none">' +
      '<path d="M18 286 Q164 206 336 62" stroke="currentColor" stroke-width="0.95" stroke-opacity="0.72"/>' +
      '<path d="M26 294 Q170 214 340 72" stroke="var(--astra-teal, #74b8ae)" stroke-width="0.75" stroke-dasharray="2 5" stroke-opacity="0.56"/>' +
      '<circle cx="96" cy="240" r="2.1" fill="currentColor" fill-opacity="0.52"/>' +
      '<text x="86" y="255" fill="currentColor" fill-opacity="0.52" font-family="monospace" font-size="7" letter-spacing="1.1">-10M</text>' +
      '<circle cx="272" cy="116" r="2.1" fill="currentColor" fill-opacity="0.52"/>' +
      '<text x="278" y="128" fill="currentColor" fill-opacity="0.52" font-family="monospace" font-size="7" letter-spacing="1.1">+10M</text>' +
      '<path d="M46 270 L50 264 L54 270 Z" stroke="var(--astra-ochre, #e59a38)" stroke-width="0.9" fill="none"/>' +
      '<text x="58" y="274" fill="var(--astra-ochre, #e59a38)" fill-opacity="0.72" font-family="monospace" font-size="7" letter-spacing="1.1">AN 118.4°E</text>' +
      '<g transform="translate(186 174)">' +
        '<circle cx="0" cy="0" r="12" stroke="currentColor" stroke-width="0.8" stroke-dasharray="2.5 3" stroke-opacity="0.68"/>' +
        '<rect x="-6" y="-3" width="12" height="6" rx="1" stroke="currentColor" stroke-width="0.95" stroke-opacity="0.86"/>' +
        '<line x1="-10" y1="0" x2="10" y2="0" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.78"/>' +
        '<line x1="0" y1="-8" x2="0" y2="8" stroke="currentColor" stroke-width="0.8" stroke-opacity="0.66"/>' +
        '<circle cx="0" cy="0" r="2.4" fill="var(--astra-accent, #c73f32)"/>' +
      '</g>' +
      '<path d="M196 164 L218 142 H334" stroke="currentColor" stroke-width="0.75" stroke-opacity="0.52"/>' +
      '<text x="220" y="137" fill="currentColor" fill-opacity="0.74" font-family="monospace" font-size="7.8" letter-spacing="1.3">STA-01 // ORBITAL LAB</text>' +
      '<text x="220" y="153" fill="var(--astra-ochre, #e59a38)" fill-opacity="0.74" font-family="monospace" font-size="7" letter-spacing="1.2">INC 51.6° · ALT 408 KM</text>' +
    '</svg>' +
    '<svg class="adastra-stage-satellite" viewBox="0 0 280 200" fill="none">' +
      '<path d="M20 176 Q142 78 266 56" stroke="currentColor" stroke-width="0.9" stroke-opacity="0.66"/>' +
      '<circle cx="78" cy="134" r="1.9" fill="currentColor" fill-opacity="0.48"/>' +
      '<text x="58" y="149" fill="currentColor" fill-opacity="0.48" font-family="monospace" font-size="6.8" letter-spacing="1">T-05M</text>' +
      '<circle cx="224" cy="66" r="1.9" fill="currentColor" fill-opacity="0.48"/>' +
      '<text x="220" y="79" fill="currentColor" fill-opacity="0.48" font-family="monospace" font-size="6.8" letter-spacing="1">T+05M</text>' +
      '<g transform="translate(152 92)">' +
        '<circle cx="0" cy="0" r="8.5" stroke="currentColor" stroke-width="0.8" stroke-dasharray="2 2.5" stroke-opacity="0.62"/>' +
        '<line x1="-7" y1="0" x2="7" y2="0" stroke="currentColor" stroke-width="0.9" stroke-opacity="0.78"/>' +
        '<line x1="0" y1="-5" x2="0" y2="5" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.72"/>' +
        '<circle cx="0" cy="0" r="2.8" fill="var(--astra-teal, #74b8ae)"/>' +
      '</g>' +
      '<path d="M160 84 L176 68 H266" stroke="currentColor" stroke-width="0.75" stroke-opacity="0.5"/>' +
      '<text x="178" y="63" fill="currentColor" fill-opacity="0.72" font-family="monospace" font-size="7.6" letter-spacing="1.2">SAT-09 // RELAY</text>' +
      '<text x="178" y="78" fill="var(--astra-teal, #74b8ae)" fill-opacity="0.74" font-family="monospace" font-size="6.8" letter-spacing="1.1">RA 14h28m · +22°</text>' +
    '</svg>'
  );
}

function buildSurveyRingsMarkup(): string {
  return (
    '<svg class="adastra-stage-medallion" viewBox="0 0 420 420" fill="none">' +
      '<defs>' +
        '<path id="adastra-ring-text-arc" d="M 80 210 A 130 130 0 1 1 340 210 A 130 130 0 1 1 80 210"/>' +
      '</defs>' +
      '<circle cx="210" cy="210" r="196" stroke="var(--astra-ochre, #f09c46)" stroke-width="1.2" stroke-dasharray="18 8 4 8" stroke-opacity="0.50"/>' +
      '<circle cx="210" cy="210" r="184" stroke="var(--astra-teal, #b8421a)" stroke-width="2.2" stroke-opacity="0.62"/>' +
      '<circle cx="210" cy="210" r="166" stroke="var(--astra-ochre, #f09c46)" stroke-width="1.8" stroke-dasharray="235 38 190 36 160 44" stroke-opacity="0.58"/>' +
      '<circle cx="210" cy="210" r="134" stroke="var(--astra-chrome, #1e1c1a)" stroke-width="38" stroke-dasharray="560 46 210 26" stroke-opacity="0.46"/>' +
      '<text font-family="monospace" font-size="13" font-weight="700" letter-spacing="3.1" fill="var(--astra-chrome-ink, #f7f2e6)" fill-opacity="0.50">' +
        '<textPath href="#adastra-ring-text-arc" startOffset="12%">RHINE LAB.LCC · SPECIAL SURVEY · LONE TRAIL</textPath>' +
      '</text>' +
      '<circle cx="210" cy="210" r="102" stroke="var(--astra-ink, #1e1c1a)" stroke-width="12" stroke-opacity="0.18"/>' +
      '<circle cx="210" cy="210" r="84" fill="var(--astra-accent, #e0641e)" fill-opacity="0.34"/>' +
      '<g class="adastra-medallion-emblem" transform="translate(178 192) scale(1.78)" stroke="currentColor" stroke-opacity="0.66" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M10 18c-3.3 0-6-2.7-6-6s2.7-6 6-6c4.2 0 7.2 4.2 10 6 2.8 1.8 5.8 6 10 6 3.3 0 6-2.7 6-6s-2.7-6-6-6c-4.2 0-7.2 4.2-10 6-2.8 1.8-5.8 6-10 6z"/>' +
        '<line x1="7.5" y1="12" x2="12.5" y2="12" stroke-width="1.3"/>' +
        '<line x1="10" y1="9.5" x2="10" y2="14.5" stroke-width="1.3"/>' +
        '<line x1="27.5" y1="12" x2="32.5" y2="12" stroke-width="1.3"/>' +
      '</g>' +
      '<line x1="78" y1="126" x2="176" y2="206" stroke="currentColor" stroke-width="1.4" stroke-opacity="0.48"/>' +
      '<line x1="306" y1="118" x2="394" y2="38" stroke="var(--astra-teal, #b8421a)" stroke-width="1.3" stroke-opacity="0.54"/>' +
      '<line x1="122" y1="302" x2="88" y2="352" stroke="var(--astra-ochre, #f09c46)" stroke-width="1.2" stroke-opacity="0.52"/>' +
      '<circle cx="382" cy="26" r="2.4" fill="var(--astra-accent, #e0641e)" fill-opacity="0.68"/>' +
      '<circle cx="394" cy="26" r="2.4" fill="var(--astra-ochre, #f09c46)" fill-opacity="0.68"/>' +
      '<circle cx="382" cy="38" r="2.4" fill="var(--astra-teal, #b8421a)" fill-opacity="0.68"/>' +
      '<circle cx="394" cy="38" r="2.4" fill="var(--astra-accent, #e0641e)" fill-opacity="0.68"/>' +
    '</svg>' +
    '<svg class="adastra-stage-counter-ring" viewBox="0 0 220 220" fill="none">' +
      '<defs>' +
        '<clipPath id="adastra-hatch-circle"><circle cx="110" cy="110" r="56"/></clipPath>' +
      '</defs>' +
      '<circle cx="110" cy="110" r="98" stroke="var(--astra-ochre, #f09c46)" stroke-width="1.1" stroke-dasharray="14 8 4 8" stroke-opacity="0.52"/>' +
      '<circle cx="110" cy="110" r="78" stroke="var(--astra-accent, #e0641e)" stroke-width="1.5" stroke-dasharray="165 24 85 20" stroke-opacity="0.58"/>' +
      '<circle cx="110" cy="110" r="64" stroke="var(--astra-teal, #b8421a)" stroke-width="1" stroke-opacity="0.34"/>' +
      '<g clip-path="url(#adastra-hatch-circle)">' +
        '<path d="M58 52V168 M66 52V168 M74 52V168 M82 52V168 M90 52V168 M98 52V168 M106 52V168 M114 52V168 M122 52V168 M130 52V168 M138 52V168 M146 52V168 M154 52V168 M162 52V168" stroke="var(--astra-accent, #e0641e)" stroke-width="3" stroke-opacity="0.24"/>' +
      '</g>' +
      '<path d="M174 106 L181 110 L174 114 M181 106 L188 110 L181 114" stroke="var(--astra-accent, #e0641e)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.58"/>' +
      '<text x="110" y="198" text-anchor="middle" fill="currentColor" fill-opacity="0.48" font-family="monospace" font-size="7.5" letter-spacing="1.6">02 // SURVEY RING</text>' +
    '</svg>' +
    '<svg class="adastra-stage-survey-arc" viewBox="0 0 340 340" fill="none">' +
      '<circle cx="340" cy="0" r="290" stroke="var(--astra-ochre, #f09c46)" stroke-width="1.2" stroke-dasharray="28 12 8 12" stroke-opacity="0.46"/>' +
      '<circle cx="340" cy="0" r="236" stroke="var(--astra-accent, #e0641e)" stroke-width="1.8" stroke-dasharray="140 24 64 20" stroke-opacity="0.50"/>' +
      '<circle cx="340" cy="0" r="180" stroke="currentColor" stroke-width="10" stroke-dasharray="90 22 44 18" stroke-opacity="0.16"/>' +
      '<circle cx="340" cy="0" r="132" stroke="var(--astra-teal, #b8421a)" stroke-width="1.4" stroke-opacity="0.48"/>' +
      '<path d="M96 98 L108 110 M108 98 L96 110" stroke="var(--astra-accent, #e0641e)" stroke-width="1.1" stroke-opacity="0.54"/>' +
      '<text x="134" y="142" fill="currentColor" fill-opacity="0.48" font-family="monospace" font-size="7.5" letter-spacing="1.6">PIONEER // SURVEY RING</text>' +
    '</svg>'
  );
}

function buildVintageTvStageMarkup(isDark: boolean): string {
  const osd = isDark ? 'CH 06 · FRISTON · 60Hz' : 'CH 05 · PRESERVER · 60Hz';
  const tag = isDark ? 'CH-06 // FRISTON · 525i' : 'CH-05 // PRESERVER · 525i';
  const bars = isDark
    ? ['#242424', '#4d4d4d', '#828282', '#b5b5b5', '#e6e6e6']
    : ['#d4d4d4', '#a0a0a0', '#6b6b6b', '#3a3a3a', '#181818'];
  return (
    '<div class="adastra-tv-scanlines"></div>' +
    '<div class="adastra-tv-vignette"></div>' +
    '<div class="adastra-tv-rollbar"></div>' +
    `<div class="adastra-tv-osd">${osd}</div>` +
    '<svg class="adastra-tv-testcard" viewBox="0 0 280 280" fill="none">' +
      '<circle cx="140" cy="140" r="122" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.42"/>' +
      '<circle cx="140" cy="140" r="96" stroke="currentColor" stroke-width="1.4" stroke-dasharray="10 6" stroke-opacity="0.48"/>' +
      '<circle cx="140" cy="140" r="66" stroke="currentColor" stroke-width="1" stroke-opacity="0.38"/>' +
      '<circle cx="140" cy="140" r="32" stroke="currentColor" stroke-width="1" stroke-opacity="0.42"/>' +
      '<line x1="10" y1="140" x2="270" y2="140" stroke="currentColor" stroke-width="0.9" stroke-opacity="0.36"/>' +
      '<line x1="140" y1="10" x2="140" y2="270" stroke="currentColor" stroke-width="0.9" stroke-opacity="0.36"/>' +
      `<rect x="65" y="196" width="30" height="10" fill="${bars[0]}" fill-opacity="0.65"/>` +
      `<rect x="95" y="196" width="30" height="10" fill="${bars[1]}" fill-opacity="0.65"/>` +
      `<rect x="125" y="196" width="30" height="10" fill="${bars[2]}" fill-opacity="0.65"/>` +
      `<rect x="155" y="196" width="30" height="10" fill="${bars[3]}" fill-opacity="0.65"/>` +
      `<rect x="185" y="196" width="30" height="10" fill="${bars[4]}" fill-opacity="0.65"/>` +
      '<path d="M52 140H62 M218 140H228 M140 52V62 M140 218V228" stroke="currentColor" stroke-width="1.6" stroke-opacity="0.56"/>' +
      `<text x="140" y="256" text-anchor="middle" fill="currentColor" fill-opacity="0.54" font-family="monospace" font-size="8" letter-spacing="1.6">${tag}</text>` +
    '</svg>'
  );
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

export function syncStageLayer(enabled: boolean, preset: PhasePreset): void {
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
    document.body.appendChild(stage);
  }
  stage.style.pointerEvents = 'none';
  stage.style.zIndex = '0';

  const stageKind =
    preset.id === 'rhine' || preset.id === 'stasis'
      ? 'survey'
      : preset.id === 'monochrome' || preset.id === 'cathode'
        ? 'tv'
        : 'orbital';

  let orbitalStage = document.getElementById('adastra-orbital-stage');
  if (stageKind === 'orbital') {
    if (!orbitalStage) {
      orbitalStage = document.createElement('div');
      orbitalStage.id = 'adastra-orbital-stage';
      orbitalStage.setAttribute('aria-hidden', 'true');
      orbitalStage.innerHTML = buildOrbitalStageMarkup();
      stage.appendChild(orbitalStage);
    }
  } else {
    orbitalStage?.remove();
  }

  let surveyRings = document.getElementById('adastra-survey-rings');
  if (stageKind === 'survey') {
    if (!surveyRings) {
      surveyRings = document.createElement('div');
      surveyRings.id = 'adastra-survey-rings';
      surveyRings.setAttribute('aria-hidden', 'true');
      surveyRings.innerHTML = buildSurveyRingsMarkup();
      stage.appendChild(surveyRings);
    }
  } else {
    surveyRings?.remove();
  }

  let tvStage = document.getElementById('adastra-crt-tv-stage');
  const tvMode = preset.id === 'cathode' ? 'dark' : 'light';
  if (stageKind === 'tv') {
    if (!tvStage) {
      tvStage = document.createElement('div');
      tvStage.id = 'adastra-crt-tv-stage';
      tvStage.setAttribute('aria-hidden', 'true');
      tvStage.setAttribute('data-tv-mode', tvMode);
      tvStage.innerHTML = buildVintageTvStageMarkup(tvMode === 'dark');
      stage.appendChild(tvStage);
    } else if (tvStage.getAttribute('data-tv-mode') !== tvMode) {
      tvStage.setAttribute('data-tv-mode', tvMode);
      tvStage.innerHTML = buildVintageTvStageMarkup(tvMode === 'dark');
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
        '<span>RHINE LAB PIONEER PROJECT // <span class="adastra-rib-phase" id="adastra-rib-phase">TRIMOUNT DOME</span></span>' +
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
  if (shouldHide) {
    lastHeroGeomKey = '';
    return;
  }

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
