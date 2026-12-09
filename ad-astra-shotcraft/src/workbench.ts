import React, { type FC } from 'react';
import { BILI_V2_SFX } from './audio';
import { BilibiliV2Main } from './BilibiliV2Main';
import { FlashCut } from './lib/FlashCut';
import {
  ShotV2Compare,
  ShotV2DataPackHero,
  ShotV2HeroOpen,
  ShotV2Matrix6,
  ShotV2Outro,
  ShotV2PrismHero,
} from './shots/V2Shots';
import { BILI_V2_SHOTS, BILI_V2_TOTAL, FPS } from './timelineV2';
import { PALETTE } from './tokens';

const Shot01: FC<Record<string, unknown>> = () => React.createElement(ShotV2HeroOpen, { duration: BILI_V2_SHOTS[0].duration });
const Shot02: FC<Record<string, unknown>> = () => React.createElement(ShotV2DataPackHero, { duration: BILI_V2_SHOTS[1].duration });
const Shot03: FC<Record<string, unknown>> = () => React.createElement(ShotV2Matrix6, { mode: 'datapack', duration: BILI_V2_SHOTS[2].duration });
const Shot04: FC<Record<string, unknown>> = () => React.createElement(ShotV2PrismHero, { duration: BILI_V2_SHOTS[3].duration });
const Shot05: FC<Record<string, unknown>> = () => React.createElement(ShotV2Matrix6, { mode: 'prism', duration: BILI_V2_SHOTS[4].duration });
const Shot06: FC<Record<string, unknown>> = () => React.createElement(ShotV2Compare, { duration: BILI_V2_SHOTS[5].duration });
const Shot07: FC<Record<string, unknown>> = () => React.createElement(ShotV2Outro, { duration: BILI_V2_SHOTS[6].duration });

const COMPONENTS = [Shot01, Shot02, Shot03, Shot04, Shot05, Shot06, Shot07];

export const WORKBENCH = {
  name: 'Ad Astra // LONE TRAIL v1.1.2.5 (Offline PV)',
  fps: FPS,
  width: 1920,
  height: 1080,
  total: BILI_V2_TOTAL,
  background: PALETTE.dark,
  shots: BILI_V2_SHOTS.map((s, idx) => ({
    id: s.id,
    label: s.label,
    from: s.from,
    duration: s.duration,
    component: COMPONENTS[idx],
    props: {},
    schema: [],
    cardId: s.id,
    cardName: s.label,
  })),
  transitions: [BILI_V2_SHOTS[3].from, BILI_V2_SHOTS[6].from].map((at, i) => ({
    id: `flash-${i + 1}`,
    label: `FlashCut @${at}f`,
    from: at - 3,
    duration: 10,
    component: FlashCut as FC<Record<string, unknown>>,
    durationProp: 'duration',
    cardId: 'flash-cut',
    cardName: '光学白闪转场',
  })),
  captions: [],
  overlays: [],
  sfx: BILI_V2_SFX.map((s) => ({
    from: s.from,
    duration: 80,
    src: s.src,
    volume: s.volume,
  })),
  bgm: [
    {
      from: 0,
      duration: BILI_V2_TOTAL,
      src: 'audio/bgm/house-vibez.mp3',
      volume: 0.42,
    },
  ],
  order: ['transitions', 'captions', 'overlays'] as const,
  original: BilibiliV2Main as FC<Record<string, unknown>>,
};
