import { buildTriStripe, PRESETS } from './palettes.js';
import {
  DARK_SHADOW_TOKENS,
  DENSITY_TOKENS,
  MOTION_TOKENS,
  RADIUS_TOKENS,
  SHADOW_TOKENS,
  TYPOGRAPHY_TOKENS,
} from './tokens.js';
import type { DensityId, PhasePreset } from './types.js';

function renderPresetVars(preset: PhasePreset): string {
  const p = preset.palette;
  const triH = buildTriStripe(p.accent, p.ochre, p.teal, '90deg');
  const triV = buildTriStripe(p.accent, p.ochre, p.teal, '180deg');
  const accentInk =
    preset.id === 'stasis' || preset.id === 'cathode'
      ? '#0e1217'
      : preset.id === 'monochrome'
        ? '#ffffff'
        : '#f4f2ea';

  const lines = [
    `  color-scheme: ${preset.polarity} !important;`,
    `  --astra-bg: ${p.bg};`,
    `  --astra-bg-2: ${p.bg2};`,
    `  --astra-side: ${p.side};`,
    `  --astra-side-elev: ${p.elev};`,
    `  --astra-pop-bg: ${p.pop};`,
    `  --astra-chrome: ${p.chrome};`,
    `  --astra-chrome-ink: ${p.chromeInk};`,
    `  --astra-ink: ${p.ink};`,
    `  --astra-ink-2: ${p.ink2};`,
    `  --astra-ink-3: ${p.ink3};`,
    `  --astra-line: ${p.line};`,
    `  --astra-line-soft: ${p.lineSoft};`,
    `  --astra-side-border: ${p.sideBorder};`,
    `  --astra-side-sep: ${p.sideSep};`,
    `  --astra-side-hover: ${p.sideHover};`,
    `  --astra-accent: ${p.accent};`,
    `  --astra-accent-hover: ${p.accentHover};`,
    `  --astra-accent-strong: ${p.accentStrong};`,
    `  --astra-accent-soft: ${p.accentSoft};`,
    `  --astra-accent-ring: ${p.accentRing};`,
    `  --astra-accent-ink: ${accentInk};`,
    `  --astra-ochre: ${p.ochre};`,
    `  --astra-teal: ${p.teal};`,
    `  --astra-code-bg: ${p.codeBg};`,
    `  --astra-terminal-bg: ${p.terminalBg};`,
    `  --astra-terminal-head: ${p.terminalHead};`,
    `  --astra-terminal-ink: ${p.terminalInk};`,
    `  --astra-row-active-bg: ${p.rowActiveBg};`,
    `  --astra-row-active-ink: ${p.rowActiveInk};`,
    `  --astra-row-active-sub: ${p.rowActiveSub};`,
    `  --astra-grid-minor: ${p.gridMinor};`,
    `  --astra-grid-major: ${p.gridMajor};`,
    `  --astra-horizon: ${p.horizon};`,
    `  --astra-glow-secondary: ${p.glowSecondary};`,
    `  --astra-ripple-ink: ${p.rippleInk};`,
    `  --astra-ripple-accent: ${p.rippleAccent};`,
    `  --astra-tri-stripe: ${triH};`,
    `  --astra-tri-vert: ${triV};`,
  ];

  if (preset.polarity === 'dark') {
    lines.push(
      `  --astra-shadow-card: ${DARK_SHADOW_TOKENS.card};`,
      `  --astra-shadow-composer: ${DARK_SHADOW_TOKENS.composer};`,
      `  --astra-shadow-popover: ${DARK_SHADOW_TOKENS.popover};`,
      `  --astra-bevel-raised: ${DARK_SHADOW_TOKENS.bevelRaised};`,
      `  --astra-bevel-inset: ${DARK_SHADOW_TOKENS.bevelInset};`,
      `  --astra-chassis-shadow: ${DARK_SHADOW_TOKENS.chassisShadow};`
    );
  }

  if (preset.id === 'rhine') {
    lines.push(
      `  --astra-radius-xs: 2px;`,
      `  --astra-radius-sm: 4px;`,
      `  --astra-radius-md: 6px;`,
      `  --astra-radius-lg: 6px;`,
      `  --astra-quad-stripe-cols: linear-gradient(90deg, #f5b971 0 25%, #eb8a34 25% 50%, #e0641e 50% 75%, #b53f18 75% 100%);`,
      `  --astra-shadow-card: 4px 4px 0 rgba(30, 28, 26, 0.12), 0 2px 10px rgba(30, 28, 26, 0.06);`,
      `  --astra-shadow-composer: 4px 4px 0 rgba(30, 28, 26, 0.14), 0 8px 22px rgba(30, 28, 26, 0.08);`,
      `  --astra-shadow-popover: 6px 6px 0 rgba(30, 28, 26, 0.16), 0 10px 26px rgba(30, 28, 26, 0.10);`,
      `  --astra-chassis-shadow: 4px 4px 0 rgba(30, 28, 26, 0.14);`,
      `  --astra-ambient: radial-gradient(ellipse 88% 52% at 78% 10%, rgba(224, 100, 30, 0.09) 0%, transparent 66%), radial-gradient(circle at 12% 88%, rgba(240, 156, 70, 0.07) 0%, transparent 52%), radial-gradient(circle at 86% 84%, rgba(30, 28, 26, 0.04) 0%, transparent 48%), linear-gradient(to right, var(--astra-grid-major) 1px, transparent 1px), linear-gradient(to bottom, var(--astra-grid-major) 1px, transparent 1px), repeating-linear-gradient(-45deg, rgba(224, 100, 30, 0.025) 0 1px, transparent 1px 16px), linear-gradient(to bottom, var(--astra-grid-minor) 1px, transparent 1px);`
    );
  } else if (preset.id === 'stasis') {
    lines.push(
      `  --astra-radius-xs: 2px;`,
      `  --astra-radius-sm: 3px;`,
      `  --astra-radius-md: 4px;`,
      `  --astra-radius-lg: 4px;`,
      `  --astra-quad-stripe-cols: linear-gradient(90deg, #f7bf78 0 25%, #f0953c 25% 50%, #eb7626 50% 75%, #b8421a 75% 100%);`,
      `  --astra-shadow-card: 0 0 0 1px rgba(235, 118, 38, 0.22), 0 10px 26px rgba(0, 0, 0, 0.52);`,
      `  --astra-shadow-composer: 0 0 0 1px rgba(235, 118, 38, 0.30), 0 16px 38px rgba(0, 0, 0, 0.60);`,
      `  --astra-shadow-popover: 0 0 0 1px rgba(235, 118, 38, 0.30), 0 16px 38px rgba(0, 0, 0, 0.64);`,
      `  --astra-chassis-shadow: 0 0 0 1px rgba(235, 118, 38, 0.24), 0 12px 32px rgba(0, 0, 0, 0.56);`,
      `  --astra-ambient: radial-gradient(ellipse 92% 46% at 68% 12%, rgba(235, 118, 38, 0.09) 0%, transparent 66%), radial-gradient(circle at 18% 82%, rgba(244, 168, 83, 0.06) 0%, transparent 52%), radial-gradient(circle at 86% 86%, rgba(14, 14, 13, 0.50) 0%, transparent 60%), linear-gradient(to right, var(--astra-grid-major) 1px, transparent 1px), linear-gradient(to bottom, var(--astra-grid-major) 1px, transparent 1px), repeating-linear-gradient(0deg, rgba(235, 118, 38, 0.020) 0 1px, transparent 1px 6px), linear-gradient(to right, var(--astra-grid-minor) 1px, transparent 1px);`
    );
  } else if (preset.id === 'monochrome') {
    lines.push(
      `  --astra-quad-stripe-cols: linear-gradient(90deg, #c2c2c2 0 25%, #8a8a8a 25% 50%, #4d4d4d 50% 75%, #161616 75% 100%);`,
      `  --astra-ambient: radial-gradient(ellipse 96% 64% at 50% 48%, transparent 54%, rgba(20, 20, 20, 0.065) 100%), repeating-linear-gradient(0deg, rgba(20, 20, 20, 0.032) 0 1px, transparent 1px 3px), linear-gradient(to right, var(--astra-grid-major) 1px, transparent 1px), linear-gradient(to bottom, var(--astra-grid-major) 1px, transparent 1px), linear-gradient(to right, var(--astra-grid-minor) 1px, transparent 1px), linear-gradient(to bottom, var(--astra-grid-minor) 1px, transparent 1px);`
    );
  } else if (preset.id === 'cathode') {
    lines.push(
      `  --astra-quad-stripe-cols: linear-gradient(90deg, #474747 0 25%, #787878 25% 50%, #b5b5b5 50% 75%, #ededed 75% 100%);`,
      `  --astra-shadow-card: 0 0 0 1px rgba(240, 240, 240, 0.14), 0 10px 26px rgba(0, 0, 0, 0.56);`,
      `  --astra-shadow-composer: 0 0 0 1px rgba(240, 240, 240, 0.20), 0 16px 38px rgba(0, 0, 0, 0.64);`,
      `  --astra-chassis-shadow: 0 0 0 1px rgba(240, 240, 240, 0.16), 0 12px 32px rgba(0, 0, 0, 0.60);`,
      `  --astra-ambient: radial-gradient(ellipse 92% 62% at 50% 48%, rgba(240, 240, 240, 0.04) 0%, transparent 56%, rgba(0, 0, 0, 0.42) 100%), repeating-linear-gradient(0deg, rgba(240, 240, 240, 0.028) 0 1px, transparent 1px 3px), linear-gradient(to right, var(--astra-grid-major) 1px, transparent 1px), linear-gradient(to bottom, var(--astra-grid-major) 1px, transparent 1px), linear-gradient(to right, var(--astra-grid-minor) 1px, transparent 1px), linear-gradient(to bottom, var(--astra-grid-minor) 1px, transparent 1px);`
    );
  }

  return lines.join('\n');
}

function renderSharedFoundationVars(): string {
  const d = DENSITY_TOKENS.standard;
  return [
    `  --astra-font-logo: ${TYPOGRAPHY_TOKENS.logo};`,
    `  --astra-font-display: ${TYPOGRAPHY_TOKENS.display};`,
    `  --astra-font-ui: ${TYPOGRAPHY_TOKENS.ui};`,
    `  --astra-font-mono: ${TYPOGRAPHY_TOKENS.mono};`,
    `  --astra-font-stamp: ${TYPOGRAPHY_TOKENS.stamp};`,
    `  --astra-font-serif: ${TYPOGRAPHY_TOKENS.serif};`,
    `  --astra-font-latin: ${TYPOGRAPHY_TOKENS.latin};`,
    `  --astra-font-cjk: ${TYPOGRAPHY_TOKENS.cjk};`,
    `  --astra-radius-xs: ${RADIUS_TOKENS.xs};`,
    `  --astra-radius-sm: ${RADIUS_TOKENS.sm};`,
    `  --astra-radius-md: ${RADIUS_TOKENS.md};`,
    `  --astra-radius-lg: ${RADIUS_TOKENS.lg};`,
    `  --astra-radius-pill: ${RADIUS_TOKENS.pill};`,
    `  --astra-shadow-card: ${SHADOW_TOKENS.card};`,
    `  --astra-shadow-composer: ${SHADOW_TOKENS.composer};`,
    `  --astra-shadow-popover: ${SHADOW_TOKENS.popover};`,
    `  --astra-bevel-raised: ${SHADOW_TOKENS.bevelRaised};`,
    `  --astra-bevel-inset: ${SHADOW_TOKENS.bevelInset};`,
    `  --astra-chassis-shadow: ${SHADOW_TOKENS.chassisShadow};`,
    `  --astra-ease-out: ${MOTION_TOKENS.easeOut};`,
    `  --astra-ease-cinema: ${MOTION_TOKENS.easeCinema};`,
    `  --astra-ease-spring: ${MOTION_TOKENS.easeSpring};`,
    `  --astra-ease-exit: ${MOTION_TOKENS.easeExit};`,
    `  --astra-ease-snap: ${MOTION_TOKENS.easeSnap};`,
    `  --astra-dur-instant: ${MOTION_TOKENS.durInstant};`,
    `  --astra-dur-fast: ${MOTION_TOKENS.durFast};`,
    `  --astra-dur-base: ${MOTION_TOKENS.durBase};`,
    `  --astra-dur-slow: ${MOTION_TOKENS.durSlow};`,
    `  --astra-dur-exit: ${MOTION_TOKENS.durExit};`,
    `  --astra-stagger-step: ${MOTION_TOKENS.staggerStep};`,
    `  --astra-space-scale: ${d.scale};`,
    `  --astra-chat-gap: ${d.chatGap};`,
    `  --astra-msg-pad-y: ${d.msgPadY};`,
    `  --astra-msg-pad-x: ${d.msgPadX};`,
    `  --astra-row-pad-y: ${d.rowPadY};`,
    `  --astra-composer-pad: ${d.composerPad};`,
    `  --astra-quad-stripe-cols: linear-gradient(90deg, #82b5a8 0 25%, #e5b24d 25% 50%, #e6782e 50% 75%, #c6412d 75% 100%);`,
    `  --astra-ambient:`,
    `    radial-gradient(ellipse 90% 48% at 74% 8%, var(--astra-horizon) 0%, transparent 66%),`,
    `    radial-gradient(circle at 14% 88%, var(--astra-glow-secondary) 0%, transparent 50%),`,
    `    linear-gradient(to right, var(--astra-grid-major) 1px, transparent 1px),`,
    `    linear-gradient(to bottom, var(--astra-grid-major) 1px, transparent 1px),`,
    `    linear-gradient(to right, var(--astra-grid-minor) 1px, transparent 1px),`,
    `    linear-gradient(to bottom, var(--astra-grid-minor) 1px, transparent 1px);`,
  ].join('\n');
}

function renderDensityVars(density: DensityId): string {
  const d = DENSITY_TOKENS[density];
  return [
    `  --astra-space-scale: ${d.scale};`,
    `  --astra-chat-gap: ${d.chatGap};`,
    `  --astra-msg-pad-y: ${d.msgPadY};`,
    `  --astra-msg-pad-x: ${d.msgPadX};`,
    `  --astra-row-pad-y: ${d.rowPadY};`,
    `  --astra-composer-pad: ${d.composerPad};`,
  ].join('\n');
}

export function generateTokensCss(): string {
  const lunar = PRESETS[0];
  const lines: string[] = [
    '/* Auto-generated by @ad-astra/design-tokens. Do not edit manually. */',
    '',
    'html[data-astra-engine="on"] {',
    renderSharedFoundationVars(),
    '}',
    '',
    'html[data-astra-engine="on"],',
    `html[data-astra-engine="on"][data-astra-preset="${lunar.id}"] {`,
    renderPresetVars(lunar),
    '}',
  ];

  for (const preset of PRESETS.slice(1)) {
    lines.push('');
    lines.push(`html[data-astra-engine="on"][data-astra-preset="${preset.id}"] {`);
    lines.push(renderPresetVars(preset));
    lines.push('}');
  }

  for (const density of ['compact', 'standard', 'spacious'] as const) {
    lines.push('');
    lines.push(`html[data-astra-engine="on"][data-astra-density="${density}"] {`);
    lines.push(renderDensityVars(density));
    lines.push('}');
  }

  const reducedMotionVars = [
    '  --astra-dur-instant: 0.01ms;',
    '  --astra-dur-fast: 0.01ms;',
    '  --astra-dur-base: 0.01ms;',
    '  --astra-dur-slow: 0.01ms;',
    '  --astra-dur-exit: 0.01ms;',
    '  --astra-stagger-step: 0ms;',
  ].join('\n');

  lines.push('');
  lines.push('html[data-astra-engine="on"][data-astra-motion="off"] {');
  lines.push(reducedMotionVars);
  lines.push('}');
  lines.push('');
  lines.push('@media (prefers-reduced-motion: reduce) {');
  lines.push('  html[data-astra-engine="on"] {');
  lines.push(reducedMotionVars);
  lines.push('  }');
  lines.push('}');

  lines.push('');
  return lines.join('\n');
}

export function generateStudioTokensCss(): string {
  const lunar = PRESETS[0];
  const lines: string[] = [
    '/* Auto-generated studio tokens for Track B (@ad-astra/mcp-studio). */',
    '',
    ':root {',
    renderSharedFoundationVars(),
    renderPresetVars(lunar),
    '}',
  ];

  for (const preset of PRESETS) {
    lines.push('');
    lines.push(`:root[data-astra-preset="${preset.id}"] {`);
    lines.push(renderPresetVars(preset));
    lines.push('}');
  }

  const studioReducedVars = [
    '  --astra-dur-instant: 0.01ms;',
    '  --astra-dur-fast: 0.01ms;',
    '  --astra-dur-base: 0.01ms;',
    '  --astra-dur-slow: 0.01ms;',
    '  --astra-dur-exit: 0.01ms;',
    '  --astra-stagger-step: 0ms;',
  ].join('\n');

  lines.push('');
  lines.push(':root[data-astra-motion="off"] {');
  lines.push(studioReducedVars);
  lines.push('}');
  lines.push('');
  lines.push('@media (prefers-reduced-motion: reduce) {');
  lines.push('  :root {');
  lines.push(studioReducedVars);
  lines.push('  }');
  lines.push('}');

  lines.push('');
  return lines.join('\n');
}
