export type PhaseId = 'lunar' | 'starfield' | 'rhine' | 'stasis' | 'monochrome' | 'cathode';

export type Polarity = 'light' | 'dark';

export type DensityId = 'compact' | 'standard' | 'spacious';

export type StudioLocale = 'zh' | 'en';

export type UpdateChannel = 'stable' | 'beta';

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
  constellation: boolean;
  lowPower?: boolean;
  locale?: StudioLocale;
  updateChannel?: UpdateChannel;
  telemetry?: TelemetryConfig;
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
  constellation: true,
  lowPower: false,
  locale: 'zh',
  updateChannel: 'stable',
  telemetry: { ...DEFAULT_TELEMETRY_CONFIG },
  customEpigraphs: {},
  pendingCommand: null,
};
