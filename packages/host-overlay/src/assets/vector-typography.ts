/**
 * Bespoke Rhine Lab / Ad Astra inline vector typography & telemetry emblems.
 * Uses pure geometric SVG paths, currentColor, and Rhine CSS custom properties
 * (--rh-ink, --rh-muted, --rh-wire, --rh-inv-bg, --rh-inv-ink, --rh-accent, --rh-ochre, --rh-teal)
 * with zero external URLs or runtime file paths so everything bundles cleanly into overlay.js.
 */

export const RHINE_CORNER_WORDMARK_SVG =
  '<svg class="rh-corner-svg" viewBox="0 0 336 74" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  '<path d="M2 14 V2 H16 M334 14 V2 H320 M2 60 V72 H16" stroke="var(--rh-wire)" stroke-width="1.2"/>' +
  '<line x1="8" y1="7" x2="8" y2="67" stroke="var(--rh-accent)" stroke-width="1.5" stroke-opacity="0.72"/>' +
  '<text x="16" y="25" fill="currentColor" font-family="var(--astra-font-display)" font-size="17" font-weight="700" letter-spacing="1.8">ANTIGRAVITY</text>' +
  '<text x="164" y="25" fill="var(--rh-accent)" font-family="var(--astra-font-mono)" font-size="13" font-weight="700">//</text>' +
  '<text x="184" y="25" fill="currentColor" font-family="var(--astra-font-display)" font-size="15" font-weight="700" letter-spacing="1.8">RHINE OS</text>' +
  '<text x="16" y="43" fill="var(--rh-muted)" font-family="var(--astra-font-mono)" font-size="9" font-weight="500" letter-spacing="1.7">SYNTHESIZE INTELLIGENCE · AD ASTRA</text>' +
  '<rect x="16" y="53" width="20" height="2.4" fill="var(--rh-accent)"/>' +
  '<rect x="40" y="53" width="20" height="2.4" fill="var(--rh-ochre)"/>' +
  '<rect x="64" y="53" width="20" height="2.4" fill="var(--rh-teal)"/>' +
  '<line x1="92" y1="54.2" x2="264" y2="54.2" stroke="var(--rh-wire)" stroke-width="1"/>' +
  '<line x1="120" y1="51" x2="120" y2="57" stroke="var(--rh-wire)" stroke-width="1"/>' +
  '<line x1="180" y1="51" x2="180" y2="57" stroke="var(--rh-wire)" stroke-width="1"/>' +
  '<line x1="240" y1="51" x2="240" y2="57" stroke="var(--rh-wire)" stroke-width="1"/>' +
  '<text x="272" y="57" fill="var(--rh-muted)" font-family="var(--astra-font-mono)" font-size="8" letter-spacing="1.4">OS.3.6</text>' +
  '</svg>';

export const IDENTITY_HEADER_SVG =
  '<svg class="rh-identity-svg" viewBox="0 0 560 132" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  '<path class="id-corner id-corner-tl" d="M18 28 V10 H44" stroke="var(--rh-wire)" stroke-width="1.4"/>' +
  '<path class="id-corner id-corner-tr" d="M542 28 V10 H516" stroke="var(--rh-wire)" stroke-width="1.4"/>' +
  '<path class="id-corner id-corner-bl" d="M18 104 V122 H44" stroke="var(--rh-wire)" stroke-width="1.4"/>' +
  '<path class="id-corner id-corner-br" d="M542 104 V122 H516" stroke="var(--rh-wire)" stroke-width="1.4"/>' +
  '<g class="id-cross-l" stroke="var(--rh-muted)" stroke-width="1" stroke-opacity="0.62">' +
    '<path d="M28 54 V78 M22 66 H34"/>' +
    '<circle cx="28" cy="66" r="8.5" stroke="var(--rh-wire)" stroke-dasharray="3 3"/>' +
  '</g>' +
  '<g class="id-cross-r" stroke="var(--rh-muted)" stroke-width="1" stroke-opacity="0.62">' +
    '<path d="M532 54 V78 M526 66 H538"/>' +
    '<circle cx="532" cy="66" r="8.5" stroke="var(--rh-wire)" stroke-dasharray="3 3"/>' +
  '</g>' +
  '<rect class="id-tri id-tri-1" x="52" y="12" width="6" height="6" fill="var(--rh-accent)"/>' +
  '<rect class="id-tri id-tri-2" x="62" y="12" width="6" height="6" fill="var(--rh-ochre)"/>' +
  '<rect class="id-tri id-tri-3" x="72" y="12" width="6" height="6" fill="var(--rh-teal)"/>' +
  '<text class="id-kicker" x="280" y="18" text-anchor="middle" fill="var(--rh-muted)" font-family="var(--astra-font-mono)" font-size="8.5" letter-spacing="2.4">SYS.01 // BIOMETRIC &amp; TERMINAL HANDSHAKE</text>' +
  '<text class="id-title-cn" x="280" y="63" text-anchor="middle" fill="currentColor" font-family="var(--astra-font-display)" font-size="30" font-weight="700" letter-spacing="10">身份资料确认</text>' +
  '<line class="id-rule id-rule-l" pathLength="100" x1="262" y1="84" x2="74" y2="84" stroke="var(--rh-wire)" stroke-width="1.2"/>' +
  '<line class="id-rule id-rule-r" pathLength="100" x1="298" y1="84" x2="486" y2="84" stroke="var(--rh-wire)" stroke-width="1.2"/>' +
  '<g class="id-ticks">' +
    '<line x1="120" y1="80" x2="120" y2="88" stroke="var(--rh-wire)" stroke-width="1"/>' +
    '<line x1="180" y1="81" x2="180" y2="87" stroke="var(--rh-wire)" stroke-width="0.9"/>' +
    '<line x1="380" y1="81" x2="380" y2="87" stroke="var(--rh-wire)" stroke-width="0.9"/>' +
    '<line x1="440" y1="80" x2="440" y2="88" stroke="var(--rh-wire)" stroke-width="1"/>' +
  '</g>' +
  '<g class="id-diamond-wrap">' +
    '<path class="id-diamond" d="M280 77 L287 84 L280 91 L273 84 Z" stroke="var(--rh-ochre)" stroke-width="1.3"/>' +
    '<circle class="id-core-dot" cx="280" cy="84" r="2.2" fill="var(--rh-accent)"/>' +
  '</g>' +
  '<text class="id-sub-en" x="280" y="110" text-anchor="middle" fill="var(--rh-muted)" font-family="var(--astra-font-mono)" font-size="10.5" font-weight="600" letter-spacing="5.2">IDENTITY VERIFICATION</text>' +
  '</svg>';

export const SYSTEM_READ_RETICLE_SVG =
  '<svg class="rh-reticle-svg" viewBox="0 0 280 288" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  /* Static registration crosshairs and inner target circle */
  '<line x1="14" y1="126" x2="76" y2="126" stroke="var(--rh-wire)" stroke-width="1"/>' +
  '<line x1="204" y1="126" x2="266" y2="126" stroke="var(--rh-wire)" stroke-width="1"/>' +
  '<line x1="140" y1="4" x2="140" y2="62" stroke="var(--rh-wire)" stroke-width="1"/>' +
  '<line x1="140" y1="190" x2="140" y2="238" stroke="var(--rh-wire)" stroke-width="1"/>' +
  '<circle cx="140" cy="126" r="32" stroke="var(--rh-wire)" stroke-width="0.9"/>' +
  /* Outer rotating ring with degree ticks & orbital nodes */
  '<g class="ret-ring-outer">' +
    '<circle cx="140" cy="126" r="106" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.8" stroke-dasharray="152 28 42 22 96 28"/>' +
    '<g stroke="currentColor" stroke-opacity="0.45" stroke-width="1.2">' +
      '<line x1="140" y1="12" x2="140" y2="20" stroke="var(--rh-accent)" stroke-opacity="0.9"/>' +
      '<line x1="197" y1="27.3" x2="194" y2="32.5"/>' +
      '<line x1="238.7" y1="69" x2="233.5" y2="72"/>' +
      '<line x1="254" y1="126" x2="246" y2="126" stroke="var(--rh-teal)" stroke-opacity="0.9"/>' +
      '<line x1="238.7" y1="183" x2="233.5" y2="180"/>' +
      '<line x1="197" y1="224.7" x2="194" y2="219.5"/>' +
      '<line x1="140" y1="240" x2="140" y2="232" stroke="var(--rh-ochre)" stroke-opacity="0.9"/>' +
      '<line x1="83" y1="224.7" x2="86" y2="219.5"/>' +
      '<line x1="41.3" y1="183" x2="46.5" y2="180"/>' +
      '<line x1="26" y1="126" x2="34" y2="126" stroke="var(--rh-teal)" stroke-opacity="0.9"/>' +
      '<line x1="41.3" y1="69" x2="46.5" y2="72"/>' +
      '<line x1="83" y1="27.3" x2="86" y2="32.5"/>' +
    '</g>' +
    '<circle cx="231.8" cy="73" r="4" fill="var(--rh-ochre)"/>' +
    '<circle cx="231.8" cy="73" r="7.5" stroke="var(--rh-ochre)" stroke-opacity="0.45" stroke-width="1"/>' +
    '<circle cx="48.2" cy="179" r="3.5" fill="var(--rh-teal)"/>' +
    '<circle cx="48.2" cy="179" r="7" stroke="var(--rh-teal)" stroke-opacity="0.45" stroke-width="1"/>' +
  '</g>' +
  /* Middle counter-rotating ring & caliper brackets */
  '<g class="ret-ring-mid">' +
    '<circle cx="140" cy="126" r="80" stroke="currentColor" stroke-opacity="0.54" stroke-width="1.25" stroke-dasharray="86 30"/>' +
    '<path d="M84 62 L76 54 M196 62 L204 54 M84 190 L76 198 M196 190 L204 198" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.2"/>' +
    '<circle cx="140" cy="46" r="2.6" fill="var(--rh-accent)"/>' +
  '</g>' +
  /* Inner dashed telemetry ring */
  '<circle class="ret-ring-inner" cx="140" cy="126" r="54" stroke="currentColor" stroke-opacity="0.28" stroke-width="1" stroke-dasharray="5 7"/>' +
  /* Center Rhine Lab infinity (+/-) emblem */
  '<g transform="translate(114, 110.4) scale(1.3)" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M10 18c-3.3 0-6-2.7-6-6s2.7-6 6-6c4.2 0 7.2 4.2 10 6 2.8 1.8 5.8 6 10 6 3.3 0 6-2.7 6-6s-2.7-6-6-6c-4.2 0-7.2 4.2-10 6-2.8 1.8-5.8 6-10 6z"/>' +
    '<line x1="7.5" y1="12" x2="12.5" y2="12" stroke-width="1.5"/>' +
    '<line x1="10" y1="9.5" x2="10" y2="14.5" stroke-width="1.5"/>' +
    '<line x1="27.5" y1="12" x2="32.5" y2="12" stroke-width="1.5"/>' +
  '</g>' +
  /* Integrated 读取 // SYSTEM READ vector badge */
  '<path d="M44 246 H236 L242 252 V272 L236 278 H44 L38 272 V252 Z" fill="var(--rh-bg)" fill-opacity="0.92" stroke="var(--rh-wire)" stroke-width="1.2"/>' +
  '<rect x="48" y="255" width="3" height="14" fill="var(--rh-accent)"/>' +
  '<rect x="53" y="255" width="3" height="14" fill="var(--rh-ochre)"/>' +
  '<rect x="58" y="255" width="3" height="14" fill="var(--rh-teal)"/>' +
  '<text x="72" y="266.5" fill="currentColor" font-family="var(--astra-font-display)" font-size="13" font-weight="700" letter-spacing="2.2">读取</text>' +
  '<text x="112" y="266" fill="var(--rh-muted)" font-family="var(--astra-font-mono)" font-size="10.5" font-weight="600" letter-spacing="2.2">// SYSTEM READ</text>' +
  '</svg>';

export const WELCOME_LOCKUP_SVG =
  '<svg class="rh-welcome-svg" viewBox="0 0 560 218" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  '<path d="M18 28 V12 H40 M542 28 V12 H520 M18 190 V206 H40 M542 190 V206 H520" stroke="var(--rh-wire)" stroke-width="1.2"/>' +
  '<text x="280" y="38" text-anchor="middle" fill="currentColor" font-family="var(--astra-font-display)" font-size="19" font-weight="700" letter-spacing="7.5">WELCOME TO</text>' +
  /* Tri-color precision ticks flanking the inverted plate */
  '<rect x="86" y="74" width="10" height="3" fill="var(--rh-accent)"/>' +
  '<rect x="100" y="74" width="10" height="3" fill="var(--rh-ochre)"/>' +
  '<rect x="450" y="74" width="10" height="3" fill="var(--rh-ochre)"/>' +
  '<rect x="464" y="74" width="10" height="3" fill="var(--rh-teal)"/>' +
  /* Inverted ANTIGRAVITY chamfered geometric plate */
  '<path d="M132 54 H428 L436 62 V90 L428 98 H132 L124 90 V62 Z" fill="var(--rh-inv-bg)"/>' +
  '<path d="M136 58 H424" stroke="var(--rh-inv-ink)" stroke-opacity="0.22" stroke-width="1"/>' +
  '<text x="280" y="84" text-anchor="middle" fill="var(--rh-inv-ink)" font-family="var(--astra-font-display)" font-size="23" font-weight="700" letter-spacing="6.5">ANTIGRAVITY</text>' +
  /* Rhine Lab infinity (+/-) center emblem with datum rails */
  '<line x1="92" y1="139" x2="226" y2="139" stroke="var(--rh-wire)" stroke-width="1"/>' +
  '<circle cx="92" cy="139" r="2.2" fill="var(--rh-accent)"/>' +
  '<line x1="334" y1="139" x2="468" y2="139" stroke="var(--rh-wire)" stroke-width="1"/>' +
  '<circle cx="468" cy="139" r="2.2" fill="var(--rh-teal)"/>' +
  '<g transform="translate(248, 119.8) scale(1.6)" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M10 18c-3.3 0-6-2.7-6-6s2.7-6 6-6c4.2 0 7.2 4.2 10 6 2.8 1.8 5.8 6 10 6 3.3 0 6-2.7 6-6s-2.7-6-6-6c-4.2 0-7.2 4.2-10 6-2.8 1.8-5.8 6-10 6z"/>' +
    '<line x1="7.5" y1="12" x2="12.5" y2="12" stroke-width="1.5"/>' +
    '<line x1="10" y1="9.5" x2="10" y2="14.5" stroke-width="1.5"/>' +
    '<line x1="27.5" y1="12" x2="32.5" y2="12" stroke-width="1.5"/>' +
  '</g>' +
  /* Bottom Rhine Lab edition vector lockup */
  '<line x1="132" y1="168" x2="428" y2="168" stroke="var(--rh-wire)" stroke-width="0.9"/>' +
  '<text x="280" y="190" text-anchor="middle" fill="var(--rh-muted)" font-family="var(--astra-font-mono)" font-size="11" font-weight="600" letter-spacing="2.8">反重力终端 // AD ASTRA · RHINE LAB EDITION</text>' +
  '</svg>';
