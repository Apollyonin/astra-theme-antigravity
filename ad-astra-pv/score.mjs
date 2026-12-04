// score.mjs — AI-synthesized NASA-Punk / Dieter Rams cassette-futurism score + SFX
// Mode: D Dorian / open quartal aerospace voicings (no Am-F-C-G 4/4 EDM)
// Synced 1:1 to timeline.js (BPM 120, DUR 32.0s, DROPS [b(32)])

import { DUR, BPM, BEAT, b, CUES, DROPS } from './timeline.js';
export { DUR };

export default function score(S) {
  S.tempo(BPM);
  S.space({ room: 0.42, damp: 0.48, width: 0.8 });

  const drums = S.bus('drums', { gain: 0.82 });
  const bass  = S.bus('bass',  { gain: 0.62, duck: 0.48, duckRelease: 0.14 });
  const music = S.bus('music', { gain: 0.56, reverb: 0.28, delay: 0.16, delayTime: BEAT * 0.75, highpass: 165, duck: 0.38, duckRelease: 0.18, wow: 0.12 });
  const sfx   = S.bus('sfx',   { gain: 0.78, reverb: 0.16 });

  // Subtle warm analog tape bed (stopped cleanly for the breath window b(31)..b(32))
  music.add(S.ambience(b(30.8), { kind: 'tape', amount: 0.14 }), 0, { gain: 0.35 });
  music.add(S.ambience(DUR - b(32) - 0.5, { kind: 'tape', amount: 0.14 }), b(32), { gain: 0.35 });

  // 4-bar harmonic progression in D Dorian (quartal & suspended aerospace voicings)
  // Bars 0..15 (16 bars total = 64 beats = 32s)
  const prog = [
    { root: 'D2', pad: S.chord('D3', 'quartal'),   lead: ['D4', 'A4', 'G4', 'E4'] }, // Bar A
    { root: 'C2', pad: S.chord('C3', 'sus2'),      lead: ['C4', 'G4', 'F4', 'D4'] }, // Bar B
    { root: 'F2', pad: S.chord('F3', 'maj7'),      lead: ['F4', 'C5', 'A4', 'G4'] }, // Bar C
    { root: 'G2', pad: S.chord('G3', 'quartal'),   lead: ['G4', 'D5', 'C5', 'A4'] }, // Bar D
  ];

  const dropBeat = 32; // 16.0s

  for (let bar = 0; bar < 16; bar++) {
    const t0 = S.bar(bar);
    const beat0 = bar * 4;
    const h = prog[bar % 4];

    // Strict silence breath on beats 31.0 .. 31.99 before the 16.0s Shatter Drop!
    const isBreathBar = bar === 7; // beats 28..31
    const isFinaleHold = bar === 15; // beats 60..63

    // Pad / Harmony layer (cut before beat 31 in breath bar)
    if (bar < 14) {
      const padDur = isBreathBar ? b(2.8) : b(3.85);
      const cutoff = bar < 2 ? 950 : bar < 8 ? 1650 : 2300;
      music.add(S.pad(h.pad, padDur, { cutoff, voices: 4, cents: 11, attack: 0.18, release: 0.45 }), t0, { gain: bar < 2 ? 0.55 : 0.72 });
    } else if (bar === 14) {
      // Final resolving D add9 chord ringing smoothly into the hold
      music.add(S.pad(S.chord('D3', 'add9'), b(6.5), { cutoff: 1400, voices: 5, attack: 0.2, release: 1.4 }), t0, { gain: 0.75 });
    }

    // Bass pulse (enters at bar 2, peaks after Shatter at bar 8..13, tapers at bar 14)
    if (bar >= 2 && bar <= 13) {
      const steps = bar < 8 ? [0, 1.5, 2.5] : [0, 0.75, 1.5, 2.5, 3.25];
      for (const st of steps) {
        if (isBreathBar && st >= 2.5) continue; // Keep last half-beat + beat 31 clean for breath
        const bt = t0 + b(st);
        bass.add(S.bass(h.root, b(0.45), { wave: 'saw', cutoff: bar >= 8 ? 720 : 480, sub: 0.45, drive: 0.2 }), bt, { gain: 0.78 });
        bass.add(S.sub(h.root, b(0.42), { harm: 0.22 }), bt, { gain: 0.55 });
      }
    } else if (bar === 14) {
      bass.add(S.sub('D2', b(4.0), { harm: 0.18 }), t0, { gain: 0.65 });
    }

    // Drums: Dry mechanical half-time + precision rim/hat ticks (no 4/4 club beat)
    if (bar >= 1 && bar <= 13) {
      const kickPos = bar >= 8 ? [0, 1.5, 2.75] : [0, 2.5];
      for (const kp of kickPos) {
        if (isBreathBar && kp >= 2.5) continue;
        const kt = t0 + b(kp);
        drums.add(S.kick({ tone: 46, start: 140, decay: 0.34, click: 0.45, drive: 0.25 }), kt, { gain: bar >= 8 ? 0.92 : 0.72 });
        S.duck(kt, 0.55);
      }

      // Half-time crisp rimshot on beat 2 (or 2 + 3.5)
      if (!isBreathBar && bar >= 2) {
        drums.add(S.rim({ tone: 1.15, decay: 0.05 }), t0 + b(2), { gain: 0.62, pan: -0.15 });
      }

      // Precision 8th/16th mechanical hats
      const hatGrid = bar >= 8 ? [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] : [0.5, 1.5, 2.5, 3.5];
      for (const hp of hatGrid) {
        if (isBreathBar && hp >= 2.5) continue;
        drums.add(S.hat({ decay: 0.03 }), t0 + b(hp), { gain: bar >= 8 ? 0.38 : 0.26, pan: (hp % 1) ? 0.25 : -0.2 });
      }
    }

    // Rhine 4-note Pluck / Mallet Motif
    if (bar >= 2 && bar <= 13) {
      const notes = h.lead;
      notes.forEach((nt, ni) => {
        const pt = t0 + b(ni * 0.75);
        if (isBreathBar && ni >= 3) return;
        if (bar >= 10 && bar <= 13) {
          // Track B Blueprint section: crystalline vibes/wood mallet arpeggio
          music.add(S.mallet(nt, b(0.9), { material: 'vibes', bright: 0.55, seed: 200 + bar * 4 + ni }), pt, { gain: 0.58, pan: (ni - 1.5) * 0.22 });
        } else {
          // Karplus-Strong clean pluck
          music.add(S.pluck(nt, b(0.85), { bright: 0.48, damp: 0.35 }), pt, { gain: 0.54, pan: (ni - 1.5) * 0.2 });
        }
      });
    }

    // Shatter section (bars 8..9): Airy vox chord bloom on Polarity Inversion
    if (bar === 8) {
      music.add(S.vox(['D4', 'A4', 'E5'], b(7.5), { vowel: 'a', voices: 3, attack: 0.35, release: 0.9, breath: 0.08 }), t0, { gain: 0.52 });
    }

    // Final Resolve bell & clean 4-note motif echo
    if (bar === 14) {
      music.add(S.bell('D5', b(3.5), { ratio: 3.0, index: 2.5 }), t0, { gain: 0.45 });
      music.add(S.pluck('A4', b(1.5), { bright: 0.4 }), t0 + b(1), { gain: 0.42 });
      music.add(S.pluck('E4', b(2.0), { bright: 0.35 }), t0 + b(2), { gain: 0.38 });
    }
    if (isFinaleHold) {
      // Quiet resolution only — no abrupt cut at 32.0s
      music.add(S.bell('D4', b(2.5), { ratio: 2.0, index: 1.5 }), t0, { gain: 0.22 });
    }
  }

  // Tight pre-drop breath riser ending cleanly 0.2s BEFORE dropBeat so last half-beat breathes
  sfx.add(S.riser(b(2.2), { from: 180, to: 2600, noise: 0.45 }), b(dropBeat - 2.6), { gain: 0.42 });

  // Event-locked SFX directly from timeline.js CUES
  for (const c of CUES) {
    if (c.sfx === 'tick') {
      sfx.add(S.tick({ tone: 1.1 }), c.t, { gain: 0.45, pan: Math.sin(c.t * 5) * 0.35 });
    } else if (c.sfx === 'click') {
      sfx.add(S.click({ tone: 1.05 }), c.t, { gain: 0.65 });
    } else if (c.sfx === 'whoosh') {
      sfx.add(S.whoosh(0.55, { from: 320, to: 3800, peak: 0.7 }), c.t - 0.55 * 0.7, { gain: 0.62 });
    } else if (c.sfx === 'impact') {
      sfx.add(S.impact({ size: 1.05 }), c.t, { gain: 0.95 });
      sfx.add(S.boom({ size: 1.0 }), c.t, { gain: 0.75 });
      S.duck(c.t, 0.75);
    } else if (c.sfx === 'shimmer') {
      sfx.add(S.shimmer(1.8, { root: 'D5', count: 7 }), c.t, { gain: 0.36 });
    }
  }
}
