import React from 'react';
import { Audio, Sequence, staticFile } from 'remotion';
import { BILI_SHOTS, DOUYIN_SHOTS } from './timeline';

export const OUTPUT_AUDIO_OFFSET_F = 1.28;

// Measured 30fps peak sample times via ffmpeg waveform scan
export const PEAK_F: Record<string, number> = {
  'audio/sfx/fs-877978.mp3': 9.3,   // Whoosh Fast Pass-By
  'audio/sfx/fs-802119.mp3': 7.23,  // White-noise whoosh
  'audio/sfx/fs-511593.mp3': 17.36, // Fast whoosh
  'audio/sfx/fs-879272.mp3': 0.29,  // Low 49Hz thud
  'audio/sfx/fs-794196.mp3': 0.42,  // Bass sub impact
  'audio/sfx/fs-748236.mp3': 27.36, // Cinematic riser hit 078
  'audio/sfx/fs-511874.mp3': 31.61, // Cinematic riser hit 031
  'audio/sfx/fs-878599.mp3': 11.67, // Synth power-up riser
  'audio/sfx/fs-657945.mp3': 6.2,   // Sci-Fi inspect chime
  'audio/sfx/fs-702805.mp3': 2.51,  // Futuristic UI notif
  'audio/sfx/fs-253168.mp3': 1.35,  // Crisp UI click A
  'audio/sfx/fs-546974.mp3': 3.22,  // Crisp UI click B
  'audio/sfx/fs-876011.mp3': 0.36,  // Starry sparkle A
  'audio/sfx/fs-876012.mp3': 0.33,  // Starry sparkle B
};

export const sfxFrom = (targetPeakF: number, src: string): number =>
  Math.max(0, Math.round(targetPeakF - (PEAK_F[src] ?? 0) - OUTPUT_AUDIO_OFFSET_F));

export type SfxEvent = { from: number; src: string; volume: number; label: string };

const S1 = BILI_SHOTS[1].from; // 115 versus-slam
const S2 = BILI_SHOTS[2].from; // 220 boot-matrix
const S3 = BILI_SHOTS[3].from; // 400 spotlight
const S4 = BILI_SHOTS[4].from; // 535 bento
const S5 = BILI_SHOTS[5].from; // 645 studio
const S6 = BILI_SHOTS[6].from; // 750 outro

export const BILI_SFX: SfxEvent[] = [
  // Shot 1: Orbit expand + crimson marker wipe
  { from: sfxFrom(10, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.34, label: 'Orbit expand' },
  { from: sfxFrom(44, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.38, label: 'Marker wipe' },
  { from: sfxFrom(56, 'audio/sfx/fs-657945.mp3'), src: 'audio/sfx/fs-657945.mp3', volume: 0.28, label: 'Title chime' },

  // Shot 2: Versus slam rush + f28 impact
  { from: sfxFrom(S1 + 19, 'audio/sfx/fs-511593.mp3'), src: 'audio/sfx/fs-511593.mp3', volume: 0.4, label: 'Slam rush' },
  { from: sfxFrom(S1 + 28, 'audio/sfx/fs-794196.mp3'), src: 'audio/sfx/fs-794196.mp3', volume: 0.56, label: 'VS impact boom' },
  { from: sfxFrom(S1 + 52, 'audio/sfx/fs-702805.mp3'), src: 'audio/sfx/fs-702805.mp3', volume: 0.28, label: 'Verdict badge' },

  // Shot 3: 6-style boot matrix cut & pulse
  { from: sfxFrom(S2 + 3, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.32, label: 'Matrix cut' },
  { from: sfxFrom(S2 + 24, 'audio/sfx/fs-253168.mp3'), src: 'audio/sfx/fs-253168.mp3', volume: 0.24, label: 'Grid lock click' },
  { from: sfxFrom(S2 + 96, 'audio/sfx/fs-657945.mp3'), src: 'audio/sfx/fs-657945.mp3', volume: 0.3, label: 'Boot crests complete' },

  // Shot 4: Spotlight lock + beam + reseat thud
  { from: sfxFrom(S3 + 4, 'audio/sfx/fs-253168.mp3'), src: 'audio/sfx/fs-253168.mp3', volume: 0.26, label: 'Lamp switch' },
  { from: sfxFrom(S3 + 34, 'audio/sfx/fs-878599.mp3'), src: 'audio/sfx/fs-878599.mp3', volume: 0.32, label: 'Target lock push' },
  { from: sfxFrom(S3 + 64, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.3, label: 'Outline beam' },
  { from: sfxFrom(S3 + 114, 'audio/sfx/fs-879272.mp3'), src: 'audio/sfx/fs-879272.mp3', volume: 0.42, label: 'Card reseat thud' },

  // Shot 5: Bento wall sequential light-up (alternating clicks, <=3 spaced)
  { from: sfxFrom(S4 + 18, 'audio/sfx/fs-546974.mp3'), src: 'audio/sfx/fs-546974.mp3', volume: 0.26, label: 'Bento cell 1' },
  { from: sfxFrom(S4 + 38, 'audio/sfx/fs-253168.mp3'), src: 'audio/sfx/fs-253168.mp3', volume: 0.26, label: 'Bento cell 3' },
  { from: sfxFrom(S4 + 58, 'audio/sfx/fs-702805.mp3'), src: 'audio/sfx/fs-702805.mp3', volume: 0.28, label: 'Bento wall lit' },

  // Shot 6: Live Studio deck
  { from: sfxFrom(S5 + 4, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.32, label: 'Studio cut' },
  { from: sfxFrom(S5 + 32, 'audio/sfx/fs-546974.mp3'), src: 'audio/sfx/fs-546974.mp3', volume: 0.26, label: 'Sync switch' },
  { from: sfxFrom(S5 + 62, 'audio/sfx/fs-748236.mp3'), src: 'audio/sfx/fs-748236.mp3', volume: 0.36, label: 'Pre-outro riser' },

  // Shot 7: Outro triad (riser -> impact -> sparkle)
  { from: sfxFrom(S6 + 8, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.34, label: 'Group photo fly' },
  { from: sfxFrom(S6 + 44, 'audio/sfx/fs-794196.mp3'), src: 'audio/sfx/fs-794196.mp3', volume: 0.45, label: 'Letterpress stamp' },
  { from: sfxFrom(S6 + 52, 'audio/sfx/fs-876011.mp3'), src: 'audio/sfx/fs-876011.mp3', volume: 0.28, label: 'Gold sparkle' },
];

const D1 = DOUYIN_SHOTS[1].from; // 90 pair 1/2
const D2 = DOUYIN_SHOTS[2].from; // 200 pair 3/4
const D3 = DOUYIN_SHOTS[3].from; // 310 pair 5/6
const D4 = DOUYIN_SHOTS[4].from; // 420 spotlight
const D5 = DOUYIN_SHOTS[5].from; // 570 studio + bento
const D6 = DOUYIN_SHOTS[6].from; // 740 outro

export const DOUYIN_SFX: SfxEvent[] = [
  // Shot 1: Vertical hook slam
  { from: sfxFrom(14, 'audio/sfx/fs-511593.mp3'), src: 'audio/sfx/fs-511593.mp3', volume: 0.38, label: 'Hook rush' },
  { from: sfxFrom(22, 'audio/sfx/fs-794196.mp3'), src: 'audio/sfx/fs-794196.mp3', volume: 0.54, label: 'Hook VS slam' },
  { from: sfxFrom(42, 'audio/sfx/fs-702805.mp3'), src: 'audio/sfx/fs-702805.mp3', volume: 0.28, label: 'Specs pill' },

  // Shots 2-4: Pairs 1/2, 3/4, 5/6
  { from: sfxFrom(D1 + 4, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.32, label: 'Pair 1/2 sweep' },
  { from: sfxFrom(D1 + 58, 'audio/sfx/fs-657945.mp3'), src: 'audio/sfx/fs-657945.mp3', volume: 0.26, label: 'Pair 1/2 crest' },
  { from: sfxFrom(D2 + 4, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.32, label: 'Pair 3/4 sweep' },
  { from: sfxFrom(D2 + 58, 'audio/sfx/fs-253168.mp3'), src: 'audio/sfx/fs-253168.mp3', volume: 0.25, label: 'Pair 3/4 crest' },
  { from: sfxFrom(D3 + 4, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.32, label: 'Pair 5/6 sweep' },
  { from: sfxFrom(D3 + 58, 'audio/sfx/fs-546974.mp3'), src: 'audio/sfx/fs-546974.mp3', volume: 0.25, label: 'Pair 5/6 crest' },

  // Shot 5: Spotlight Hero
  { from: sfxFrom(D4 + 4, 'audio/sfx/fs-253168.mp3'), src: 'audio/sfx/fs-253168.mp3', volume: 0.26, label: 'Lamp snap' },
  { from: sfxFrom(D4 + 34, 'audio/sfx/fs-878599.mp3'), src: 'audio/sfx/fs-878599.mp3', volume: 0.34, label: 'Hero zoom' },
  { from: sfxFrom(D4 + 66, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.3, label: 'Shockwave sweep' },
  { from: sfxFrom(D4 + 124, 'audio/sfx/fs-879272.mp3'), src: 'audio/sfx/fs-879272.mp3', volume: 0.42, label: 'Hero reseat' },

  // Shot 6: Track B Studio + 4-tile bento
  { from: sfxFrom(D5 + 4, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.32, label: 'Studio sweep' },
  { from: sfxFrom(D5 + 28, 'audio/sfx/fs-546974.mp3'), src: 'audio/sfx/fs-546974.mp3', volume: 0.26, label: 'Tile chime A' },
  { from: sfxFrom(D5 + 52, 'audio/sfx/fs-253168.mp3'), src: 'audio/sfx/fs-253168.mp3', volume: 0.26, label: 'Tile chime B' },
  { from: sfxFrom(D5 + 132, 'audio/sfx/fs-511874.mp3'), src: 'audio/sfx/fs-511874.mp3', volume: 0.36, label: 'Outro riser' },

  // Shot 7: Vertical Outro triad
  { from: sfxFrom(D6 + 10, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.34, label: 'Collage fly' },
  { from: sfxFrom(D6 + 44, 'audio/sfx/fs-794196.mp3'), src: 'audio/sfx/fs-794196.mp3', volume: 0.44, label: 'Wordmark impact' },
  { from: sfxFrom(D6 + 52, 'audio/sfx/fs-876012.mp3'), src: 'audio/sfx/fs-876012.mp3', volume: 0.28, label: 'Gold shimmer' },
];

export const AudioRack: React.FC<{
  bgmEnabled: boolean;
  totalFrames: number;
  events: SfxEvent[];
}> = ({ bgmEnabled, totalFrames, events }) => (
  <>
    {bgmEnabled && (
      <Sequence from={0} durationInFrames={totalFrames}>
        <Audio
          src={staticFile('audio/bgm/bgm-tech-house.mp3')}
          volume={(f) => {
            const fadeIn = Math.min(1, f / 18);
            const fadeOut = Math.min(1, Math.max(0, (totalFrames - f) / 28));
            return 0.26 * fadeIn * fadeOut;
          }}
        />
      </Sequence>
    )}
    {events.map((ev, idx) => (
      <Sequence key={`${ev.from}-${idx}`} from={ev.from} durationInFrames={80}>
        <Audio src={staticFile(ev.src)} volume={ev.volume} />
      </Sequence>
    ))}
  </>
);
