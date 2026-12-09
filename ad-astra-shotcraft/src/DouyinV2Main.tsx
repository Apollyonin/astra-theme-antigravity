import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { AudioRack, DOUYIN_V2_SFX } from './audio';
import { FlashCut } from './lib/FlashCut';
import { FontLoader } from './lib/motion';
import {
  ShotV2DataPackZoomPortrait,
  ShotV2HeroOpen,
  ShotV2Outro,
  ShotV2PairPortrait,
  ShotV2PrismHero,
} from './shots/V2Shots';
import { DOUYIN_V2_SHOTS, DOUYIN_V2_TOTAL } from './timelineV2';
import { PALETTE } from './tokens';
import type { PromoProps } from './BilibiliMain';

export const DouyinV2Main: React.FC<PromoProps> = ({ bgm = true }) => {
  return (
    <AbsoluteFill style={{ background: PALETTE.dark }}>
      <FontLoader />

      <Sequence from={DOUYIN_V2_SHOTS[0].from} durationInFrames={DOUYIN_V2_SHOTS[0].duration} name={DOUYIN_V2_SHOTS[0].label}>
        <ShotV2HeroOpen vertical duration={DOUYIN_V2_SHOTS[0].duration} />
      </Sequence>

      <Sequence from={DOUYIN_V2_SHOTS[1].from} durationInFrames={DOUYIN_V2_SHOTS[1].duration} name={DOUYIN_V2_SHOTS[1].label}>
        <ShotV2DataPackZoomPortrait duration={DOUYIN_V2_SHOTS[1].duration} />
      </Sequence>

      <Sequence from={DOUYIN_V2_SHOTS[2].from} durationInFrames={DOUYIN_V2_SHOTS[2].duration} name={DOUYIN_V2_SHOTS[2].label}>
        <ShotV2PairPortrait mode="datapack" pairIndex={0} duration={DOUYIN_V2_SHOTS[2].duration} />
      </Sequence>

      <Sequence from={DOUYIN_V2_SHOTS[3].from} durationInFrames={DOUYIN_V2_SHOTS[3].duration} name={DOUYIN_V2_SHOTS[3].label}>
        <ShotV2PairPortrait mode="datapack" pairIndex={1} duration={DOUYIN_V2_SHOTS[3].duration} />
      </Sequence>

      <Sequence from={DOUYIN_V2_SHOTS[4].from} durationInFrames={DOUYIN_V2_SHOTS[4].duration} name={DOUYIN_V2_SHOTS[4].label}>
        <ShotV2PairPortrait mode="datapack" pairIndex={2} duration={DOUYIN_V2_SHOTS[4].duration} />
      </Sequence>

      <Sequence from={DOUYIN_V2_SHOTS[5].from} durationInFrames={DOUYIN_V2_SHOTS[5].duration} name={DOUYIN_V2_SHOTS[5].label}>
        <ShotV2PrismHero vertical duration={DOUYIN_V2_SHOTS[5].duration} />
      </Sequence>

      <Sequence from={DOUYIN_V2_SHOTS[6].from} durationInFrames={DOUYIN_V2_SHOTS[6].duration} name={DOUYIN_V2_SHOTS[6].label}>
        <ShotV2PairPortrait mode="prism" pairIndex={0} duration={DOUYIN_V2_SHOTS[6].duration} />
      </Sequence>

      <Sequence from={DOUYIN_V2_SHOTS[7].from} durationInFrames={DOUYIN_V2_SHOTS[7].duration} name={DOUYIN_V2_SHOTS[7].label}>
        <ShotV2PairPortrait mode="prism" pairIndex={1} duration={DOUYIN_V2_SHOTS[7].duration} />
      </Sequence>

      <Sequence from={DOUYIN_V2_SHOTS[8].from} durationInFrames={DOUYIN_V2_SHOTS[8].duration} name={DOUYIN_V2_SHOTS[8].label}>
        <ShotV2PairPortrait mode="prism" pairIndex={2} duration={DOUYIN_V2_SHOTS[8].duration} />
      </Sequence>

      <Sequence from={DOUYIN_V2_SHOTS[9].from} durationInFrames={DOUYIN_V2_SHOTS[9].duration} name={DOUYIN_V2_SHOTS[9].label}>
        <ShotV2Outro vertical duration={DOUYIN_V2_SHOTS[9].duration} />
      </Sequence>

      {/* Two FlashCuts spaced 25 beats apart transitioning Focus 1 -> Focus 2 -> Outro */}
      {[DOUYIN_V2_SHOTS[5].from, DOUYIN_V2_SHOTS[9].from].map((at) => (
        <Sequence key={`dy2-fc-${at}`} from={at - 3} durationInFrames={10}>
          <FlashCut duration={10} />
        </Sequence>
      ))}

      <AudioRack bgmEnabled={bgm} totalFrames={DOUYIN_V2_TOTAL} events={DOUYIN_V2_SFX} />
    </AbsoluteFill>
  );
};
