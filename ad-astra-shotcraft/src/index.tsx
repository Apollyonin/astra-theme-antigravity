import React from 'react';
import { Composition, Still, registerRoot } from 'remotion';
import { BilibiliMain } from './BilibiliMain';
import { DouyinMain } from './DouyinMain';
import { BilibiliCover } from './covers/BilibiliCover';
import { DouyinCover } from './covers/DouyinCover';
import { BILI_TOTAL, DOUYIN_TOTAL, FPS } from './timeline';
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
  </>
);

registerRoot(Root);
