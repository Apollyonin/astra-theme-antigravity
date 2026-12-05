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
  const accentInk = preset.id === 'stasis' ? '#0e1217' : '#f4f2ea';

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
      `  --astra-shadow-card: 3px 3px 0 rgba(18, 39, 44, 0.12);`,
      `  --astra-shadow-composer: 4px 4px 0 rgba(18, 39, 44, 0.14);`,
      `  --astra-chassis-shadow: 4px 4px 0 rgba(18, 39, 44, 0.14);`,
      `  --astra-ambient: radial-gradient(ellipse 88% 52% at 78% 10%, var(--astra-horizon) 0%, transparent 66%), radial-gradient(circle at 12% 88%, var(--astra-glow-secondary) 0%, transparent 52%), linear-gradient(to right, var(--astra-grid-major) 1px, transparent 1px), linear-gradient(to bottom, var(--astra-grid-major) 1px, transparent 1px), repeating-linear-gradient(-45deg, rgba(15, 110, 107, 0.025) 0 1px, transparent 1px 16px), linear-gradient(to bottom, var(--astra-grid-minor) 1px, transparent 1px);`
    );
  } else if (preset.id === 'stasis') {
    lines.push(
      `  --astra-radius-xs: 2px;`,
      `  --astra-radius-sm: 3px;`,
      `  --astra-radius-md: 4px;`,
      `  --astra-radius-lg: 4px;`,
      `  --astra-shadow-card: 0 0 0 1px rgba(62, 230, 216, 0.20), 0 8px 22px rgba(0, 0, 0, 0.50);`,
      `  --astra-shadow-composer: 0 0 0 1px rgba(62, 230, 216, 0.28), 0 0 24px rgba(62, 230, 216, 0.10), 0 14px 36px rgba(0, 0, 0, 0.56);`,
      `  --astra-chassis-shadow: 0 0 0 1px rgba(62, 230, 216, 0.22), 0 0 28px rgba(62, 230, 216, 0.09), 0 14px 36px rgba(0, 0, 0, 0.58);`,
      `  --astra-ambient: radial-gradient(ellipse 92% 46% at 68% 12%, var(--astra-horizon) 0%, transparent 66%), radial-gradient(circle at 18% 82%, var(--astra-glow-secondary) 0%, transparent 52%), linear-gradient(to right, var(--astra-grid-major) 1px, transparent 1px), linear-gradient(to bottom, var(--astra-grid-major) 1px, transparent 1px), repeating-linear-gradient(0deg, rgba(62, 230, 216, 0.022) 0 1px, transparent 1px 6px), linear-gradient(to right, var(--astra-grid-minor) 1px, transparent 1px);`
    );
  }

  return lines.join('\n');
}

function renderSharedFoundationVars(): string {
  const d = DENSITY_TOKENS.standard;
  return [
    `  --astra-font-display: ${TYPOGRAPHY_TOKENS.display};`,
    `  --astra-font-ui: ${TYPOGRAPHY_TOKENS.ui};`,
    `  --astra-font-mono: ${TYPOGRAPHY_TOKENS.mono};`,
    `  --astra-font-stamp: ${TYPOGRAPHY_TOKENS.stamp};`,
    `  --astra-font-serif: ${TYPOGRAPHY_TOKENS.serif};`,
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
    `  --astra-space-scale: ${d.scale};`,
    `  --astra-chat-gap: ${d.chatGap};`,
    `  --astra-msg-pad-y: ${d.msgPadY};`,
    `  --astra-msg-pad-x: ${d.msgPadX};`,
    `  --astra-row-pad-y: ${d.rowPadY};`,
    `  --astra-composer-pad: ${d.composerPad};`,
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

  lines.push('');
  return lines.join('\n');
}
