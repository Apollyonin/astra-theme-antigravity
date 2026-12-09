import React from 'react';
import { Audio, Sequence, staticFile } from 'remotion';
import { BEAT_F, BILI_SHOTS, DOUYIN_SHOTS } from './timeline';
import { BILI_V2_SHOTS, DOUYIN_V2_SHOTS } from './timelineV2';

// Remotion Chromium mux pipeline empirical compensation
export const OUTPUT_AUDIO_OFFSET_F = 1.28;

// Exact 30fps peak frame values verified from public/audio/sfx/audio-manifest.json (energy_peak_seconds * 30)
export const PEAK_F: Record<string, number> = {
  'audio/sfx/fs-877978.mp3': 8.85,  // Whoosh Fast Pass-By (-2.46 dBFS)
  'audio/sfx/fs-802119.mp3': 15.15, // White-noise whoosh (-0.14 dBFS)
  'audio/sfx/fs-748236.mp3': 28.05, // Cinematic Riser Hit 078 (-0.09 dBFS)
  'audio/sfx/fs-511874.mp3': 31.95, // Cinematic Riser Hit 031 (-0.17 dBFS)
  'audio/sfx/fs-879272.mp3': 0.45,  // Low 49Hz thud (-2.10 dBFS)
  'audio/sfx/fs-794196.mp3': 0.45,  // Bass sub impact (-0.27 dBFS)
  'audio/sfx/fs-278204.mp3': 1.05,  // Tactile Switch Flip #2 (-0.95 dBFS)
  'audio/sfx/fs-778444.mp3': 16.35, // Mechanical Metallic Click (-1.64 dBFS)
  'audio/sfx/fs-270435.mp3': 2.55,  // Canon 5D Shutter Click (+0.05 dBFS)
  'audio/sfx/fs-337231.mp3': 1.35,  // Pentax ME Shutter (-2.70 dBFS)
  'audio/sfx/fs-546974.mp3': 0.45,  // Crisp Mechanical Click (-1.09 dBFS)
  'audio/sfx/fs-333696.mp3': 1.35,  // Acoustic Thin Bell Ding (-0.44 dBFS)
};

export const sfxFrom = (targetPeakF: number, src: string): number =>
  Math.max(0, Math.round(targetPeakF - (PEAK_F[src] ?? 0) - OUTPUT_AUDIO_OFFSET_F));

export type SfxEvent = { from: number; src: string; volume: number; label: string };

const S1 = BILI_SHOTS[1].from;
const S2 = BILI_SHOTS[2].from;
const S3 = BILI_SHOTS[3].from;
const S4 = BILI_SHOTS[4].from;
const S5 = BILI_SHOTS[5].from;
const S6 = BILI_SHOTS[6].from;

export const BILI_SFX: SfxEvent[] = [
  // Shot 1: Orbit expand + marker wipe + bell chime
  { from: sfxFrom(BEAT_F(1), 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.48, label: 'Orbit expand' },
  { from: sfxFrom(44, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.52, label: 'Marker wipe' },
  { from: sfxFrom(56, 'audio/sfx/fs-333696.mp3'), src: 'audio/sfx/fs-333696.mp3', volume: 0.46, label: 'Title ding' },

  // Shot 2: Versus slam rush + f28 impact + shutter lock
  { from: sfxFrom(S1 + 21, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.5, label: 'Slam rush' },
  { from: sfxFrom(S1 + 28, 'audio/sfx/fs-794196.mp3'), src: 'audio/sfx/fs-794196.mp3', volume: 0.65, label: 'VS impact boom' },
  { from: sfxFrom(S1 + 52, 'audio/sfx/fs-278204.mp3'), src: 'audio/sfx/fs-278204.mp3', volume: 0.46, label: 'Verdict switch' },

  // Shot 3: 6-style boot matrix shutters + resonance
  { from: sfxFrom(S2 + 4, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.44, label: 'Matrix cut' },
  { from: sfxFrom(S2 + 18, 'audio/sfx/fs-270435.mp3'), src: 'audio/sfx/fs-270435.mp3', volume: 0.44, label: 'Grid lock shutter' },
  { from: sfxFrom(S2 + 94, 'audio/sfx/fs-333696.mp3'), src: 'audio/sfx/fs-333696.mp3', volume: 0.42, label: 'Crests hold chime' },

  // Shot 4: Spotlight lamp switch + push + beam + reseat thud
  { from: sfxFrom(S3 + 4, 'audio/sfx/fs-278204.mp3'), src: 'audio/sfx/fs-278204.mp3', volume: 0.46, label: 'Lamp switch' },
  { from: sfxFrom(S3 + 34, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.5, label: 'Target lock push' },
  { from: sfxFrom(S3 + 64, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.44, label: 'Outline beam' },
  { from: sfxFrom(S3 + 114, 'audio/sfx/fs-879272.mp3'), src: 'audio/sfx/fs-879272.mp3', volume: 0.58, label: 'Card reseat thud' },

  // Shot 5: Bento wall sequential shutters (alternating physical shutters)
  { from: sfxFrom(S4 + 14, 'audio/sfx/fs-337231.mp3'), src: 'audio/sfx/fs-337231.mp3', volume: 0.46, label: 'Bento shutter A' },
  { from: sfxFrom(S4 + 32, 'audio/sfx/fs-546974.mp3'), src: 'audio/sfx/fs-546974.mp3', volume: 0.46, label: 'Bento click B' },
  { from: sfxFrom(S4 + 54, 'audio/sfx/fs-270435.mp3'), src: 'audio/sfx/fs-270435.mp3', volume: 0.46, label: 'Bento shutter C' },

  // Shot 6: Live Studio deck -> Pre-outro riser
  { from: sfxFrom(S5 + 4, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.45, label: 'Studio cut' },
  { from: sfxFrom(S5 + 32, 'audio/sfx/fs-778444.mp3'), src: 'audio/sfx/fs-778444.mp3', volume: 0.45, label: 'Studio toggle switch' },
  { from: sfxFrom(S5 + 78, 'audio/sfx/fs-748236.mp3'), src: 'audio/sfx/fs-748236.mp3', volume: 0.54, label: 'Pre-outro riser' },

  // Shot 7: Outro triad (whoosh -> impact -> acoustic bell shimmer)
  { from: sfxFrom(S6 + 8, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.46, label: 'Group photo fly' },
  { from: sfxFrom(S6 + 38, 'audio/sfx/fs-794196.mp3'), src: 'audio/sfx/fs-794196.mp3', volume: 0.6, label: 'Wordmark press boom' },
  { from: sfxFrom(S6 + 48, 'audio/sfx/fs-333696.mp3'), src: 'audio/sfx/fs-333696.mp3', volume: 0.52, label: 'Outro bell resonance' },
];

const D1 = DOUYIN_SHOTS[1].from;
const D2 = DOUYIN_SHOTS[2].from;
const D3 = DOUYIN_SHOTS[3].from;
const D4 = DOUYIN_SHOTS[4].from;
const D5 = DOUYIN_SHOTS[5].from;
const D6 = DOUYIN_SHOTS[6].from;

export const DOUYIN_SFX: SfxEvent[] = [
  // Shot 1: Vertical hook rush + impact
  { from: sfxFrom(14, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.5, label: 'Hook rush' },
  { from: sfxFrom(22, 'audio/sfx/fs-794196.mp3'), src: 'audio/sfx/fs-794196.mp3', volume: 0.65, label: 'Hook VS slam' },
  { from: sfxFrom(42, 'audio/sfx/fs-278204.mp3'), src: 'audio/sfx/fs-278204.mp3', volume: 0.46, label: 'Specs switch' },

  // Shots 2-4: Pairs 1/2, 3/4, 5/6
  { from: sfxFrom(D1 + 16, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.46, label: 'Pair 1/2 sweep' },
  { from: sfxFrom(D1 + 58, 'audio/sfx/fs-270435.mp3'), src: 'audio/sfx/fs-270435.mp3', volume: 0.44, label: 'Pair 1/2 shutter' },
  { from: sfxFrom(D2 + 12, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.46, label: 'Pair 3/4 sweep' },
  { from: sfxFrom(D2 + 58, 'audio/sfx/fs-337231.mp3'), src: 'audio/sfx/fs-337231.mp3', volume: 0.46, label: 'Pair 3/4 shutter' },
  { from: sfxFrom(D3 + 16, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.46, label: 'Pair 5/6 sweep' },
  { from: sfxFrom(D3 + 58, 'audio/sfx/fs-546974.mp3'), src: 'audio/sfx/fs-546974.mp3', volume: 0.46, label: 'Pair 5/6 click' },

  // Shot 5: Spotlight Hero
  { from: sfxFrom(D4 + 4, 'audio/sfx/fs-278204.mp3'), src: 'audio/sfx/fs-278204.mp3', volume: 0.46, label: 'Lamp snap' },
  { from: sfxFrom(D4 + 34, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.5, label: 'Hero lock' },
  { from: sfxFrom(D4 + 72, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.44, label: 'Shockwave sweep' },
  { from: sfxFrom(D4 + 128, 'audio/sfx/fs-879272.mp3'), src: 'audio/sfx/fs-879272.mp3', volume: 0.56, label: 'Hero reseat' },

  // Shot 6: Track B Studio + 4-tile bento
  { from: sfxFrom(D5 + 10, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.46, label: 'Studio sweep' },
  { from: sfxFrom(D5 + 26, 'audio/sfx/fs-546974.mp3'), src: 'audio/sfx/fs-546974.mp3', volume: 0.46, label: 'Tile shutter A' },
  { from: sfxFrom(D5 + 48, 'audio/sfx/fs-270435.mp3'), src: 'audio/sfx/fs-270435.mp3', volume: 0.46, label: 'Tile shutter B' },
  { from: sfxFrom(D5 + 130, 'audio/sfx/fs-511874.mp3'), src: 'audio/sfx/fs-511874.mp3', volume: 0.54, label: 'Outro riser' },

  // Shot 7: Vertical Outro triad
  { from: sfxFrom(D6 + 10, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.46, label: 'Collage fly' },
  { from: sfxFrom(D6 + 38, 'audio/sfx/fs-794196.mp3'), src: 'audio/sfx/fs-794196.mp3', volume: 0.6, label: 'Wordmark impact' },
  { from: sfxFrom(D6 + 48, 'audio/sfx/fs-333696.mp3'), src: 'audio/sfx/fs-333696.mp3', volume: 0.52, label: 'Outro bell chime' },
];

export const BILI_V2_SFX: SfxEvent[] = [
  { from: sfxFrom(10, 'audio/sfx/fs-802119.mp3'), src: 'audio/sfx/fs-802119.mp3', volume: 0.48, label: 'Hero open sweep' },
  { from: sfxFrom(22, 'audio/sfx/fs-333696.mp3'), src: 'audio/sfx/fs-333696.mp3', volume: 0.44, label: 'Hero bell chime' },
  { from: sfxFrom(BILI_V2_SHOTS[1].from + 4, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.48, label: 'Focus 1 cut' },
  { from: sfxFrom(BILI_V2_SHOTS[1].from + 20, 'audio/sfx/fs-278204.mp3'), src: 'audio/sfx/fs-278204.mp3', volume: 0.46, label: 'Zoom lens lock' },
  { from: sfxFrom(BILI_V2_SHOTS[2].from + 4, 'audio/sfx/fs-270435.mp3'), src: 'audio/sfx/fs-270435.mp3', volume: 0.46, label: 'DP Matrix shutter' },
  { from: sfxFrom(BILI_V2_SHOTS[2].from + 42, 'audio/sfx/fs-546974.mp3'), src: 'audio/sfx/fs-546974.mp3', volume: 0.44, label: 'Matrix click' },
  { from: sfxFrom(BILI_V2_SHOTS[3].from, 'audio/sfx/fs-794196.mp3'), src: 'audio/sfx/fs-794196.mp3', volume: 0.62, label: 'Focus 2 Prism impact' },
  { from: sfxFrom(BILI_V2_SHOTS[4].from + 4, 'audio/sfx/fs-337231.mp3'), src: 'audio/sfx/fs-337231.mp3', volume: 0.46, label: 'Prism matrix shutter' },
  { from: sfxFrom(BILI_V2_SHOTS[5].from + 4, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.48, label: 'Dual split sweep' },
  { from: sfxFrom(BILI_V2_SHOTS[6].from - 24, 'audio/sfx/fs-748236.mp3'), src: 'audio/sfx/fs-748236.mp3', volume: 0.52, label: 'Outro riser' },
  { from: sfxFrom(BILI_V2_SHOTS[6].from + 2, 'audio/sfx/fs-794196.mp3'), src: 'audio/sfx/fs-794196.mp3', volume: 0.60, label: 'Outro boom' },
  { from: sfxFrom(BILI_V2_SHOTS[6].from + 14, 'audio/sfx/fs-333696.mp3'), src: 'audio/sfx/fs-333696.mp3', volume: 0.50, label: 'Outro chime' },
];

export const DOUYIN_V2_SFX: SfxEvent[] = [
  { from: sfxFrom(8, 'audio/sfx/fs-877978.mp3'), src: 'audio/sfx/fs-877978.mp3', volume: 0.48, label: 'DY Hook sweep' },
  { from: sfxFrom(DOUYIN_V2_SHOTS[1].from + 4, 'audio/sfx/fs-278204.mp3'), src: 'audio/sfx/fs-278204.mp3', volume: 0.48, label: 'DY Bottom zoom switch' },
  { from: sfxFrom(DOUYIN_V2_SHOTS[2].from + 4, 'audio/sfx/fs-270435.mp3'), src: 'audio/sfx/fs-270435.mp3', volume: 0.45, label: 'DY DP 1/2 shutter' },
  { from: sfxFrom(DOUYIN_V2_SHOTS[3].from + 4, 'audio/sfx/fs-546974.mp3'), src: 'audio/sfx/fs-546974.mp3', volume: 0.45, label: 'DY DP 3/4 click' },
  { from: sfxFrom(DOUYIN_V2_SHOTS[4].from + 4, 'audio/sfx/fs-337231.mp3'), src: 'audio/sfx/fs-337231.mp3', volume: 0.45, label: 'DY DP 5/6 shutter' },
  { from: sfxFrom(DOUYIN_V2_SHOTS[5].from, 'audio/sfx/fs-794196.mp3'), src: 'audio/sfx/fs-794196.mp3', volume: 0.62, label: 'DY Prism impact' },
  { from: sfxFrom(DOUYIN_V2_SHOTS[6].from + 4, 'audio/sfx/fs-270435.mp3'), src: 'audio/sfx/fs-270435.mp3', volume: 0.45, label: 'DY Prism 1/2 shutter' },
  { from: sfxFrom(DOUYIN_V2_SHOTS[7].from + 4, 'audio/sfx/fs-546974.mp3'), src: 'audio/sfx/fs-546974.mp3', volume: 0.45, label: 'DY Prism 3/4 click' },
  { from: sfxFrom(DOUYIN_V2_SHOTS[8].from + 4, 'audio/sfx/fs-337231.mp3'), src: 'audio/sfx/fs-337231.mp3', volume: 0.45, label: 'DY Prism 5/6 shutter' },
  { from: sfxFrom(DOUYIN_V2_SHOTS[9].from - 24, 'audio/sfx/fs-511874.mp3'), src: 'audio/sfx/fs-511874.mp3', volume: 0.52, label: 'DY Outro riser' },
  { from: sfxFrom(DOUYIN_V2_SHOTS[9].from + 2, 'audio/sfx/fs-794196.mp3'), src: 'audio/sfx/fs-794196.mp3', volume: 0.60, label: 'DY Outro boom' },
  { from: sfxFrom(DOUYIN_V2_SHOTS[9].from + 14, 'audio/sfx/fs-333696.mp3'), src: 'audio/sfx/fs-333696.mp3', volume: 0.50, label: 'DY Outro bell' },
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
          src={staticFile('audio/bgm/house-vibez.mp3')}
          volume={(f) => {
            const fadeIn = Math.min(1, f / 18);
            const fadeOut = Math.min(1, Math.max(0, (totalFrames - f) / 28));
            return 0.42 * fadeIn * fadeOut;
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
