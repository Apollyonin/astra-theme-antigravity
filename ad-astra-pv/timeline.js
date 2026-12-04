// timeline.js — Single source of truth for picture (index.html) and sound (score.mjs).
// BPM = 120 => 1 beat = 0.5s, 1 bar (4 beats) = 2.0s.
// 16 bars = 64 beats = 32.0s (within user-confirmed 30s ±3s).

export const BPM = 120;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;

/** Convert beat index to seconds */
export const b = n => n * BEAT;

/** Start a transition early so the new scene reveals exactly on `hit` */
export const revealOn = (hit, dur, reveal = 0) => hit - reveal * dur;

export const DUR = b(64); // 32.0s

export const SHOTS = [
  { id: 'hook',     t0: b(0),  t1: b(8) },   // 0.0–4.0s: T-03 -> LIFTOFF boot + Rhine ∞ reticle
  { id: 'trackA',   t0: b(8),  t1: b(20) },  // 4.0–10.0s: Dir A Swiss Editorial + Track A Lunar White
  { id: 'phases',   t0: b(20), t1: b(32) },  // 10.0–16.0s: RL-03 -> RL-04 -> 4-Phase Matrix -> Breath
  { id: 'shatter',  t0: b(32), t1: b(40) },  // 16.0–20.0s: Signature Polarity Shatter (Lunar <-> Starfield)
  { id: 'trackB',   t0: b(40), t1: b(48) },  // 20.0–24.0s: Dir B Blueprint + Track B Studio + Detail A
  { id: 'security', t0: b(48), t1: b(56) },  // 24.0–28.0s: Dir B Exploded Stack + Darkroom CLI
  { id: 'resolve',  t0: b(56), t1: b(64) },  // 28.0–32.0s: Unified Finale + 3s Hold
];

export const CUES = [
  // Hook boot ticks & liftoff
  { t: b(0.5), sfx: 'tick' },
  { t: b(1.5), sfx: 'tick' },
  { t: b(2.5), sfx: 'tick' },
  { t: b(4),   sfx: 'click' },
  // Wipe into Track A
  { t: b(8),   sfx: 'whoosh' },
  // Track A callout detents
  { t: b(10),  sfx: 'click' },
  { t: b(13),  sfx: 'click' },
  { t: b(16),  sfx: 'click' },
  // Phases switches
  { t: b(20),  sfx: 'whoosh' },
  { t: b(24),  sfx: 'click' },
  { t: b(27),  sfx: 'tick' },
  { t: b(27.5), sfx: 'tick' },
  { t: b(28),  sfx: 'tick' },
  { t: b(28.5), sfx: 'tick' },
  // Signature Polarity Shatter Drop
  { t: b(32),  sfx: 'impact' },
  // Wipe into Track B Blueprint
  { t: b(40),  sfx: 'whoosh' },
  { t: b(44),  sfx: 'click' },
  // Security exploded stack detents
  { t: b(48),  sfx: 'click' },
  { t: b(49),  sfx: 'tick' },
  { t: b(50),  sfx: 'tick' },
  { t: b(51),  sfx: 'click' },
  // Finale lockup
  { t: b(56),  sfx: 'shimmer' },
];

// Deliberate hold on final end-card (beats 58–64 = 29.0s–32.0s)
export const HOLDS = [[b(58), DUR]];

// Big drop at beat 32 (16.0s) — Polarity shatter into Starfield Void
export const DROPS = [b(32)];
