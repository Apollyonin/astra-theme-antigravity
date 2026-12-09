import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { AudioRack, BILI_V2_SFX } from './audio';
import { FlashCut } from './lib/FlashCut';
import { FontLoader } from './lib/motion';
import {
  ShotV2Compare,
  ShotV2DataPackHero,
  ShotV2HeroOpen,
  ShotV2Matrix6,
  ShotV2Outro,
  ShotV2PrismHero,
} from './shots/V2Shots';
import { BILI_V2_SHOTS, BILI_V2_TOTAL } from './timelineV2';
import { PALETTE } from './tokens';
import type { PromoProps } from './BilibiliMain';

export const BilibiliV2Main: React.FC<PromoProps> = ({ bgm = true }) => {
  return (
    <AbsoluteFill style={{ background: PALETTE.dark }}>
      <FontLoader />

      <Sequence from={BILI_V2_SHOTS[0].from} durationInFrames={BILI_V2_SHOTS[0].duration} name={BILI_V2_SHOTS[0].label}>
        <ShotV2HeroOpen duration={BILI_V2_SHOTS[0].duration} />
      </Sequence>

      <Sequence from={BILI_V2_SHOTS[1].from} durationInFrames={BILI_V2_SHOTS[1].duration} name={BILI_V2_SHOTS[1].label}>
        <ShotV2DataPackHero duration={BILI_V2_SHOTS[1].duration} />
      </Sequence>

      <Sequence from={BILI_V2_SHOTS[2].from} durationInFrames={BILI_V2_SHOTS[2].duration} name={BILI_V2_SHOTS[2].label}>
        <ShotV2Matrix6 mode="datapack" duration={BILI_V2_SHOTS[2].duration} />
      </Sequence>

      <Sequence from={BILI_V2_SHOTS[3].from} durationInFrames={BILI_V2_SHOTS[3].duration} name={BILI_V2_SHOTS[3].label}>
        <ShotV2PrismHero duration={BILI_V2_SHOTS[3].duration} />
      </Sequence>

      <Sequence from={BILI_V2_SHOTS[4].from} durationInFrames={BILI_V2_SHOTS[4].duration} name={BILI_V2_SHOTS[4].label}>
        <ShotV2Matrix6 mode="prism" duration={BILI_V2_SHOTS[4].duration} />
      </Sequence>

      <Sequence from={BILI_V2_SHOTS[5].from} durationInFrames={BILI_V2_SHOTS[5].duration} name={BILI_V2_SHOTS[5].label}>
        <ShotV2Compare duration={BILI_V2_SHOTS[5].duration} />
      </Sequence>

      <Sequence from={BILI_V2_SHOTS[6].from} durationInFrames={BILI_V2_SHOTS[6].duration} name={BILI_V2_SHOTS[6].label}>
        <ShotV2Outro duration={BILI_V2_SHOTS[6].duration} />
      </Sequence>

      {/* Two clean optical FlashCuts spaced 29 beats apart */}
      {[BILI_V2_SHOTS[3].from, BILI_V2_SHOTS[6].from].map((at) => (
        <Sequence key={`bv2-fc-${at}`} from={at - 3} durationInFrames={10}>
          <FlashCut duration={10} />
        </Sequence>
      ))}

      <AudioRack bgmEnabled={bgm} totalFrames={BILI_V2_TOTAL} events={BILI_V2_SFX} />
    </AbsoluteFill>
  );
};
