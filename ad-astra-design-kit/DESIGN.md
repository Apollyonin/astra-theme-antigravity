# Ad Astra // LONE TRAIL Design System Specification (v1.0.5)

> **Machine & Human Readable UI Design Spec**
> Aesthetic Foundation: **NASA-Punk** + **Farsightedness Aerospace** + **Dieter Rams Cassette-Futurism** (inspired by *Arknights: Lone Trail*).
> Source of Truth: Derived directly from `@ad-astra/design-tokens` (`v1.0.5`).

---

## 1. Visual Theme & Quantitative Axes

The interface rejects glossy SaaS gradients, rounded bubbly messengers, and neon purple/blue glow in favor of **tactile archival film-plates, hairline engineering grids, exposed precision calipers, matte charcoal hardware housings, and restrained orbital telemetry loops**.

- **Density:** `7 / 10` (Cockpit-Calibrated) — crisp 1px structural dividers, disciplined padding (`--astra-space-scale`: `0.85` / `1.0` / `1.15`), zero wasted chrome.
- **Variance:** `7 / 10` (Asymmetric Instrument Deck) — unbalanced functional zones anchored by structural rails and bottom/top console decks rather than equal 3-column symmetry.
- **Motion:** `6 / 10` (Tactile Mechanical) — spring detents (`cubic-bezier(0.34, 1.38, 0.64, 1)`), smooth exponential settle (`cubic-bezier(0.22, 1, 0.36, 1)`), GPU `transform` & `opacity` exclusively.

---

## 2. Three Style Families & Six Phase Palettes

Every UI built in this system supports swapping `data-astra-preset="<id>"` (and `data-astra-density`, `data-astra-motion`) on `:root` (`<html>`). Never hardcode page hex colors outside CSS custom properties.

### Family 1 — Orbital Telemetry (`orbital`)
High-contrast archival drafting paper (`RL-01`) paired with obsidian deep-space cockpit (`RL-02`), accented by signature **Vermilion + Solar Amber + Rhine Teal** telemetry bands.

| Semantic Token | `lunar` (`RL-01 // TRIMOUNT`, Light) | `starfield` (`RL-02 // AD ASTRA`, Dark) | Role |
| :--- | :--- | :--- | :--- |
| `--astra-bg` | `#f3f1e8` | `#111317` | Primary canvas & drafting backdrop |
| `--astra-bg-2` | `#eae7dc` | `#171a20` | Recessed tray / secondary well |
| `--astra-side` | `#e6e3d8` | `#0d0f13` | Left mission index rail |
| `--astra-side-elev` | `#faf9f3` | `#1b1f26` | Elevated module / instrument bay |
| `--astra-pop-bg` | `#f8f6ee` | `#181b22` | 100% opaque popover / dialog / menu |
| `--astra-chrome` | `#16181c` | `#0b0d10` | Hardware faceplate, status strip, primary housing |
| `--astra-chrome-ink` | `#f4f2ea` | `#f4f2ea` | Text on dark chrome |
| `--astra-ink` | `#181a1f` | `#f4f2ea` | Primary body & numeral copy |
| `--astra-ink-2` | `#3b4048` | `#a8aeb8` | Secondary labels & subtitles |
| `--astra-ink-3` | `#59606b` | `#868e9c` | Muted metadata & timestamps |
| `--astra-line` / `soft` | `#d1cdc0` / `#e2dfd4` | `#2a2f3a` / `#1f242d` | 1px caliper divider / hairline |
| `--astra-side-border` | `#c6c1b3` | `#252a34` | Chassis outer frame |
| `--astra-accent` | `#b93a32` | `#d6493f` | Primary CTA underline, active ring, alert |
| `--astra-ochre` | `#e59a38` | `#ebb04c` | Solar Amber mid-band & tool rail |
| `--astra-teal` | `#74b8ae` | `#7ec5ba` | Rhine Teal terminal band & thinking rail |
| `--astra-code-bg` | `#eae6d9` | `#14171d` | Inline code & darkroom code surface |
| `--astra-row-active-bg` | `#16181c` | `#f4f2ea` (note: sidebar selected dark overrides to `#232834` obsidian card + `--astra-ink` text) | Selected film-plate fill |

### Family 2 — Pure Orange Survey (`survey`)
Warm archival parchment (`RL-03`) and deep energy-well charcoal (`RL-04`). **Rule: ZERO teal clutter** — `--astra-teal` intentionally maps to deep rust vermilion (`#b8421a` / `#c2491d`) so every stripe and ring stays within burnt-orange/amber/rust spectrum.

| Semantic Token | `rhine` (`RL-03 // PIONEER`, Light) | `stasis` (`RL-04 // ARC-01`, Dark) |
| :--- | :--- | :--- |
| `--astra-bg` / `--astra-bg-2` | `#f2ecdf` / `#e8e0d0` | `#161615` / `#1f1e1c` |
| `--astra-side` / `--astra-side-elev` | `#e4dbc9` / `#faf6ec` | `#121211` / `#262422` |
| `--astra-pop-bg` / `--astra-chrome` | `#f7f2e6` / `#1e1c1a` | `#21201d` / `#10100f` |
| `--astra-ink` / `--astra-ink-2` / `--astra-ink-3` | `#1e1c1a` / `#5e574e` / `#80776b` | `#f2ece0` / `#ada69a` / `#80796f` |
| `--astra-line` / `--astra-side-border` | `#d1c6b2` / `#c2b69f` | `#383530` / `#45403a` |
| `--astra-accent` / `--astra-ochre` / `--astra-teal` | `#e0641e` / `#f09c46` / `#b8421a` | `#eb7626` / `#f4a853` / `#c2491d` |

### Family 3 — 525i Monochrome CRT (`crt`)
Strictly achromatic grayscale inspired by archival CRT terminals (`RL-05` paper monitor, `RL-06` phosphor cathode). Paired visually with horizontal scanlines (`2–3px` pitch), subtle vignette, slowly rolling sync bar, and 5-step grayscale testcard.

| Semantic Token | `monochrome` (`RL-05 // PRESERVER`, Light) | `cathode` (`RL-06 // FRISTON`, Dark) |
| :--- | :--- | :--- |
| `--astra-bg` / `--astra-bg-2` | `#f6f6f6` / `#ebebeb` | `#131313` / `#1b1b1b` |
| `--astra-side` / `--astra-side-elev` | `#e6e6e6` / `#fcfcfc` | `#101010` / `#222222` |
| `--astra-pop-bg` / `--astra-chrome` | `#f8f8f8` / `#141414` | `#1d1d1d` / `#0d0d0d` |
| `--astra-ink` / `--astra-ink-2` / `--astra-ink-3` | `#141414` / `#454545` / `#737373` | `#f0f0f0` / `#a6a6a6` / `#7a7a7a` |
| `--astra-line` / `--astra-side-border` | `#cccccc` / `#b0b0b0` | `#333333` / `#3f3f3f` |
| `--astra-accent` / `--astra-ochre` / `--astra-teal` | `#181818` / `#5c5c5c` / `#9a9a9a` | `#e6e6e6` / `#9e9e9e` / `#5c5c5c` |

### Signature Stripe Tokens
- **Quad-Stripe Columns** (`--astra-quad-stripe-cols`): `linear-gradient(90deg, #82b5a8 0 25%, #e5b24d 25% 50%, #e6782e 50% 75%, #c6412d 75% 100%)` — used as `4px` header crown bands and `6px–12px` vertical left spines on hovered/selected film-plates.
- **Tri-Stripe** (`--astra-tri-stripe`): `linear-gradient(90deg, var(--astra-accent) 0% 34%, var(--astra-ochre) 34% 67%, var(--astra-teal) 67% 100%)` — `3px` top edge bar on command decks, cards, and modals.

---

## 3. Typography & Drafting Grid

### Font Stacks
- **Display / Hardware Headers (`--astra-font-display`)**: `'Space Grotesk', 'Archivo', 'Bahnschrift', 'DIN Alternate', 'Noto Sans SC', sans-serif` — tight tracking (`-0.02em`), uppercase kickers (`0.14em–0.22em`).
- **UI & Dossier Body (`--astra-font-ui`)**: `'Archivo', 'Noto Sans SC', 'Microsoft YaHei UI', 'PingFang SC', system-ui, sans-serif` — line-height `1.65–1.72`, `font-feature-settings: "tnum" 1, "ss01" 1`.
- **Telemetry / Mono / Controls (`--astra-font-mono`)**: `'IBM Plex Mono', 'JetBrains Mono', 'Cascadia Mono', Consolas, monospace` — mandatory `font-variant-numeric: tabular-nums` on timers, versions, coordinates, counts.
- **Stamp / Hardware Labels (`--astra-font-stamp`)**: `'Share Tech Mono', 'IBM Plex Mono', 'OCR A Extended', monospace`.
- **Epigraph Quote Accent (`--astra-font-serif`)**: `'Source Han Serif SC', Georgia, serif` — ONLY for ceremonial startup/empty-state epigraph quotes (never body UI).

### Ambient Drafting Grid (`--astra-ambient`)
Every primary canvas layers:
1. Top-right orbital horizon radial glow (`--astra-horizon`).
2. Bottom-left secondary glow (`--astra-glow-secondary`).
3. Major engineering grid (`144px × 144px`, `--astra-grid-major`).
4. Minor caliper grid (`24px × 24px`, `--astra-grid-minor`).

---

## 4. Geometry, Elevation & Borders

- **Radius Scale**: `--astra-radius-xs: 6px` (micro buttons/toggles), `--astra-radius-sm: 10px` (film-plates, cards, instrument bays), `--astra-radius-md: 14px` (deck consoles, panels), `--astra-radius-lg: 18px` (outer chassis bays), `--astra-radius-pill: 999px` (circular orbital medallions & capsule pills ONLY).
- **Chamfer & Corner Brackets**: Architectural panels add L-shaped `10px–16px` 1.5px corner registration ticks (`linear-gradient(var(--astra-accent), ...)`) in CSS `background-image` — zero extra wrapper `<div>`s required.
- **Shadows & Tactile Bevels**:
  - Raised bevel (`--astra-bevel-raised`): `inset 0 1px 0 rgba(255,255,255,0.55), inset 0 -1px 0 rgba(22,24,28,0.16), 0 3px 10px rgba(0,0,0,0.08)` (dark polarity swaps highlight alpha to `rgba(244,242,234,0.08)`).
  - Inset well (`--astra-bevel-inset`): recessed switch track shadow.
  - Popover (`--astra-shadow-popover`): high-elevation crisp shadow with **100% opaque surface** (`var(--astra-pop-bg)`, no `backdrop-filter`).

---

## 5. Signature Component Grammar

1. **Hardware Faceplate Header (`.astra-faceplate`)**:
   - Matte Film Charcoal `#16181c` chassis with faint concentric orbital SVG watermark (`opacity: 0.14–0.16`), Rhine `∞ (+/-)` emblem housing (`44×44px`), uppercase telemetry subtitle, live MET mission clock (`T+HH:MM:SS`), segmented locale toggle, and `ONLINE` / `BYPASS` power pill with indicator LED.
2. **Mission Index Film-Plates (`.astra-film-plate`)**:
   - Compact horizontal archival rows (`1px solid var(--astra-line)`, `--astra-side-elev`). Hover slides `+3px` right with a `6px` left quad-stripe spine; active item switches to dark slate/charcoal chassis with crisp inverse ink and a `12px` left quad-stripe spine.
3. **Caliper Cards & Instrument Bays (`.astra-caliper-card`)**:
   - `1px solid var(--astra-line)`, `border-left: 3.5px solid var(--astra-teal | var(--astra-ochre) | var(--astra-chrome))` + optional `3px` tri-stripe crown and CSS L-corner registration ticks.
4. **Dieter Rams Controls**:
   - **Action Buttons**: Matte charcoal primary housing with `border-bottom: 2.5px solid var(--astra-accent)`, or recessed outline button; `-1px` Y hover, `scale(0.975)` active detent. Always set `appearance: none` to block OS native button chrome.
   - **Segmented Switch (`.astra-seg`)**: `1px` recessed dark border housing containing compact tabs (e.g., `STABLE` in Rhine Teal vs `BETA` in Solar Amber).
   - **Circular / Diamond Micro Status Indicators (16×16)**:
     - `running`: Twin orbital caliper arcs spinning (`2.2s linear infinite`) + pulsing 45° inner diamond (`1.35s alternate`).
     - `scheduled`: Aerospace chronometer bezel + crown lug (`3.2s` cadence) + `steps(12, end)` sweeping hand (`4.8s`).
     - `updated`: Nested 45° Rhine diamond + side hairlines + single-ring arrival ping (`3.2s`).
     - `completed`: Chamfered octagon stamp + mitered checkmark + arrival ping.
     - `waiting`: Solar Amber diamond frame + exclamation reticle pulse.
5. **Cassette Command Deck (`.astra-command-deck`)**:
   - Full-width console crowned by animated `3px` tri-stripe during active streaming (`adastraStripeSlide` via `translate3d`, never `background-position`), recessed input tray, bottom telemetry/mode pills, and circular transmit button (`999px`).
6. **Darkroom Code Terminal (`.astra-darkroom-code`)**:
   - Recessed `#16181c` (or `--astra-terminal-bg`) well capped by `#111317` header bar (`3px` accent separator), tabular line numbers, and monospace `font-size: 12.5px` — never overrides semantic syntax/diff colors inside editors.

---

## 6. Motion & Audio Rules

- **Allowed Animated Properties**: **ONLY `transform` and `opacity`**. Never keyframe `width`, `height`, `top`, `left`, `margin`, or `background-position`.
- **Durations & Curves**:
  - `--astra-dur-instant: 90ms` | `--astra-dur-fast: 150ms` | `--astra-dur-base: 240ms` | `--astra-dur-slow: 420ms` | `--astra-stagger-step: 36ms`
  - `--astra-ease-out: cubic-bezier(0.22, 1, 0.36, 1)`
  - `--astra-ease-spring: cubic-bezier(0.34, 1.38, 0.64, 1)`
  - `--astra-ease-snap: cubic-bezier(0.16, 1, 0.3, 1)`
- **Mandatory Reduced-Motion Parity**: Support both `:root[data-astra-motion="off"]` and `@media (prefers-reduced-motion: reduce)` by halting all animations (`animation: none !important; transition: none !important;`) while keeping static icons legible (hide fading ping halos).
- **Mechanical Relay Audio (`snippets/relay-audio.ts`)**: Optional WebAudio triangle/sine micro-clicks (`boot` 340→680Hz, `phase` 620Hz, `on` 840Hz, `off` 480Hz) at `0.032–0.05` gain — subtle hardware detent, never intrusive chimes.

---

## 7. Strict Anti-Patterns (Zero Tolerance)

1. **NO Emojis** anywhere in UI labels, buttons, tabs, badges, or telemetry output — use clean geometric SVGs (`currentColor`).
2. **NO Pure Black (`#000000`)** backgrounds/fills — use calibrated Matte Charcoal (`#16181c`, `#111317`, `#0b0d10`, `#131313`).
3. **NO Generic Neon / AI Glows** (no purple/blue gradients, no rainbow border glows, no glowing pill shadows).
4. **NO `Inter` or Decorative Serifs** for UI chrome or controls (serif strictly restricted to ceremonial epigraphs).
5. **NO Translucent Glassmorphism Overlays** — popovers, menus, and dialogs must be 100% opaque (`--astra-pop-bg`) with crisp 1px borders.
6. **NO Fabricated Telemetry Numbers** (never invent fake `"99.98% uptime"` or `"42ms"` ping badges; use real state or explicit `[IDLE]` / `[SYNC]` / `[NOMINAL]` tags).
