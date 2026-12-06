import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { AudioRack, BILI_SFX } from './audio';
import { FlashCut } from './lib/FlashCut';
import { FontLoader } from './lib/motion';
import { ShotBentoDesign } from './shots/ShotBentoDesign';
import { ShotBootMatrix } from './shots/ShotBootMatrix';
import { ShotLiveStudio } from './shots/ShotLiveStudio';
import { ShotOrbitOpen } from './shots/ShotOrbitOpen';
import { ShotOutroLaunch } from './shots/ShotOutroLaunch';
import { ShotSpotlightFx } from './shots/ShotSpotlightFx';
import { ShotVersusSlam } from './shots/ShotVersusSlam';
import { BILI_SHOTS, BILI_TOTAL } from './timeline';
import { PALETTE } from './tokens';

export type PromoProps = {
  bgm: boolean;
};

export const BilibiliMain: React.FC<PromoProps> = ({ bgm = true }) => {
  return (
    <AbsoluteFill style={{ background: PALETTE.dark }}>
      <FontLoader />

      <Sequence from={BILI_SHOTS[0].from} durationInFrames={BILI_SHOTS[0].duration} name={BILI_SHOTS[0].label}>
        <ShotOrbitOpen duration={BILI_SHOTS[0].duration} />
      </Sequence>

      <Sequence from={BILI_SHOTS[1].from} durationInFrames={BILI_SHOTS[1].duration} name={BILI_SHOTS[1].label}>
        <ShotVersusSlam />
      </Sequence>

      <Sequence from={BILI_SHOTS[2].from} durationInFrames={BILI_SHOTS[2].duration} name={BILI_SHOTS[2].label}>
        <ShotBootMatrix />
      </Sequence>

      <Sequence from={BILI_SHOTS[3].from} durationInFrames={BILI_SHOTS[3].duration} name={BILI_SHOTS[3].label}>
        <ShotSpotlightFx />
      </Sequence>

      <Sequence from={BILI_SHOTS[4].from} durationInFrames={BILI_SHOTS[4].duration} name={BILI_SHOTS[4].label}>
        <ShotBentoDesign />
      </Sequence>

      <Sequence from={BILI_SHOTS[5].from} durationInFrames={BILI_SHOTS[5].duration} name={BILI_SHOTS[5].label}>
        <ShotLiveStudio />
      </Sequence>

      <Sequence from={BILI_SHOTS[6].from} durationInFrames={BILI_SHOTS[6].duration} name={BILI_SHOTS[6].label}>
        <ShotOutroLaunch />
      </Sequence>

      {/* Crisp optical FlashCuts at key polarity transitions */}
      {[BILI_SHOTS[2].from, BILI_SHOTS[6].from].map((at) => (
        <Sequence key={`fc-${at}`} from={at - 3} durationInFrames={10}>
          <FlashCut duration={10} />
        </Sequence>
      ))}

      <AudioRack bgmEnabled={bgm} totalFrames={BILI_TOTAL} events={BILI_SFX} />
    </AbsoluteFill>
  );
};
