---
name: ad-astra-ui-design
description: Apply the Ad Astra // LONE TRAIL v1.0.5 NASA-Punk and Dieter Rams cassette-futurism design system (6 presets across Orbital Telemetry, Pure Orange Survey, and 525i Monochrome CRT) when designing or building UI for desktop, web, or dashboard applications.
---

# Ad Astra // LONE TRAIL UI Design Skill (`v1.0.5`)

When designing or implementing a UI in this style:

1. **Read First**: Inspect `../DESIGN.md`, `../ai-session/session-context.json`, and `../tokens/design-tokens.json` in this kit to obtain exact CSS custom property names, hex values, and SVG asset paths.
2. **Use CSS Custom Properties Exclusively**: Import `tokens/fonts.css`, `tokens/tokens.css`, `snippets/motion-keyframes.css`, and `snippets/components.css` (or port their `--astra-*` tokens directly). Switch themes solely via `data-astra-preset` (`lunar` | `starfield` | `rhine` | `stasis` | `monochrome` | `cathode`), density via `data-astra-density`, and motion via `data-astra-motion`.
3. **Preserve Asymmetric Cockpit Structure**:
   - Hardware Faceplate Header (`#16181c` chassis with Rhine `∞ (+/-)` emblem, tabular MET clock, segmented mode toggles).
   - Collapsible Mission Index Rail (`240–272px`) with archival film-plate rows (`::before` quad-stripe spine).
   - Main Instrument Canvas over `24px`/`144px` caliper engineering grid (`var(--astra-ambient)`).
   - Caliper Cards & Cassette Command Deck with `3px` tri-stripe top bands and CSS L-corner registration ticks.
4. **Status & Iconography**:
   - Use standalone geometric SVGs from `assets/svg/icons/` (`currentColor`, `viewBox="0 0 16 16"`) and CSS `.astra-status-badge[data-status]` animations. Never insert emojis.
5. **Hard Constraints**:
   - No `#000000` pure black; no `Inter`; no neon AI purple/blue glows; no translucent backdrop-blur modals (`--astra-pop-bg` is 100% opaque); no fabricated telemetry metrics.
   - Animate only `transform` and `opacity`, honoring `prefers-reduced-motion: reduce` and `[data-astra-motion="off"]`.
