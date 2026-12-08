import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { AudioRack, DOUYIN_SFX } from './audio';
import { FlashCut } from './lib/FlashCut';
import { FontLoader } from './lib/motion';
import { ShotLiveStudio } from './shots/ShotLiveStudio';
import { ShotOutroLaunch } from './shots/ShotOutroLaunch';
import { ShotPairDecks } from './shots/ShotPairDecks';
import { ShotSpotlightFx } from './shots/ShotSpotlightFx';
import { ShotVersusSlam } from './shots/ShotVersusSlam';
import { DOUYIN_SHOTS, DOUYIN_TOTAL } from './timeline';
import { PALETTE } from './tokens';
import type { PromoProps } from './BilibiliMain';

export const DouyinMain: React.FC<PromoProps> = ({ bgm = true }) => {
  return (
    <AbsoluteFill style={{ background: PALETTE.dark }}>
      <FontLoader />

      <Sequence from={DOUYIN_SHOTS[0].from} durationInFrames={DOUYIN_SHOTS[0].duration} name={DOUYIN_SHOTS[0].label}>
        <ShotVersusSlam vertical />
      </Sequence>

      <Sequence from={DOUYIN_SHOTS[1].from} durationInFrames={DOUYIN_SHOTS[1].duration} name={DOUYIN_SHOTS[1].label}>
        <ShotPairDecks pairIndex={0} />
      </Sequence>

      <Sequence from={DOUYIN_SHOTS[2].from} durationInFrames={DOUYIN_SHOTS[2].duration} name={DOUYIN_SHOTS[2].label}>
        <ShotPairDecks pairIndex={1} />
      </Sequence>

      <Sequence from={DOUYIN_SHOTS[3].from} durationInFrames={DOUYIN_SHOTS[3].duration} name={DOUYIN_SHOTS[3].label}>
        <ShotPairDecks pairIndex={2} />
      </Sequence>

      <Sequence from={DOUYIN_SHOTS[4].from} durationInFrames={DOUYIN_SHOTS[4].duration} name={DOUYIN_SHOTS[4].label}>
        <ShotSpotlightFx vertical />
      </Sequence>

      <Sequence from={DOUYIN_SHOTS[5].from} durationInFrames={DOUYIN_SHOTS[5].duration} name={DOUYIN_SHOTS[5].label}>
        <ShotLiveStudio vertical />
      </Sequence>

      <Sequence from={DOUYIN_SHOTS[6].from} durationInFrames={DOUYIN_SHOTS[6].duration} name={DOUYIN_SHOTS[6].label}>
        <ShotOutroLaunch vertical />
      </Sequence>

      {/* Two optical FlashCuts >=16 beats apart (max 3 impacts total per R4) */}
      {[DOUYIN_SHOTS[4].from, DOUYIN_SHOTS[6].from].map((at) => (
        <Sequence key={`dfc-${at}`} from={at - 3} durationInFrames={10}>
          <FlashCut duration={10} />
        </Sequence>
      ))}

      <AudioRack bgmEnabled={bgm} totalFrames={DOUYIN_TOTAL} events={DOUYIN_SFX} />
    </AbsoluteFill>
  );
};
