import type { HomeStyleId } from './presets.js';

export type PhaseId = 'lunar' | 'starfield' | 'rhine' | 'stasis' | 'monochrome' | 'cathode';

export type Polarity = 'light' | 'dark';

export type DensityId = 'compact' | 'standard' | 'spacious';

export type StudioLocale = 'zh' | 'en';

export type UpdateChannel = 'stable' | 'beta';

export type LatinFontId =
  | 'saira'
  | 'tektur'
  | 'bruno-ace'
  | 'audiowide'
  | 'jetbrains-mono'
  | 'inter'
  | 'segoe-ui'
  | 'system'
  | 'custom';

export type CjkFontId =
  | 'noto-sans-sc'
  | 'glow-sans-sc'
  | 'microsoft-yahei'
  | 'pingfang-sc'
  | 'sarasa-gothic'
  | 'lxgw-wenkai'
  | 'noto-serif-sc'
  | 'system'
  | 'custom';

export type HeadingFontId = 'saira' | 'tektur' | 'astra-hud' | 'bruno-ace' | 'audiowide';

export interface TypographyConfig {
  latinFont: LatinFontId;
  cjkFont: CjkFontId;
  headingFont?: HeadingFontId;
  customLatin?: string;
  customCjk?: string;
  hudBespoke: boolean;
  ceremonialSerif?: boolean;
}

export const DEFAULT_TYPOGRAPHY_CONFIG: TypographyConfig = {
  latinFont: 'jetbrains-mono',
  cjkFont: 'noto-sans-sc',
  headingFont: 'saira',
  hudBespoke: true,
  ceremonialSerif: true,
};

export const LATIN_FONT_OPTIONS: ReadonlyArray<{
  id: LatinFontId;
  label: string;
  labelZh: string;
  stack: string;
}> = [
  { id: 'jetbrains-mono', label: 'JetBrains Mono (Recommended)', labelZh: 'JetBrains Mono（推荐默认）', stack: "'JetBrains Mono Variable', 'JetBrains Mono'" },
  { id: 'saira', label: 'Saira Variable (Industrial)', labelZh: 'Saira 可变字（工业铭牌）', stack: "'Saira Variable', 'Saira'" },
  { id: 'tektur', label: 'Tektur Variable (Octagonal)', labelZh: 'Tektur 可变字（硬核机能）', stack: "'Tektur Variable', 'Tektur'" },
  { id: 'bruno-ace', label: 'Bruno Ace SC (Space Worm)', labelZh: 'Bruno Ace SC（太空流线）', stack: "'Bruno Ace SC', 'Audiowide'" },
  { id: 'audiowide', label: 'Audiowide (Orbital Display)', labelZh: 'Audiowide（航天圆管）', stack: "'Audiowide', 'Bruno Ace SC'" },
  { id: 'inter', label: 'Inter (Neutral Sans)', labelZh: 'Inter（中性无衬线）', stack: "'Inter'" },
  { id: 'segoe-ui', label: 'Segoe UI (Windows Native)', labelZh: 'Segoe UI（系统原生）', stack: "'Segoe UI'" },
  { id: 'system', label: 'System UI', labelZh: '系统默认英文', stack: 'system-ui' },
  { id: 'custom', label: 'Custom Font Family…', labelZh: '自定义英文字体…', stack: '' },
];

export const CJK_FONT_OPTIONS: ReadonlyArray<{
  id: CjkFontId;
  label: string;
  labelZh: string;
  stack: string;
}> = [
  { id: 'noto-sans-sc', label: 'Noto Sans SC (Source Han)', labelZh: '思源黑体（Noto Sans SC）', stack: "'Noto Sans SC', 'Source Han Sans SC', 'Microsoft YaHei UI'" },
  { id: 'glow-sans-sc', label: 'Glow Sans SC (Tight Counter)', labelZh: '未来荧黑（Glow Sans SC）', stack: "'Glow Sans SC', '未来荧黑', 'Noto Sans SC', 'Microsoft YaHei UI'" },
  { id: 'microsoft-yahei', label: 'Microsoft YaHei UI', labelZh: '微软雅黑 UI', stack: "'Microsoft YaHei UI', 'Microsoft YaHei'" },
  { id: 'pingfang-sc', label: 'PingFang SC', labelZh: '苹方（PingFang SC）', stack: "'PingFang SC', 'Hiragino Sans GB'" },
  { id: 'sarasa-gothic', label: 'Sarasa Gothic SC', labelZh: '更纱黑体（Sarasa Gothic）', stack: "'Sarasa UI SC', 'Sarasa Gothic SC'" },
  { id: 'lxgw-wenkai', label: 'LXGW WenKai', labelZh: '霞鹜文楷（LXGW WenKai）', stack: "'LXGW WenKai', 'LXGW WenKai Screen'" },
  { id: 'noto-serif-sc', label: 'Noto Serif SC (Ceremonial)', labelZh: '思源宋体（Noto Serif SC）', stack: "'Noto Serif SC', 'Source Han Serif SC'" },
  { id: 'system', label: 'System CJK', labelZh: '系统默认中文', stack: "'Microsoft YaHei UI', 'PingFang SC', sans-serif" },
  { id: 'custom', label: 'Custom CJK Family…', labelZh: '自定义中文字体…', stack: '' },
];

export const HEADING_FONT_OPTIONS: ReadonlyArray<{
  id: HeadingFontId;
  label: string;
  labelZh: string;
  stack: string;
}> = [
  { id: 'saira', label: 'Saira Variable (Swiss / Industrial)', labelZh: 'Saira 可变字（瑞士工业铭牌）', stack: "'Saira Variable', 'Saira'" },
  { id: 'tektur', label: 'Tektur Variable (Hardcore Chamfer)', labelZh: 'Tektur 可变字（八角倒角机能）', stack: "'Tektur Variable', 'Tektur'" },
  { id: 'astra-hud', label: 'AstraHUD-Display (Bespoke WOFF2)', labelZh: 'AstraHUD 自绘异形体', stack: "'AstraHUD-Display', 'Tektur Variable'" },
  { id: 'bruno-ace', label: 'Bruno Ace SC (Space Worm)', labelZh: 'Bruno Ace SC（太空流线）', stack: "'Bruno Ace SC', 'Audiowide'" },
  { id: 'audiowide', label: 'Audiowide (Wide Tubular)', labelZh: 'Audiowide（宽扁圆管）', stack: "'Audiowide', 'Bruno Ace SC'" },
];

const LEGACY_LATIN_MAP: Record<string, LatinFontId> = {
  archivo: 'saira',
  'space-grotesk': 'tektur',
  'ibm-plex-sans': 'saira',
};

const LEGACY_CJK_MAP: Record<string, CjkFontId> = {
  'source-han-serif': 'noto-serif-sc',
  kaiti: 'lxgw-wenkai',
};

export function normalizeLatinFontId(raw: unknown): LatinFontId {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (s in LEGACY_LATIN_MAP) return LEGACY_LATIN_MAP[s];
  if (LATIN_FONT_OPTIONS.some((o) => o.id === s)) return s as LatinFontId;
  return DEFAULT_TYPOGRAPHY_CONFIG.latinFont;
}

export function normalizeCjkFontId(raw: unknown): CjkFontId {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (s in LEGACY_CJK_MAP) return LEGACY_CJK_MAP[s];
  if (CJK_FONT_OPTIONS.some((o) => o.id === s)) return s as CjkFontId;
  return DEFAULT_TYPOGRAPHY_CONFIG.cjkFont;
}

export function normalizeHeadingFontId(raw: unknown): HeadingFontId {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (HEADING_FONT_OPTIONS.some((o) => o.id === s)) return s as HeadingFontId;
  return DEFAULT_TYPOGRAPHY_CONFIG.headingFont ?? 'saira';
}

export function sanitizeFontFamily(value: string | undefined): string {
  return (value ?? '').replace(/["';{}\r\n<>]/g, '').trim().slice(0, 180);
}

export function resolveTypographyStacks(typography?: Partial<TypographyConfig>) {
  const latinId = normalizeLatinFontId(typography?.latinFont);
  const cjkId = normalizeCjkFontId(typography?.cjkFont);
  const headingId = normalizeHeadingFontId(typography?.headingFont);
  const hudBespoke = typography?.hudBespoke ?? DEFAULT_TYPOGRAPHY_CONFIG.hudBespoke;
  const ceremonialSerif = typography?.ceremonialSerif ?? DEFAULT_TYPOGRAPHY_CONFIG.ceremonialSerif ?? true;

  const customLatin = sanitizeFontFamily(typography?.customLatin);
  const customCjk = sanitizeFontFamily(typography?.customCjk);

  const latin =
    latinId === 'custom'
      ? customLatin || "'Saira Variable', 'Saira'"
      : LATIN_FONT_OPTIONS.find((x) => x.id === latinId)?.stack || "'Saira Variable', 'Saira'";

  const cjk =
    cjkId === 'custom'
      ? customCjk || "'Noto Sans SC', 'Source Han Sans SC', 'Microsoft YaHei UI'"
      : CJK_FONT_OPTIONS.find((x) => x.id === cjkId)?.stack || "'Noto Sans SC', 'Source Han Sans SC', 'Microsoft YaHei UI'";

  const heading =
    HEADING_FONT_OPTIONS.find((x) => x.id === headingId)?.stack || "'Saira Variable', 'Saira'";

  const logo = "'Bruno Ace SC', 'Audiowide', 'AstraHUD-Display', sans-serif";
  const ui = `${latin}, ${cjk}, system-ui, sans-serif`;
  const display = `${heading}, ${cjk}, system-ui, sans-serif`;
  const mono = "'JetBrains Mono Variable', 'JetBrains Mono', 'Cascadia Mono', Consolas, monospace";
  const stamp = hudBespoke
    ? "'AstraHUD-Telemetry', 'JetBrains Mono Variable', 'JetBrains Mono', monospace"
    : "'JetBrains Mono Variable', 'JetBrains Mono', monospace";
  const serif = ceremonialSerif
    ? "'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', Georgia, serif"
    : ui;

  return { latin, cjk, logo, display, ui, mono, stamp, serif };
}

export interface PhasePalette {
  bg: string;
  bg2: string;
  side: string;
  elev: string;
  pop: string;
  chrome: string;
  chromeInk: string;
  ink: string;
  ink2: string;
  ink3: string;
  line: string;
  lineSoft: string;
  sideBorder: string;
  sideSep: string;
  sideHover: string;
  accent: string;
  accentHover: string;
  accentStrong: string;
  accentSoft: string;
  accentRing: string;
  ochre: string;
  teal: string;
  codeBg: string;
  terminalBg: string;
  terminalHead: string;
  terminalInk: string;
  rowActiveBg: string;
  rowActiveInk: string;
  rowActiveSub: string;
  gridMinor: string;
  gridMajor: string;
  horizon: string;
  glowSecondary: string;
  rippleInk: string;
  rippleAccent: string;
}

export interface PhasePreset {
  id: PhaseId;
  code: string;
  name: string;
  short: string;
  english: string;
  polarity: Polarity;
  dot: string;
  epigraph: string;
  palette: PhasePalette;
  titlebar: [string, string];
}

export interface ScheduleConfig {
  enabled: boolean;
  dayPreset: PhaseId;
  nightPreset: PhaseId;
  dayStartHour: number;
  nightStartHour: number;
}

export interface TelemetryConfig {
  unifyEnabled: boolean;
  pulseSpeed: boolean;
  pulseCache: boolean;
  pulseContext: boolean;
  pulseQuota: boolean;
  capsuleQuota: boolean;
  capsuleContext: boolean;
}

export const DEFAULT_TELEMETRY_CONFIG: TelemetryConfig = {
  unifyEnabled: true,
  pulseSpeed: true,
  pulseCache: true,
  pulseContext: true,
  pulseQuota: false,
  capsuleQuota: true,
  capsuleContext: false,
};

export interface PendingCommand {
  id: string;
  type: 'replay_boot';
  issuedAt: number;
}

export interface AstraConfig {
  schemaVersion: 1;
  revision: number;
  updatedAt: string;
  enabled: boolean;
  preset: PhaseId;
  schedule: ScheduleConfig;
  motion: boolean;
  bootOnStart: boolean;
  sound: boolean;
  density: DensityId;
  homeStyle?: HomeStyleId;
  constellation: boolean;
  lowPower?: boolean;
  locale?: StudioLocale;
  updateChannel?: UpdateChannel;
  telemetry?: TelemetryConfig;
  typography?: TypographyConfig;
  customEpigraphs: Partial<Record<PhaseId, string>>;
  pendingCommand?: PendingCommand | null;
}

export const DEFAULT_ASTRA_CONFIG: AstraConfig = {
  schemaVersion: 1,
  revision: 1,
  updatedAt: '2026-12-04T00:00:00.000Z',
  enabled: true,
  preset: 'lunar',
  schedule: {
    enabled: false,
    dayPreset: 'lunar',
    nightPreset: 'starfield',
    dayStartHour: 7,
    nightStartHour: 19,
  },
  motion: true,
  bootOnStart: true,
  sound: false,
  density: 'standard',
  homeStyle: 'ad-astra',
  constellation: true,
  lowPower: false,
  locale: 'zh',
  updateChannel: 'stable',
  telemetry: { ...DEFAULT_TELEMETRY_CONFIG },
  typography: { ...DEFAULT_TYPOGRAPHY_CONFIG },
  customEpigraphs: {},
  pendingCommand: null,
};
