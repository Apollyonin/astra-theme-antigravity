# Design System: Ad Astra Workbench

## 1. Visual Theme & Atmosphere
A restrained, cockpit-calibrated NASA-Punk and Dieter Rams cassette-futurism engineering workbench inspired by Arknights: Lone Trail and the Farsightedness aerospace aesthetic. The interface rejects generic rounded chat-bubble messengers in favor of physical film-plates, precision caliper dividers, orbital telemetry rails, and high-contrast instrument bays.
- **Density:** Cockpit-Calibrated (7/10) — information-rich, disciplined hairline compartments, zero wasted chrome.
- **Variance:** Asymmetric Instrument Deck (7/10) — unbalanced functional zones anchored by structural rails rather than decorative symmetry.
- **Motion:** Tactile Mechanical (6/10) — damped spring detents, crisp relay feedback, and restrained orbital telemetry loops.

## 2. Color Palette & Roles
Primary light-polarity workbench baseline (`RL-01 Trimount — Lunar White`):
- **Crescent-Moon White** (`#F3F1E8`) — Primary workbench canvas and drafting backdrop.
- **Warm Archival Paper** (`#EAE7DC`) — Recessed telemetry wells, secondary surfaces, and AI thinking trays.
- **Trimount Deck Putty** (`#E6E3D8`) — Left mission index rail and top avionics telemetry bar.
- **Elevated Spec Card** (`#FAF9F3`) — Cassette command deck, modular tool bays, and active panels.
- **Opaque Popover Linen** (`#F8F6EE`) — 100% opaque dialogs, menus, and settings drawers (no translucent blur).
- **Matte Film Charcoal** (`#16181C`) — Selected mission film-plates, hardware switch chassis, and primary button housings (never pure `#000000`).
- **Deep Graphite Ink** (`#181A1F`) — Primary body copy, technical headers, and high-contrast numerals.
- **Muted Slate Ink** (`#4B5059`) — Secondary labels, metadata tags, and collapsed thinking summaries.
- **Hairline Caliper Border** (`#D1CDC0`) — 1px structural dividers and subtle 24px/144px engineering grids.
- **Retro Vermilion Signal** (`#B93A32`) — Singular primary signal accent (saturation < 70%) for primary CTA bottom rails, active indicators, and focus rings.

Signature 3-Color Cassette Accent Stripe (strictly reserved for 2–4px horizontal/vertical telemetry bands and orbital arcs, never competing large fills):
- **Solar Amber** (`#E59A38`) — Mid-band stripe and tool instrument bay left-rail marker.
- **Rhine Teal** (`#74B8AE`) — Terminal stripe, thinking telemetry rail, and subtle orbital horizon arc.

Synchronized Phase Variants (mapped 1:1 by runtime tokens):
- `RL-02 Starfield Void` (dark): Deep Space Charcoal (`#111317`), Obsidian Rail (`#0D0F13`), Elevated Module (`#1B1F26`), Crescent Ink (`#F4F2EA`), Signal Vermilion (`#D6493F`), Amber (`#EBB04C`), Teal (`#7EC5BA`).
- `RL-03 Rhine Archive` (light): Archive Parchment (`#EEEAE0`), Charcoal Ink (`#1D1E22`), Rust Accent (`#C4452B`).
- `RL-04 Hall of Stasis` (dark): Polar Night (`#0E1217`), Polar White (`#EDF1F2`), Rhine Teal Primary (`#74B8AE`).

## 3. Typography Rules
Sans-Serif + Monospace engineering pairing (`Inter` and traditional serifs strictly banned across all workbench UI):
- **Display & Instrument Headers:** `Space Grotesk` (desktop fallback `Bahnschrift`) — track-tight (`-0.02em`) headers; micro-labels uppercase with wide tracking (`+0.12em`), hierarchy built through weight, left signal bars, and contrast.
- **Body & Dossier Text:** `IBM Plex Sans` (paired with `Noto Sans SC`) — relaxed `1.65` line-height, maximum `65ch` reading width.
- **Telemetry, Code & Numerals:** `JetBrains Mono` (desktop fallback `Cascadia Mono`) — mandatory tabular numerals (`tnum`) for timestamps, model tags, tool signatures, coordinates, and high-density numbers.

## 4. Component Stylings
Precision chamfered geometry (`2px` micro-badges, `3px` film-plates and instrument cards, `4px` command deck and dialogs; `999px` pill reserved strictly for circular orbital medallion buttons and Dieter Rams toggle switches).
- **Buttons & Orbital Medallions:** Flat matte charcoal or crisp outlined housings, `-1px` tactile press feedback, zero neon outer glow. Primary action features a bottom Vermilion signal rail and rotating dashed orbital ring on hover.
- **Hardware Switches:** Dieter Rams physical capsule switches (`ONLINE` / `BYPASS`) with glowing indicator LED dot and crisp state detent.
- **Mission Index Film-Plates:** Sidebar conversation items styled as physical archival plates (`3px` radius); active item flips to Matte Film Charcoal (`#16181C`) with Crescent White text and a `4px` vertical 3-color spine.
- **Mission Telemetry Stream Modules (Zero Chat Bubbles):**
  - *User Directive Bar*: Full-width high-contrast brief strip with left Matte Charcoal anchor and tabular tag.
  - *AI Thinking Telemetry Tray*: Recessed Warm Archival Paper (`#EAE7DC`) collapsible block with `3px` Rhine Teal left rail.
  - *Tool Instrument Bay*: Elevated Spec Card (`#FAF9F3`) module with `3px` Solar Amber rail and explicit `[status]` / approval triggers.
  - *Darkroom Code Terminal*: Recessed archival code surface capped by a `3px` Matte Charcoal top header bar, preserving native syntax colors.
- **Cassette Command Deck:** Unified bottom console (`4px` radius) crowned by a full-width `3px` 3-color stripe, integrating prompt editor, model selector capsule, attachment/slash slots, and circular orbital transmit medallion.
- **Opaque Dialogs & Empty State:** 100% opaque `#F8F6EE` popovers (`1px` border, `3px` Vermilion top cap, zero backdrop-blur); skeletal shimmers and subtle SVG orbital constellation empty state.

## 5. Layout Principles
CSS Grid 4-zone asymmetric avionics cockpit with clean 1px spatial separation (no overlapping content, no `calc()` percentage hacks):
1. **Avionics Telemetry Rail** (`40px` top bar) — mission title plate, phase capsule, live pulse indicator, and quick toggles.
2. **Mission Index Rail** (`272px` collapsible left rail) — Rhine `∞ (+/-)` brand header, orbital medallion New Mission CTA, and film-plate trajectory list.
3. **Mission Telemetry Stream + Cassette Command Deck** (center workspace, `max-width: 860px` dossier column over subtle 24px/144px caliper grid and top-right concentric orbital SVG).
4. **Auxiliary Instrument Bay** (dockable right pane for Artifacts, Diff, Browser, and Ad Astra Studio).
Responsive rule: below `768px`, collapse cleanly to a single column with zero horizontal scroll and minimum `44px` interactive tap targets.

## 6. Motion & Interaction
- **Physics:** Damped mechanical spring (`stiffness: 100, damping: 20`; `cubic-bezier(0.22, 1, 0.36, 1)`), no linear easing.
- **Performance:** Animate `transform` and `opacity` exclusively; cap background Canvas particle loops at `30fps` and pause automatically when hidden; full `prefers-reduced-motion` support.
- **Signature Loops:** Slow concentric orbital rotation (`150s` / `-105s`), horizontal 3-color stripe flow during active streaming, and `T-03 -> LIFTOFF` 5-stage boot sequence.

## 7. Anti-Patterns (Banned)
- NEVER use emojis anywhere in the interface or labels.
- NEVER use `Inter`, generic serifs (`Times New Roman`, `Georgia`), or pure `#000000` black.
- NEVER use AI purple/blue neon button glows, rainbow gradients, or gradient header text.
- NEVER stack generic rounded chat bubbles or 3-column equal dashboard feature cards.
- NEVER fabricate telemetry numbers, fake uptime percentages, or latency stats (`99.98%`, `124ms`) — use real runtime bindings or explicit `[status]` / `[model]` placeholders.
- NEVER use `LABEL // 2025` AI clichés or marketing fluff ("Elevate", "Seamless", "Unleash", "Next-Gen").
