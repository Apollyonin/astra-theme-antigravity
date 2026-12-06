import { type FC } from 'react';
import { BILI_SFX } from './audio';
import { BilibiliMain } from './BilibiliMain';
import { FlashCut } from './lib/FlashCut';
import { ShotBentoDesign } from './shots/ShotBentoDesign';
import { ShotBootMatrix } from './shots/ShotBootMatrix';
import { ShotLiveStudio } from './shots/ShotLiveStudio';
import { ShotOrbitOpen } from './shots/ShotOrbitOpen';
import { ShotOutroLaunch } from './shots/ShotOutroLaunch';
import { ShotSpotlightFx } from './shots/ShotSpotlightFx';
import { ShotVersusSlam } from './shots/ShotVersusSlam';
import { BILI_SHOTS, BILI_TOTAL, FPS } from './timeline';
import { PALETTE } from './tokens';

const COMPONENTS = [
  ShotOrbitOpen,
  ShotVersusSlam,
  ShotBootMatrix,
  ShotSpotlightFx,
  ShotBentoDesign,
  ShotLiveStudio,
  ShotOutroLaunch,
];

export const WORKBENCH = {
  name: 'Ad Astra // LONE TRAIL v4.2',
  fps: FPS,
  width: 1920,
  height: 1080,
  total: BILI_TOTAL,
  background: PALETTE.dark,
  shots: BILI_SHOTS.map((s, idx) => ({
    id: s.id,
    label: s.label,
    from: s.from,
    duration: s.duration,
    component: COMPONENTS[idx] as FC<Record<string, unknown>>,
    props: {},
    schema: [],
    cardId: s.cardId,
    cardName: s.cardName,
  })),
  transitions: [BILI_SHOTS[2].from, BILI_SHOTS[6].from].map((at, i) => ({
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
  sfx: BILI_SFX.map((s) => ({
    from: s.from,
    duration: 80,
    src: s.src,
    volume: s.volume,
  })),
  bgm: [
    {
      from: 0,
      duration: BILI_TOTAL,
      src: 'audio/bgm/bgm-tech-house.mp3',
      volume: 0.26,
    },
  ],
  order: ['transitions', 'captions', 'overlays'] as const,
  original: BilibiliMain as FC<Record<string, unknown>>,
};
