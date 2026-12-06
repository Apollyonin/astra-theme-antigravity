import type { DensityId } from './types.js';

export const TYPOGRAPHY_TOKENS = {
  display: "'Space Grotesk', 'Archivo', 'Bahnschrift', 'DIN Alternate', 'Noto Sans SC', sans-serif",
  ui: "'Archivo', 'Noto Sans SC', 'Microsoft YaHei UI', 'PingFang SC', system-ui, sans-serif",
  mono: "'IBM Plex Mono', 'JetBrains Mono', 'Cascadia Mono', Consolas, monospace",
  stamp: "'Share Tech Mono', 'IBM Plex Mono', 'OCR A Extended', monospace",
  serif: "'Source Han Serif SC', Georgia, serif",
} as const;

export const RADIUS_TOKENS = {
  xs: '6px',
  sm: '10px',
  md: '14px',
  lg: '18px',
  pill: '999px',
} as const;

export const DENSITY_TOKENS: Record<
  DensityId,
  {
    scale: number;
    chatGap: string;
    msgPadY: string;
    msgPadX: string;
    rowPadY: string;
    composerPad: string;
  }
> = {
  compact: {
    scale: 0.85,
    chatGap: '14px',
    msgPadY: '8px',
    msgPadX: '12px',
    rowPadY: '5px',
    composerPad: '9px 12px 8px',
  },
  standard: {
    scale: 1,
    chatGap: '20px',
    msgPadY: '10px',
    msgPadX: '14px',
    rowPadY: '7px',
    composerPad: '12px 14px 10px',
  },
  spacious: {
    scale: 1.15,
    chatGap: '26px',
    msgPadY: '13px',
    msgPadX: '18px',
    rowPadY: '9px',
    composerPad: '15px 18px 12px',
  },
};

export const SHADOW_TOKENS = {
  card: '0 4px 12px rgba(0, 0, 0, 0.14)',
  composer: '0 4px 14px rgba(0, 0, 0, 0.08), 0 14px 34px rgba(0, 0, 0, 0.10)',
  popover: '0 12px 34px rgba(0, 0, 0, 0.18), 0 36px 88px rgba(0, 0, 0, 0.24)',
  bevelRaised:
    'inset 0 1px 0 rgba(255, 255, 255, 0.55), inset 0 -1px 0 rgba(22, 24, 28, 0.16), 0 3px 10px rgba(0, 0, 0, 0.08)',
  bevelInset:
    'inset 0 2px 5px rgba(0, 0, 0, 0.14), inset 0 -1px 0 rgba(255, 255, 255, 0.35)',
  chassisShadow: '0 10px 30px rgba(14, 16, 20, 0.12), 0 2px 6px rgba(14, 16, 20, 0.08)',
} as const;

export const DARK_SHADOW_TOKENS = {
  card: '0 6px 18px rgba(0, 0, 0, 0.38)',
  composer: '0 6px 20px rgba(0, 0, 0, 0.34), 0 16px 40px rgba(0, 0, 0, 0.42)',
  popover: '0 14px 38px rgba(0, 0, 0, 0.52), 0 36px 90px rgba(0, 0, 0, 0.62)',
  bevelRaised:
    'inset 0 1px 0 rgba(244, 242, 234, 0.08), inset 0 -1px 0 rgba(0, 0, 0, 0.45), 0 4px 14px rgba(0, 0, 0, 0.34)',
  bevelInset:
    'inset 0 2px 6px rgba(0, 0, 0, 0.42), inset 0 -1px 0 rgba(244, 242, 234, 0.06)',
  chassisShadow: '0 14px 36px rgba(0, 0, 0, 0.48), 0 2px 8px rgba(0, 0, 0, 0.36)',
} as const;

export const MOTION_TOKENS = {
  easeOut: 'cubic-bezier(0.22, 1, 0.36, 1)',
  easeCinema: 'cubic-bezier(0.76, 0, 0.24, 1)',
  easeSpring: 'cubic-bezier(0.34, 1.38, 0.64, 1)',
  easeExit: 'cubic-bezier(0.4, 0, 1, 1)',
  easeSnap: 'cubic-bezier(0.16, 1, 0.3, 1)',
  durInstant: '90ms',
  durFast: '150ms',
  durBase: '240ms',
  durSlow: '420ms',
  durExit: '120ms',
  staggerStep: '36ms',
  orbitSlowMs: 150_000,
  orbitRevMs: 105_000,
  streamStripeMs: 1600,
  streamOrbitMs: 2400,
  shockwaveMs: 620,
  beamSweepMs: 520,
  canvasTargetFps: 30,
  bootStagesMs: {
    t02: 520,
    t01: 1040,
    liftoff: 1560,
    dismiss: 2380,
  },
} as const;

export const RHINE_INFINITY_SVG =
  '<svg viewBox="0 0 40 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M10 18c-3.3 0-6-2.7-6-6s2.7-6 6-6c4.2 0 7.2 4.2 10 6 2.8 1.8 5.8 6 10 6 3.3 0 6-2.7 6-6s-2.7-6-6-6c-4.2 0-7.2 4.2-10 6-2.8 1.8-5.8 6-10 6z"/>' +
  '<line x1="7.5" y1="12" x2="12.5" y2="12" stroke-width="1.6"/>' +
  '<line x1="10" y1="9.5" x2="10" y2="14.5" stroke-width="1.6"/>' +
  '<line x1="27.5" y1="12" x2="32.5" y2="12" stroke-width="1.6"/>' +
  '</svg>';
