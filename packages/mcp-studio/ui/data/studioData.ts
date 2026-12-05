import type { DensityId, PhaseId } from '@ad-astra/design-tokens';

export interface PhaseMetaCard {
  readonly id: PhaseId;
  readonly spanClass: 'span-7' | 'span-5' | 'span-12';
  readonly tierLabel: string;
  readonly swatchTag: string;
  readonly polarityTag: 'LIGHT' | 'DARK';
}

export const PHASE_META_CARDS: readonly PhaseMetaCard[] = [
  {
    id: 'lunar',
    spanClass: 'span-7',
    tierLabel: 'PHASE 01 // PRIMARY',
    swatchTag: '24px // CALIPER',
    polarityTag: 'LIGHT',
  },
  {
    id: 'starfield',
    spanClass: 'span-5',
    tierLabel: 'PHASE 02 // NOCTURNAL',
    swatchTag: 'VOID // 0.08',
    polarityTag: 'DARK',
  },
  {
    id: 'rhine',
    spanClass: 'span-5',
    tierLabel: 'PHASE 03 // ARCHIVAL',
    swatchTag: 'ORANGE // CREAM',
    polarityTag: 'LIGHT',
  },
  {
    id: 'stasis',
    spanClass: 'span-7',
    tierLabel: 'PHASE 04 // TELEMETRY',
    swatchTag: 'ORANGE // CHARCOAL',
    polarityTag: 'DARK',
  },
  {
    id: 'monochrome',
    spanClass: 'span-7',
    tierLabel: 'PHASE 05 // B&W CRT',
    swatchTag: 'CRT // 525i',
    polarityTag: 'LIGHT',
  },
  {
    id: 'cathode',
    spanClass: 'span-5',
    tierLabel: 'PHASE 06 // NOIR CRT',
    swatchTag: 'NOIR // 525i',
    polarityTag: 'DARK',
  },
];

export interface MedallionChannelSpec {
  readonly key: 'motion' | 'bootOnStart' | 'sound' | 'replay';
  readonly label: string;
  readonly symbol: string;
  readonly activeStateText: string;
  readonly idleStateText: string;
}

export const MEDALLION_CHANNELS: readonly MedallionChannelSpec[] = [
  {
    key: 'motion',
    label: 'Starfield Motion',
    symbol: '✦',
    activeStateText: 'ENGAGED',
    idleStateText: 'STANDBY',
  },
  {
    key: 'bootOnStart',
    label: 'Boot Sequence',
    symbol: '◎',
    activeStateText: 'ENGAGED',
    idleStateText: 'STANDBY',
  },
  {
    key: 'sound',
    label: 'Relay Audio',
    symbol: '♪',
    activeStateText: 'ENGAGED',
    idleStateText: 'STANDBY',
  },
  {
    key: 'replay',
    label: 'Replay Liftoff',
    symbol: '▶',
    activeStateText: 'READY',
    idleStateText: 'READY',
  },
];

export const DENSITY_OPTIONS: readonly { readonly id: DensityId; readonly label: string }[] = [
  { id: 'compact', label: 'COMPACT' },
  { id: 'standard', label: 'STANDARD' },
  { id: 'spacious', label: 'SPACIOUS' },
];
