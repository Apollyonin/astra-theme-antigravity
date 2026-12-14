"""Generate true static-outlined vector SVG wordmarks (Nasalization / NASA Worm style).

Performs real typography-to-outline conversion ('静态转曲') using fontTools
SVGPathPen on the wide tubular space-age Bruno Ace SC outline font, emitting
zero-text, resolution-independent SVG path components for:
  - AD ASTRA       (Software Logo / Boot Splash Lockup)
  - LONE TRAIL     (Subtitle / Secondary Spaceflight Mark)
  - ANTIGRAVITY    (Top-level Host Module Mark)
  - AD ASTRA STUDIO (Studio Faceplate Mark)
"""
from __future__ import annotations

from pathlib import Path
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ROOT.parents[1]
FONT_PATH = REPO_ROOT / "node_modules" / "@fontsource" / "bruno-ace-sc" / "files" / "bruno-ace-sc-latin-400-normal.woff2"
OUT_TS = ROOT / "src" / "nasalization-marks.ts"


def outline_text_to_svg(
    font: TTFont,
    text: str,
    *,
    class_name: str,
    tracking_em: float = 0.08,
    stretch_x: float = 1.08,
    target_height: float = 32.0,
) -> str:
    glyph_set = font.getGlyphSet()
    cmap = font.getBestCmap() or {}
    hmtx = font["hmtx"].metrics
    upm = font["head"].unitsPerEm
    scale = target_height / float(upm)
    tracking = upm * tracking_em

    paths: list[str] = []
    cursor_x = 0.0
    max_y_upm = 0.0
    min_y_upm = 0.0

    # Measure glyph vertical bounds from cap letters in text
    cap_top = 740.0
    cap_bot = -40.0
    for ch in text:
        if ch == " ":
            cursor_x += upm * 0.42 + tracking
            continue
        gname = cmap.get(ord(ch)) or cmap.get(ord(ch.upper()))
        if not gname or gname not in glyph_set:
            continue
        pen = SVGPathPen(glyph_set)
        # Flip Y (font Y-up -> SVG Y-down) and apply wide NASA tubular stretch
        tx = cursor_x * scale * stretch_x
        ty = cap_top * scale
        tpen = TransformPen(pen, (scale * stretch_x, 0, 0, -scale, tx, ty))
        glyph_set[gname].draw(tpen)
        d = pen.getCommands()
        if d:
            paths.append(d)
        adv = hmtx.get(gname, (upm * 0.7, 0))[0]
        cursor_x += adv + tracking

    total_w = max(10.0, (cursor_x - tracking) * scale * stretch_x)
    total_h = (cap_top - cap_bot) * scale
    pad_x = 2.0
    pad_y = 2.0
    vb_w = round(total_w + pad_x * 2, 2)
    vb_h = round(total_h + pad_y * 2, 2)
    combined_d = " ".join(paths)

    return (
        f'<svg class="{class_name}" viewBox="{-pad_x} {-pad_y} {vb_w} {vb_h}" '
        f'fill="currentColor" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="{text}">'
        f'<path d="{combined_d}"/>'
        f"</svg>"
    )


def main() -> int:
    if not FONT_PATH.exists():
        raise SystemExit(f"Missing source font for static outlining: {FONT_PATH}")

    font = TTFont(str(FONT_PATH))
    marks = {
        "NASALIZATION_AD_ASTRA_SVG": outline_text_to_svg(
            font, "AD ASTRA", class_name="astra-wordmark-svg astra-wordmark-primary", tracking_em=0.11, stretch_x=1.10, target_height=42.0
        ),
        "NASALIZATION_LONE_TRAIL_SVG": outline_text_to_svg(
            font, "LONE TRAIL", class_name="astra-wordmark-svg astra-wordmark-sub", tracking_em=0.18, stretch_x=1.08, target_height=22.0
        ),
        "NASALIZATION_ANTIGRAVITY_SVG": outline_text_to_svg(
            font, "ANTIGRAVITY", class_name="astra-wordmark-svg astra-wordmark-module", tracking_em=0.10, stretch_x=1.06, target_height=20.0
        ),
        "NASALIZATION_RHINE_OS_SVG": outline_text_to_svg(
            font, "RHINE OS", class_name="astra-wordmark-svg astra-wordmark-rhine", tracking_em=0.12, stretch_x=1.06, target_height=20.0
        ),
        "NASALIZATION_STUDIO_SVG": outline_text_to_svg(
            font, "AD ASTRA", class_name="astra-wordmark-svg astra-wordmark-studio", tracking_em=0.09, stretch_x=1.08, target_height=24.0
        ),
    }
    font.close()

    lines = [
        "/**",
        " * Static-outlined vector wordmarks (静态转曲 — Nasalization / 1975 NASA Worm tubular geometry).",
        " * Generated deterministically via packages/design-tokens/scripts/build_wordmarks.py.",
        " * Zero <text> elements: renders crisply in Logo, Boot Splash, and Top Module marks at any DPI.",
        " */",
        "",
    ]
    for name, svg in marks.items():
        escaped = svg.replace("\\", "\\\\").replace("'", "\\'")
        lines.append(f"export const {name} = '{escaped}';\n")

    OUT_TS.write_text("\n".join(lines), encoding="utf-8")
    print(f"[wordmarks] emitted {OUT_TS.relative_to(ROOT)} ({OUT_TS.stat().st_size:,} bytes, {len(marks)} outlined marks)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
