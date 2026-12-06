# Independent QA Review Report — `BilibiliPromo` (16:9) & `DouyinPromo` (9:16)

**Verdict: `NEEDS FIXES`**

Both films (`out/bilibili-promo.mp4` 1920×1080 @ 30fps / 855f = 28.50s, `out/douyin-promo.mp4` 1080×1920 @ 30fps / 900f = 30.00s, plus `-nobgm` stems and both covers) show strong overall industrial aesthetic cohesion and clean rendering pipeline hygiene (exact frame counts, dual BGM/no-BGM deliverables, zero clipping). However, multiple **MUST-FIX** defects violate `final-review.md` and `aesthetic-rules.md` across product claim accuracy (`P3`), video playback/timing (`F3`, `B2`), `Q11` text legibility, Douyin safe-zone bounds, 3D annotation space (`C3`), and audio audibility/sync/provenance (`A1`, `A3`, `A6`, `A7`, `A9`, `R4`).

---

## 1. MUST-FIX Items

1. **[P3] Unverified / Contradictory Product Version & Performance Claims**
   - `AD ASTRA v4.2` vs repo `v1.0.0`, `4K 60FPS 硬件加速` / `60FPS CRT` vs `docs/DESIGN_SYSTEM.md` (`Canvas 30fps`).
2. **[F3 / B2 / Q] `ShotSpotlightFx.tsx` Misses Shockwave Peaks & Freezes Video Playback (Both Films)**
   - `fx_2.mp4` / `fx_4.mp4` (`90f` long, peaks `f11–16` & `f49–55`) dimmed until `f34`, freezes `f90..135` on Bilibili; swaps without `<Sequence>` at `f82` on Douyin.
3. **[C3 / Q11] `ShotSpotlightFx.tsx` Flat 2D Glass Overlay Note & 54px Sub-Threshold Line**
   - Annotation outside 3D perspective stage; `54px < 56px`.
4. **[Q11 / F3 / V1] `ShotBentoDesign.tsx` Truncated Epigraphs (`...`) & Sub-32px Metadata**
   - 4/6 epigraphs truncated with `...`; auxiliary labels `< 32px`; `LIGHT` over bright texture.
5. **[Q11] Sub-Threshold Typography Across Douyin Outro URL & Other Shots**
   - Douyin Outro URL `26px`, subtitle `44px`; sub-32px metadata/descriptions across Shots 2–4 & 6.
6. **[Q] Douyin Safe-Zone Breaches & Element Collision**
   - `VS` medallion overlaps `AFTER · AD ASTRA v4.2`; Outro `vui1` top at `170px < 248px`; vertical headers at `238px < 248px`.
7. **[A6 / A1 / S4] Quiet SFX Buried Under BGM + Integrated Loudness Below Spec**
   - `fs-253168`, `fs-702805`, `fs-511593` too quiet; integrated loudness `-21.3 LUFS` vs `-18..-16 LUFS`.
8. **[A9 / A3 / S5] Broken `PEAK_F` Values, Unmeasured `OUTPUT_AUDIO_OFFSET_F`, & Missing Beat-Grid Sync**
   - `PEAK_F` mismatches `audio-manifest.json` (`fs-802119` 7.23f vs 15.15f); `Math.max(0, -5)` clamp; unverified beat grid.
9. **[A7 / S1] Game / In-Game Notification SFX Used Without Narrative Rationale**
   - Game-notification tagged SFX (`fs-657945`, `fs-702805`, `fs-253168`, `fs-878599`, `fs-876011/876012`).
10. **[R4] Douyin Exceeds Full-Screen Impact Limit (`<=3`) & Tight Impact Spacing (`<16 beats`)**
    - 4 full-screen impacts on Douyin and `<16 beats` before first FlashCut.
