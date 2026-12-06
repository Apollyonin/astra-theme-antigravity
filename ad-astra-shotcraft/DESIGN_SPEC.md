# Ad Astra // LONE TRAIL v1.0 — Video Shotcraft Design Spec

## 1. Visual Tone & Palette (SSOT: `packages/design-tokens/src/palettes.ts`)
Aesthetic: **NASA-Punk × Dieter Rams Precision Instrument** — calibrated paper-cream warmth (`#f3f1e8`) for manifesto/launch frames, deep obsidian-graphite (`#111317`) for dark telemetry stages, vermilion crimson (`#d6493f`), lunar ochre (`#ebb04c`), oxide bronze (`#eb7626`), and pale teal (`#7ec5ba`). Strict dark-backdrop contrast guard: `RL-05 PRESERVER` hairline/label uses `#D8D8D8` (never `#181818`) on `#111317`.

Fonts (`public/fonts/*.woff2`):
- Display: `Archivo`, `Space Grotesk`
- Monospace telemetry: `IBM Plex Mono`, `Share Tech Mono`
- CJK UI/Captions: `"PingFang SC"`, `"Microsoft YaHei"`, `"Noto Sans SC"`, `sans-serif`

Typography Compliance (`Q11` + Douyin Safe Zone):
- Narrative headlines & shot titles: `56px–132px`
- Auxiliary labels, badges, & GitHub URL: `32px–38px` (note: micro decorative serial corner tags inside sub-cards obey aesthetic metadata styling and are marked non-narrative)
- Douyin `1080×1920` primary captions & interactive cards strictly constrained to `y = 248..1656px` (clearing top 12% and bottom 13% UI overlays).

## 2. Two Native Master Timelines (30fps)
1. **Bilibili 16:9 (`BilibiliPromo`, `1920×1080`, `855f = 28.50s`)**
   - `[0..115]` **Shot 1 — Orbit Ring Title Open (`ShotOrbitOpen`, 115f)**: 8 orbiting phase/UI plates on a `720×380` ellipse + two-tier typography reveal + crimson/ochre highlighter wipe (`把《明日方舟：孤星》装进 AI IDE` / `AD ASTRA v4.2`).
   - `[115..220]` **Shot 2 — Versus Slam (`ShotVersusSlam`, 105f)**: Light paper question setup -> 78° slanted opposing plates accelerate in with `SpeedBlur` -> f28 flash/shake/VS stamp impact (`默认界面` vs `6套孤星配色 · 零代理原生注入`).
   - `[220..400]` **Shot 3 — 6-Style Boot Splash Matrix (`ShotBootMatrix`, 180f)**: 3×2 simultaneous live `<OffthreadVideo>` grid showcasing `boot_1..boot_6.mp4` (`6.0s` telemetry boot splashes across all 6 themes at once).
   - `[400..535]` **Shot 4 — Spotlight Phase-Swap Hero (`ShotSpotlightFx`, 135f)**: Theater dark stage, sweeping tungsten cone + dust motes, CSS-zoomed 2.5D camera push (`rotY 30°, rotX 7°`), card Z-lift with dual champagne outline beam laps playing live Phase-Swap Shockwave (`fx_2.mp4`), same-space 3D note, soft reseat glow.
   - `[535..645]` **Shot 5 — Dieter Rams × NASA-Punk Bento Wall (`ShotBentoDesign`, 110f)**: Asymmetric 3×2 bento grid (`600/420/420` ↔ `420/420/600`) with sequential amber comet perimeter traces revealing `RL-01..RL-06` palette swatches, polarity badges, and crests.
   - `[645..750]` **Shot 6 — Track B Ad Astra Studio Live (`ShotLiveStudio`, 103f)**: Large `<OffthreadVideo>` (`studio_live.mp4`) cockpit + 4 kinetic spec cards (`100% 原生 Zero Proxy`, `昼夜节律自动换肤`, `Canvas + CSS 合成`, `一键无损备份还原`).
   - `[750..856]` **Shot 7 — Group Photo Launch Finale (`ShotOutroLaunch`, 103f)**: Soft blurred lunar paper backdrop, 9 authentic texture plates flying in from edges with `FLY_EASE` & `SpeedBlur`, gold dust + bokeh, letterpress `AD ASTRA // LONE TRAIL` + GitHub open-source badge (`https://github.com/Apollyonin/astra-theme-antigravity`).

2. **Douyin 9:16 (`DouyinPromo`, `1080×1920`, `900f = 30.00s`) — Max 2 Styles per Screen (`1/2`, `3/4`, `5/6`)**
   - `[0..90]` **Shot 1 — Vertical Hook Versus Slam (`DouyinHookOpen`, 90f)**: Instant mobile hook + slanted slam (`千篇一律默认暗黑` vs `孤星美学 · 6套动效开源`) inside safe zone.
   - `[90..200]` **Shot 2 — Pair 1/2 (`DouyinPairStage`, 110f)**: Dual vertical stack running live `boot_1.mp4` (`RL-01 TRIMOUNT`) & `boot_2.mp4` (`RL-02 AD ASTRA`).
   - `[200..310]` **Shot 3 — Pair 3/4 (`DouyinPairStage`, 110f)**: Dual vertical stack running live `boot_3.mp4` (`RL-03 PIONEER`) & `boot_4.mp4` (`RL-04 ARC-01`).
   - `[310..420]` **Shot 4 — Pair 5/6 (`DouyinPairStage`, 110f)**: Dual vertical stack running live `boot_5.mp4` (`RL-05 PRESERVER`) & `boot_6.mp4` (`RL-06 FRISTON`).
   - `[420..570]` **Shot 5 — Spotlight 60fps CRT & Shockwave (`DouyinFxSpotlight`, 150f)**: Tungsten cone lock + vertical hero lift playing `fx_2.mp4` & `fx_4.mp4` Phase-Swap Shockwave (`rotY 22°`, CSS-zoom 2.5D) + outline beam trace.
   - `[576..738]` **Shot 6 — Track B Studio + 4-Tile Bento (`DouyinStudioQuad`, 162f)**: Live `studio_live.mp4` monitor paired with 2×2 sequential comet-lit feature cards.
   - `[738..900]` **Shot 7 — Vertical Launch Group Photo (`DouyinOutroLaunch`, 162f)**: 9 authentic product plates fly into safe vertical orbit (`y >= 252px`) around `AD ASTRA // LONE TRAIL v1.0` + `GitHub: Apollyonin/astra-theme-antigravity`.

## 3. Audio & Mix Targets
- Background Music: `audio/bgm/house-vibez.mp3` (~122.2 BPM, exact beat grid `BEAT_F(n) = round(1.2 + n * 14.74)`, full Mixkit attribution), gated via `{ bgm: boolean }` inputProp (`props-nobgm.json` disables BGM track while retaining tactile foley/cinematic CC0 SFX stem).
- Comfort Mix Ceiling: Integrated loudness target `-18` to `-16 LUFS`, true peak strictly `< -1.0 dB` (no clipping/overdrive).
- Every SFX trigger scheduled through `sfxFrom(targetPeakF, src)` incorporating `OUTPUT_AUDIO_OFFSET_F = 1.28` + measured `PEAK_F[src]`.
