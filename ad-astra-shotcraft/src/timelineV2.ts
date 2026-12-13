import { BEAT_F, FPS } from './timeline';

export { BEAT_F, FPS };

// Verified Ecosystem Author Credits (SSOT)
export const ECOSYSTEM_CREDITS = {
  project: {
    name: 'Ad Astra // LONE TRAIL v1.2.0',
    repoUrl: 'https://github.com/Apollyonin/astra-theme-antigravity',
    repoShort: 'github.com/Apollyonin/astra-theme-antigravity',
  },
  capsule: {
    name: 'AGY Capsule',
    author: '鹿介',
    repoUrl: 'https://github.com/Lumidarin/agy-capsule',
    repoShort: 'github.com/Lumidarin/agy-capsule',
  },
  pulse: {
    name: 'Antigrative Dashboard',
    author: '不会起名字啊哈啊',
    repoUrl: 'https://github.com/ATtacK030130/antigrative-dashboard',
    repoShort: 'github.com/ATtacK030130/antigrative-dashboard',
  },
  prism: {
    name: 'Obsidian Prism',
    author: 'RMvdesi / 泷MvI-ng',
    repoUrl: 'https://github.com/RMvdesi/obsidian-prism',
    repoShort: 'github.com/RMvdesi/obsidian-prism',
  },
} as const;

export const BILI_V2_SHOTS = [
  { id: 'v2-open', label: '01 Dual Ecosystem Hero', from: 0, duration: BEAT_F(8) },
  { id: 'v2-dp-hero', label: '02 Focus 1: DataPack Bottom Dock', from: BEAT_F(8), duration: BEAT_F(18) - BEAT_F(8) },
  { id: 'v2-dp-matrix', label: '03 Focus 1: DataPack 6-Style Matrix', from: BEAT_F(18), duration: BEAT_F(29) - BEAT_F(18) },
  { id: 'v2-prism-hero', label: '04 Focus 2: Obsidian Prism Compat', from: BEAT_F(29), duration: BEAT_F(39) - BEAT_F(29) },
  { id: 'v2-prism-matrix', label: '05 Focus 2: Obsidian Prism 6-Style Matrix', from: BEAT_F(39), duration: BEAT_F(50) - BEAT_F(39) },
  { id: 'v2-compare', label: '06 Dual-Mode Architecture Split', from: BEAT_F(50), duration: BEAT_F(58) - BEAT_F(50) },
  { id: 'v2-outro', label: '07 Launch & Open-Source Credits', from: BEAT_F(58), duration: BEAT_F(66) - BEAT_F(58) },
] as const;

export const BILI_V2_TOTAL = BILI_V2_SHOTS[BILI_V2_SHOTS.length - 1].from + BILI_V2_SHOTS[BILI_V2_SHOTS.length - 1].duration;

// Douyin 9:16 (1080x1920): Strictly <=2 styles per screen (1/2, 3/4, 5/6) inside y=248..1656 safe zone
export const DOUYIN_V2_SHOTS = [
  { id: 'dy2-hook', label: '01 Vertical Hook Slam', from: 0, duration: BEAT_F(5) },
  { id: 'dy2-dp-zoom', label: '02 Focus 1: Bottom Telemetry Zoom', from: BEAT_F(5), duration: BEAT_F(12) - BEAT_F(5) },
  { id: 'dy2-dp-12', label: '03 Focus 1: Styles 1/2', from: BEAT_F(12), duration: BEAT_F(18) - BEAT_F(12) },
  { id: 'dy2-dp-34', label: '04 Focus 1: Styles 3/4', from: BEAT_F(18), duration: BEAT_F(24) - BEAT_F(18) },
  { id: 'dy2-dp-56', label: '05 Focus 1: Styles 5/6', from: BEAT_F(24), duration: BEAT_F(30) - BEAT_F(24) },
  { id: 'dy2-prism-hero', label: '06 Focus 2: Obsidian Prism Hero', from: BEAT_F(30), duration: BEAT_F(37) - BEAT_F(30) },
  { id: 'dy2-prism-12', label: '07 Focus 2: Styles 1/2', from: BEAT_F(37), duration: BEAT_F(43) - BEAT_F(37) },
  { id: 'dy2-prism-34', label: '08 Focus 2: Styles 3/4', from: BEAT_F(43), duration: BEAT_F(49) - BEAT_F(43) },
  { id: 'dy2-prism-56', label: '09 Focus 2: Styles 5/6', from: BEAT_F(49), duration: BEAT_F(55) - BEAT_F(49) },
  { id: 'dy2-outro', label: '10 Vertical Outro & Credits', from: BEAT_F(55), duration: BEAT_F(63) - BEAT_F(55) },
] as const;

export const DOUYIN_V2_TOTAL =
  DOUYIN_V2_SHOTS[DOUYIN_V2_SHOTS.length - 1].from + DOUYIN_V2_SHOTS[DOUYIN_V2_SHOTS.length - 1].duration;
