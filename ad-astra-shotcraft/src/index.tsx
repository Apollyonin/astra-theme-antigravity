import React from 'react';
import { Composition, Still, registerRoot } from 'remotion';
import { BilibiliMain } from './BilibiliMain';
import { DouyinMain } from './DouyinMain';
import { BilibiliCover } from './covers/BilibiliCover';
import { DouyinCover } from './covers/DouyinCover';
import { BILI_TOTAL, DOUYIN_TOTAL, FPS } from './timeline';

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
  </>
);

registerRoot(Root);
