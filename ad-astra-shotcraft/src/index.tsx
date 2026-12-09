import React from 'react';
import { Composition, Still, registerRoot } from 'remotion';
import { BilibiliMain } from './BilibiliMain';
import { BilibiliV2Main } from './BilibiliV2Main';
import { DouyinMain } from './DouyinMain';
import { DouyinV2Main } from './DouyinV2Main';
import { BilibiliCover } from './covers/BilibiliCover';
import { BilibiliCoverV2 } from './covers/BilibiliCoverV2';
import { DouyinCover } from './covers/DouyinCover';
import { DouyinCoverV2 } from './covers/DouyinCoverV2';
import { BILI_TOTAL, DOUYIN_TOTAL, FPS } from './timeline';
import { BILI_V2_TOTAL, DOUYIN_V2_TOTAL } from './timelineV2';
import {
  Xhs01Cover,
  Xhs02Pair12,
  Xhs03Pair34,
  Xhs04Pair56,
  Xhs05CrtFx,
  Xhs06StudioRepo,
} from './xhs/XhsCards';

const Root: React.FC = () => (
  <>
    <Composition
      id="BilibiliPromo"
      component={BilibiliMain}
      durationInFrames={BILI_TOTAL}
      fps={FPS}
      width={1920}
      height={1080}
      defaultProps={{ bgm: true }}
    />
    <Composition
      id="DouyinPromo"
      component={DouyinMain}
      durationInFrames={DOUYIN_TOTAL}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={{ bgm: true }}
    />
    <Still id="BilibiliCover" component={BilibiliCover} width={1920} height={1080} />
    <Still id="DouyinCover" component={DouyinCover} width={1080} height={1920} />
    <Still id="Xhs01Cover" component={Xhs01Cover} width={1242} height={1660} />
    <Still id="Xhs02Pair12" component={Xhs02Pair12} width={1242} height={1660} />
    <Still id="Xhs03Pair34" component={Xhs03Pair34} width={1242} height={1660} />
    <Still id="Xhs04Pair56" component={Xhs04Pair56} width={1242} height={1660} />
    <Still id="Xhs05CrtFx" component={Xhs05CrtFx} width={1242} height={1660} />
    <Still id="Xhs06StudioRepo" component={Xhs06StudioRepo} width={1242} height={1660} />
    <Composition
      id="BilibiliPromoV2"
      component={BilibiliV2Main}
      durationInFrames={BILI_V2_TOTAL}
      fps={FPS}
      width={1920}
      height={1080}
      defaultProps={{ bgm: true }}
    />
    <Composition
      id="DouyinPromoV2"
      component={DouyinV2Main}
      durationInFrames={DOUYIN_V2_TOTAL}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={{ bgm: true }}
    />
    <Still id="BilibiliCoverV2" component={BilibiliCoverV2} width={1920} height={1080} />
    <Still id="DouyinCoverV2" component={DouyinCoverV2} width={1080} height={1920} />
  </>
);

registerRoot(Root);
