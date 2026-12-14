"""Build genuine, readable bespoke WOFF2 HUD fonts for Ad Astra // LONE TRAIL.

Generates two offline-embedded WOFF2 typefaces tailored for non-body aerospace
HUD, boot splash, badge, coordinate, and telemetry typography:
  - AstraHUD-Display   (chamfered Space-Age / Rhine Lab display uppercase,
                        geometric small-caps lowercase, editorial numerals)
  - AstraHUD-Telemetry (strictly monospace precision instrument numerals,
                        slashed zero, crisp telemetry symbols & brackets)
"""
from __future__ import annotations

import base64
import math
from pathlib import Path
from typing import Iterable, Sequence

from fontTools.fontBuilder import FontBuilder
from fontTools.misc.timeTools import timestampNow
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "assets" / "fonts"
CSS_OUT = ROOT / "src" / "hud-fonts.css"

UPM = 1000
ASCENT = 840
DESCENT = -160
CAP = 720
XH = 540
BASE = 0

EXTRA_SYMBOLS = "·°—–•→←↑↓×∞"
CHARS = "".join(dict.fromkeys("".join(chr(i) for i in range(32, 127)) + EXTRA_SYMBOLS))


def signed_area(pts: Sequence[tuple[float, float]]) -> float:
    area = 0.0
    n = len(pts)
    for i in range(n):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % n]
        area += x0 * y1 - x1 * y0
    return area * 0.5


def draw_poly(pen: TTGlyphPen, pts: Sequence[tuple[float, float]], hole: bool = False) -> None:
    clean = [(round(x), round(y)) for x, y in pts]
    # Remove consecutive duplicate vertices
    dedup: list[tuple[int, int]] = []
    for p in clean:
        if not dedup or dedup[-1] != p:
            dedup.append(p)
    if len(dedup) > 1 and dedup[0] == dedup[-1]:
        dedup.pop()
    if len(dedup) < 3:
        return
    area = signed_area(dedup)
    if abs(area) < 1.0:
        return
    # TrueType Y-up: outer filled contour = clockwise (area < 0), hole = CCW (area > 0)
    want_ccw = hole
    if (area > 0) != want_ccw:
        dedup.reverse()
    pen.moveTo(dedup[0])
    for pt in dedup[1:]:
        pen.lineTo(pt)
    pen.closePath()


def rect(pen: TTGlyphPen, x0: float, y0: float, x1: float, y1: float, cut: float = 0.0, hole: bool = False) -> None:
    if x1 <= x0 or y1 <= y0:
        return
    c = min(cut, (x1 - x0) * 0.35, (y1 - y0) * 0.35)
    if c <= 1.0:
        pts = [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]
    else:
        pts = [
            (x0 + c, y0),
            (x0, y0 + c),
            (x0, y1 - c),
            (x0 + c, y1),
            (x1 - c, y1),
            (x1, y1 - c),
            (x1, y0 + c),
            (x1 - c, y0),
        ]
    draw_poly(pen, pts, hole=hole)


def chamfer_frame(
    pen: TTGlyphPen,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    sw: float,
    sh: float,
    outer_cut: float,
    inner_cut: float | None = None,
) -> None:
    rect(pen, x0, y0, x1, y1, cut=outer_cut, hole=False)
    ic = max(0.0, outer_cut - sw * 0.48) if inner_cut is None else inner_cut
    rect(pen, x0 + sw, y0 + sh, x1 - sw, y1 - sh, cut=ic, hole=True)


def diag_bar(pen: TTGlyphPen, x0: float, y0: float, x1: float, y1: float, thick: float) -> None:
    dx, dy = x1 - x0, y1 - y0
    length = math.hypot(dx, dy)
    if length < 1e-3:
        return
    nx = -dy / length * (thick * 0.5)
    ny = dx / length * (thick * 0.5)
    draw_poly(
        pen,
        [
            (x0 - nx, y0 - ny),
            (x0 + nx, y0 + ny),
            (x1 + nx, y1 + ny),
            (x1 - nx, y1 - ny),
        ],
        hole=False,
    )


def stroke_polyline(pen: TTGlyphPen, pts: Sequence[tuple[float, float]], thick: float) -> None:
    for i in range(len(pts) - 1):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        diag_bar(pen, x0, y0, x1, y1, thick)


def draw_capital(pen: TTGlyphPen, ch: str, x0: float, y0: float, x1: float, y1: float, sw: float, sh: float, cut: float, is_display: bool) -> None:
    w = x1 - x0
    h = y1 - y0
    mx = (x0 + x1) * 0.5
    my = y0 + h * 0.50
    c = cut

    if ch == "A":
        # Chamfered aerospace A with subtle top flat & clean inner counter
        top_half = sw * 0.58
        draw_poly(pen, [
            (x0, y0),
            (mx - top_half, y1),
            (mx + top_half, y1),
            (x1, y0),
            (x1 - sw * 1.06, y0),
            (x1 - sw * 1.06 - w * 0.08, y0 + h * 0.25),
            (x0 + sw * 1.06 + w * 0.08, y0 + h * 0.25),
            (x0 + sw * 1.06, y0),
        ])
        # Cut triangular counter above crossbar
        bar_top = y0 + h * 0.25 + sh
        inset_bot = (bar_top - y0) / h * (w * 0.5 - top_half) + sw * 0.96
        if y1 - sh * 1.25 > bar_top + 20 and (x1 - inset_bot) > (x0 + inset_bot + 24):
            draw_poly(pen, [
                (x0 + inset_bot, bar_top),
                (x1 - inset_bot, bar_top),
                (mx, y1 - sh * 1.25),
            ], hole=True)
    elif ch == "B":
        # Left spine + upper/lower chamfered bowls
        rect(pen, x0, y0, x0 + sw, y1)
        mid_top = my + sh * 0.45
        mid_bot = my - sh * 0.45
        # Upper bowl (slightly narrower)
        ux1 = x1 - sw * 0.22
        draw_poly(pen, [
            (x0, mid_bot),
            (x0, y1),
            (ux1 - c, y1),
            (ux1, y1 - c),
            (ux1, mid_bot + c * 0.65),
            (ux1 - c * 0.65, mid_bot),
        ])
        rect(pen, x0 + sw, mid_top, ux1 - sw, y1 - sh, cut=max(0, c * 0.45), hole=True)
        # Lower bowl
        draw_poly(pen, [
            (x0, y0),
            (x0, mid_top),
            (x1 - c * 0.75, mid_top),
            (x1, mid_top - c * 0.75),
            (x1, y0 + c),
            (x1 - c, y0),
        ])
        rect(pen, x0 + sw, y0 + sh, x1 - sw, mid_bot, cut=max(0, c * 0.45), hole=True)
    elif ch == "C":
        rect(pen, x0, y0 + c, x0 + sw, y1 - c)
        draw_poly(pen, [(x0, y1 - c), (x0 + c, y1), (x1 - c, y1), (x1, y1 - c), (x1, y1 - sh - c * 0.55), (x1 - sw, y1 - sh - c * 0.55), (x1 - sw, y1 - sh), (x0 + sw, y1 - sh), (x0 + sw, y1 - c)])
        draw_poly(pen, [(x0, y0 + c), (x0 + sw, y0 + c), (x0 + sw, y0 + sh), (x1 - sw, y0 + sh), (x1 - sw, y0 + sh + c * 0.55), (x1, y0 + sh + c * 0.55), (x1, y0 + c), (x1 - c, y0), (x0 + c, y0)])
    elif ch == "D":
        draw_poly(pen, [
            (x0, y0),
            (x0, y1),
            (x1 - c * 1.25, y1),
            (x1, y1 - c * 1.25),
            (x1, y0 + c * 1.25),
            (x1 - c * 1.25, y0),
        ])
        draw_poly(pen, [
            (x0 + sw, y0 + sh),
            (x1 - sw - c * 0.65, y0 + sh),
            (x1 - sw, y0 + sh + c * 0.65),
            (x1 - sw, y1 - sh - c * 0.65),
            (x1 - sw - c * 0.65, y1 - sh),
            (x0 + sw, y1 - sh),
        ], hole=True)
    elif ch == "E":
        rect(pen, x0, y0, x0 + sw, y1)
        rect(pen, x0, y1 - sh, x1, y1)
        rect(pen, x0, my - sh * 0.46, x1 - w * 0.14, my + sh * 0.46)
        rect(pen, x0, y0, x1, y0 + sh)
    elif ch == "F":
        rect(pen, x0, y0, x0 + sw, y1)
        rect(pen, x0, y1 - sh, x1, y1)
        rect(pen, x0, my - sh * 0.46, x1 - w * 0.16, my + sh * 0.46)
    elif ch == "G":
        rect(pen, x0, y0 + c, x0 + sw, y1 - c)
        draw_poly(pen, [(x0, y1 - c), (x0 + c, y1), (x1 - c, y1), (x1, y1 - c), (x1, y1 - sh - c * 0.5), (x1 - sw, y1 - sh - c * 0.5), (x1 - sw, y1 - sh), (x0 + sw, y1 - sh), (x0 + sw, y1 - c)])
        draw_poly(pen, [(x0, y0 + c), (x0 + sw, y0 + c), (x0 + sw, y0 + sh), (x1 - sw, y0 + sh), (x1 - sw, my), (x1, my), (x1, y0 + c), (x1 - c, y0), (x0 + c, y0)])
        rect(pen, mx + sw * 0.05, my - sh * 0.42, x1, my + sh * 0.42)
    elif ch == "H":
        rect(pen, x0, y0, x0 + sw, y1)
        rect(pen, x1 - sw, y0, x1, y1)
        rect(pen, x0, my - sh * 0.46, x1, my + sh * 0.46)
    elif ch == "I":
        rect(pen, mx - sw * 0.52, y0, mx + sw * 0.52, y1)
        serif_w = min(w * 0.38, sw * 1.55)
        rect(pen, mx - serif_w, y1 - sh * 0.92, mx + serif_w, y1)
        rect(pen, mx - serif_w, y0, mx + serif_w, y0 + sh * 0.92)
    elif ch == "J":
        rect(pen, x1 - sw, y0 + c, x1, y1)
        rect(pen, x0 + w * 0.16, y1 - sh * 0.92, x1, y1)
        draw_poly(pen, [
            (x0, y0 + c),
            (x0, y0 + sh + c * 0.8),
            (x0 + sw, y0 + sh + c * 0.8),
            (x0 + sw, y0 + sh),
            (x1 - sw, y0 + sh),
            (x1 - sw, y0 + c),
            (x1, y0 + c),
            (x1 - c, y0),
            (x0 + c, y0),
        ])
    elif ch == "K":
        rect(pen, x0, y0, x0 + sw, y1)
        diag_bar(pen, x0 + sw * 0.72, my - sh * 0.15, x1 - sw * 0.35, y1, sw * 0.94)
        diag_bar(pen, x0 + sw * 1.15, my + sh * 0.15, x1 - sw * 0.25, y0, sw * 0.96)
    elif ch == "L":
        rect(pen, x0, y0, x0 + sw, y1)
        rect(pen, x0, y0, x1, y0 + sh)
    elif ch == "M":
        rect(pen, x0, y0, x0 + sw * 0.96, y1)
        rect(pen, x1 - sw * 0.96, y0, x1, y1)
        diag_bar(pen, x0 + sw * 0.42, y1 - sh * 0.35, mx, y0 + h * 0.34, sw * 0.88)
        diag_bar(pen, x1 - sw * 0.42, y1 - sh * 0.35, mx, y0 + h * 0.34, sw * 0.88)
    elif ch == "N":
        rect(pen, x0, y0, x0 + sw * 0.96, y1)
        rect(pen, x1 - sw * 0.96, y0, x1, y1)
        diag_bar(pen, x0 + sw * 0.46, y1 - sh * 0.35, x1 - sw * 0.46, y0 + sh * 0.35, sw * 0.92)
    elif ch == "O":
        chamfer_frame(pen, x0, y0, x1, y1, sw, sh, c * 1.25)
        if is_display:
            # Subtle Rhine Lab optical aperture notches on display O
            pass
    elif ch == "P":
        rect(pen, x0, y0, x0 + sw, y1)
        by0 = my - sh * 0.28
        draw_poly(pen, [
            (x0, by0),
            (x0, y1),
            (x1 - c, y1),
            (x1, y1 - c),
            (x1, by0 + c),
            (x1 - c, by0),
        ])
        rect(pen, x0 + sw, by0 + sh, x1 - sw, y1 - sh, cut=max(0, c * 0.42), hole=True)
    elif ch == "Q":
        chamfer_frame(pen, x0, y0, x1, y1, sw, sh, c * 1.25)
        diag_bar(pen, mx + w * 0.08, y0 + h * 0.28, x1 + sw * 0.12, y0 - sh * 0.42, sw * 0.88)
    elif ch == "R":
        rect(pen, x0, y0, x0 + sw, y1)
        by0 = my - sh * 0.25
        draw_poly(pen, [
            (x0, by0),
            (x0, y1),
            (x1 - c, y1),
            (x1, y1 - c),
            (x1, by0 + c),
            (x1 - c, by0),
        ])
        rect(pen, x0 + sw, by0 + sh, x1 - sw, y1 - sh, cut=max(0, c * 0.42), hole=True)
        diag_bar(pen, mx + sw * 0.25, by0 + sh * 0.35, x1 - sw * 0.25, y0, sw * 0.96)
    elif ch == "S":
        # Chamfered geometric S
        rect(pen, x0 + c * 0.6, y1 - sh, x1 - c * 0.6, y1)
        rect(pen, x0, my + sh * 0.1, x0 + sw, y1 - c * 0.5)
        rect(pen, x1 - sw, y1 - sh - c * 0.55, x1, y1 - c * 0.5)
        draw_poly(pen, [(x0, y1 - c * 0.6), (x0 + c * 0.6, y1), (x0 + sw, y1), (x0 + sw, y1 - c * 0.6)])
        draw_poly(pen, [(x1 - c * 0.6, y1), (x1, y1 - c * 0.6), (x1 - sw, y1 - c * 0.6), (x1 - sw, y1)])
        # Mid bar
        rect(pen, x0 + c * 0.5, my - sh * 0.46, x1 - c * 0.5, my + sh * 0.46)
        draw_poly(pen, [(x0, my + sh * 0.15), (x0 + c * 0.5, my - sh * 0.46), (x0 + sw, my - sh * 0.46), (x0 + sw, my + sh * 0.46)])
        draw_poly(pen, [(x1 - sw, my + sh * 0.46), (x1 - c * 0.5, my + sh * 0.46), (x1, my - sh * 0.15), (x1 - sw, my - sh * 0.46)])
        # Bottom right vertical + bottom bar
        rect(pen, x1 - sw, y0 + c * 0.5, x1, my - sh * 0.1)
        rect(pen, x0, y0 + c * 0.5, x0 + sw, y0 + sh + c * 0.55)
        rect(pen, x0 + c * 0.6, y0, x1 - c * 0.6, y0 + sh)
        draw_poly(pen, [(x0, y0 + c * 0.6), (x0 + sw, y0 + c * 0.6), (x0 + sw, y0), (x0 + c * 0.6, y0)])
        draw_poly(pen, [(x1 - sw, y0 + c * 0.6), (x1, y0 + c * 0.6), (x1 - c * 0.6, y0), (x1 - sw, y0)])
    elif ch == "T":
        rect(pen, x0, y1 - sh, x1, y1)
        rect(pen, mx - sw * 0.52, y0, mx + sw * 0.52, y1)
    elif ch == "U":
        rect(pen, x0, y0 + c, x0 + sw, y1)
        rect(pen, x1 - sw, y0 + c, x1, y1)
        draw_poly(pen, [
            (x0, y0 + c),
            (x0 + sw, y0 + c),
            (x0 + sw, y0 + sh),
            (x1 - sw, y0 + sh),
            (x1 - sw, y0 + c),
            (x1, y0 + c),
            (x1 - c, y0),
            (x0 + c, y0),
        ])
    elif ch == "V":
        diag_bar(pen, x0 + sw * 0.45, y1, mx, y0 + sh * 0.2, sw * 0.96)
        diag_bar(pen, x1 - sw * 0.45, y1, mx, y0 + sh * 0.2, sw * 0.96)
        rect(pen, mx - sw * 0.48, y0, mx + sw * 0.48, y0 + sh * 0.72)
    elif ch == "W":
        q1 = x0 + w * 0.26
        q3 = x1 - w * 0.26
        diag_bar(pen, x0 + sw * 0.36, y1, q1, y0 + sh * 0.2, sw * 0.84)
        diag_bar(pen, q1, y0 + sh * 0.2, mx, y0 + h * 0.60, sw * 0.80)
        diag_bar(pen, mx, y0 + h * 0.60, q3, y0 + sh * 0.2, sw * 0.80)
        diag_bar(pen, q3, y0 + sh * 0.2, x1 - sw * 0.36, y1, sw * 0.84)
    elif ch == "X":
        diag_bar(pen, x0 + sw * 0.42, y1, x1 - sw * 0.42, y0, sw * 0.96)
        diag_bar(pen, x1 - sw * 0.42, y1, x0 + sw * 0.42, y0, sw * 0.96)
    elif ch == "Y":
        diag_bar(pen, x0 + sw * 0.42, y1, mx, my - sh * 0.1, sw * 0.94)
        diag_bar(pen, x1 - sw * 0.42, y1, mx, my - sh * 0.1, sw * 0.94)
        rect(pen, mx - sw * 0.50, y0, mx + sw * 0.50, my + sh * 0.2)
    elif ch == "Z":
        rect(pen, x0, y1 - sh, x1, y1)
        rect(pen, x0, y0, x1, y0 + sh)
        diag_bar(pen, x1 - sw * 0.48, y1 - sh * 0.45, x0 + sw * 0.48, y0 + sh * 0.45, sw * 0.92)


def draw_digit(pen: TTGlyphPen, ch: str, x0: float, y0: float, x1: float, y1: float, sw: float, sh: float, cut: float, is_mono: bool) -> None:
    w = x1 - x0
    h = y1 - y0
    mx = (x0 + x1) * 0.5
    my = y0 + h * 0.50
    c = cut

    if ch == "0":
        chamfer_frame(pen, x0, y0, x1, y1, sw, sh, c * 1.2)
        if is_mono:
            diag_bar(pen, x0 + sw * 1.15, y0 + sh * 1.25, x1 - sw * 1.15, y1 - sh * 1.25, sw * 0.56)
        else:
            # Precision telemetry center dot inside display 0
            rect(pen, mx - sw * 0.34, my - sh * 0.42, mx + sw * 0.34, my + sh * 0.42, cut=8)
    elif ch == "1":
        cx = mx + sw * 0.15
        rect(pen, cx - sw * 0.52, y0, cx + sw * 0.52, y1)
        diag_bar(pen, x0 + w * 0.14, y1 - h * 0.18, cx - sw * 0.1, y1 - sh * 0.3, sw * 0.84)
        rect(pen, x0 + w * 0.12, y0, x1 - w * 0.08, y0 + sh * 0.92)
    elif ch == "2":
        draw_poly(pen, [(x0, y1 - c), (x0 + c, y1), (x1 - c, y1), (x1, y1 - c), (x1, my + sh * 0.15), (x1 - c * 0.7, my - sh * 0.45), (x0 + sw, my - sh * 0.45), (x0 + sw, y0 + sh), (x1, y0 + sh), (x1, y0), (x0, y0), (x0, my - sh * 0.1), (x0 + c * 0.7, my + sh * 0.45), (x1 - sw, my + sh * 0.45), (x1 - sw, y1 - sh), (x0 + sw, y1 - sh), (x0 + sw, y1 - sh - c * 0.55), (x0, y1 - sh - c * 0.55)])
    elif ch == "3":
        rect(pen, x0 + c * 0.6, y1 - sh, x1 - c * 0.6, y1)
        rect(pen, x0 + c * 0.6, y0, x1 - c * 0.6, y0 + sh)
        rect(pen, x0 + w * 0.24, my - sh * 0.44, x1 - sw * 0.4, my + sh * 0.44)
        rect(pen, x1 - sw, y0 + c * 0.6, x1, y1 - c * 0.6)
        rect(pen, x0, y1 - sh - c * 0.45, x0 + sw, y1 - c * 0.6)
        rect(pen, x0, y0 + c * 0.6, x0 + sw, y0 + sh + c * 0.45)
        draw_poly(pen, [(x0, y1 - c * 0.6), (x0 + c * 0.6, y1), (x0 + sw, y1), (x0 + sw, y1 - c * 0.6)])
        draw_poly(pen, [(x1 - c * 0.6, y1), (x1, y1 - c * 0.6), (x1 - sw, y1 - c * 0.6), (x1 - sw, y1)])
        draw_poly(pen, [(x0, y0 + c * 0.6), (x0 + sw, y0 + c * 0.6), (x0 + sw, y0), (x0 + c * 0.6, y0)])
        draw_poly(pen, [(x1 - sw, y0 + c * 0.6), (x1, y0 + c * 0.6), (x1 - c * 0.6, y0), (x1 - sw, y0)])
    elif ch == "4":
        bar_y = y0 + h * 0.30
        stem_x = x1 - sw * 1.45
        rect(pen, stem_x, y0, stem_x + sw, y1)
        rect(pen, x0, bar_y, x1, bar_y + sh)
        diag_bar(pen, x0 + sw * 0.46, bar_y + sh * 0.42, stem_x + sw * 0.4, y1 - sh * 0.2, sw * 0.90)
    elif ch == "5":
        rect(pen, x0, y1 - sh, x1, y1)
        rect(pen, x0, my - sh * 0.35, x0 + sw, y1)
        rect(pen, x0, my - sh * 0.35, x1 - c * 0.7, my + sh * 0.55)
        rect(pen, x1 - sw, y0 + c * 0.7, x1, my - sh * 0.15)
        draw_poly(pen, [(x1 - c * 0.7, my + sh * 0.55), (x1, my + sh * 0.55 - c * 0.7), (x1 - sw, my - sh * 0.35), (x1 - sw, my + sh * 0.55)])
        rect(pen, x0 + c * 0.7, y0, x1 - c * 0.7, y0 + sh)
        rect(pen, x0, y0 + c * 0.7, x0 + sw, y0 + sh + c * 0.45)
        draw_poly(pen, [(x0, y0 + c * 0.7), (x0 + sw, y0 + c * 0.7), (x0 + sw, y0), (x0 + c * 0.7, y0)])
        draw_poly(pen, [(x1 - sw, y0 + c * 0.7), (x1, y0 + c * 0.7), (x1 - c * 0.7, y0), (x1 - sw, y0)])
    elif ch == "6":
        chamfer_frame(pen, x0, y0, x1, my + sh * 0.52, sw, sh, c * 0.9)
        rect(pen, x0, my, x0 + sw, y1 - c)
        draw_poly(pen, [(x0, y1 - c), (x0 + c, y1), (x1 - c * 0.6, y1), (x1, y1 - c * 0.6), (x1, y1 - sh), (x0 + sw, y1 - sh), (x0 + sw, y1 - c)])
    elif ch == "7":
        rect(pen, x0, y1 - sh, x1, y1)
        rect(pen, x0, y1 - sh * 1.9, x0 + sw * 0.85, y1)
        diag_bar(pen, x1 - sw * 0.45, y1 - sh * 0.35, x0 + w * 0.36, y0, sw * 0.96)
    elif ch == "8":
        chamfer_frame(pen, x0 + sw * 0.14, my - sh * 0.44, x1 - sw * 0.14, y1, sw * 0.94, sh * 0.94, c * 0.85)
        chamfer_frame(pen, x0, y0, x1, my + sh * 0.44, sw, sh, c * 0.9)
    elif ch == "9":
        chamfer_frame(pen, x0, my - sh * 0.52, x1, y1, sw, sh, c * 0.9)
        rect(pen, x1 - sw, y0 + c, x1, my)
        draw_poly(pen, [(x0 + c * 0.6, y0), (x1 - c, y0), (x1, y0 + c), (x1 - sw, y0 + c), (x1 - sw, y0 + sh), (x0, y0 + sh), (x0, y0 + c * 0.6)])


def draw_symbol(pen: TTGlyphPen, ch: str, x0: float, y0: float, x1: float, y1: float, sw: float, sh: float, cut: float) -> None:
    w = x1 - x0
    h = y1 - y0
    mx = (x0 + x1) * 0.5
    my = y0 + h * 0.50
    c = cut

    if ch == ".":
        rect(pen, mx - sw * 0.56, y0, mx + sw * 0.56, y0 + sh * 1.15, cut=10)
    elif ch == ",":
        rect(pen, mx - sw * 0.52, y0, mx + sw * 0.52, y0 + sh * 1.1, cut=8)
        diag_bar(pen, mx + sw * 0.12, y0 + sh * 0.35, mx - sw * 0.45, y0 - sh * 1.25, sw * 0.58)
    elif ch == ":":
        rect(pen, mx - sw * 0.56, y0 + h * 0.16, mx + sw * 0.56, y0 + h * 0.16 + sh * 1.15, cut=10)
        rect(pen, mx - sw * 0.56, y0 + h * 0.62, mx + sw * 0.56, y0 + h * 0.62 + sh * 1.15, cut=10)
    elif ch == ";":
        rect(pen, mx - sw * 0.52, y0 + h * 0.62, mx + sw * 0.52, y0 + h * 0.62 + sh * 1.1, cut=10)
        rect(pen, mx - sw * 0.52, y0 + h * 0.16, mx + sw * 0.52, y0 + h * 0.16 + sh * 1.1, cut=8)
        diag_bar(pen, mx + sw * 0.1, y0 + h * 0.18, mx - sw * 0.45, y0 - sh * 0.9, sw * 0.55)
    elif ch == "!":
        rect(pen, mx - sw * 0.50, y0 + h * 0.26, mx + sw * 0.50, y1)
        rect(pen, mx - sw * 0.54, y0, mx + sw * 0.54, y0 + sh * 1.15, cut=10)
    elif ch == "?":
        draw_poly(pen, [(x0 + w * 0.12, y1 - c), (x0 + w * 0.12 + c, y1), (x1 - w * 0.12 - c, y1), (x1 - w * 0.12, y1 - c), (x1 - w * 0.12, my + sh * 0.15), (mx + sw * 0.5, my - sh * 0.55), (mx + sw * 0.5, y0 + h * 0.28), (mx - sw * 0.5, y0 + h * 0.28), (mx - sw * 0.5, my - sh * 0.2), (x1 - w * 0.12 - sw, my + sh * 0.35), (x1 - w * 0.12 - sw, y1 - sh), (x0 + w * 0.12 + sw, y1 - sh), (x0 + w * 0.12 + sw, y1 - sh - c * 0.6), (x0 + w * 0.12, y1 - sh - c * 0.6)])
        rect(pen, mx - sw * 0.54, y0, mx + sw * 0.54, y0 + sh * 1.15, cut=10)
    elif ch == "-":
        rect(pen, x0 + w * 0.10, my - sh * 0.48, x1 - w * 0.10, my + sh * 0.48)
    elif ch in ("—", "–"):
        pad = 0 if ch == "—" else w * 0.06
        rect(pen, x0 + pad, my - sh * 0.44, x1 - pad, my + sh * 0.44)
    elif ch == "_":
        rect(pen, x0, y0 - sh * 0.6, x1, y0 + sh * 0.35)
    elif ch == "+":
        rect(pen, x0 + w * 0.06, my - sh * 0.45, x1 - w * 0.06, my + sh * 0.45)
        rect(pen, mx - sw * 0.48, my - w * 0.44, mx + sw * 0.48, my + w * 0.44)
    elif ch == "=":
        rect(pen, x0 + w * 0.06, my + sh * 0.72, x1 - w * 0.06, my + sh * 1.56)
        rect(pen, x0 + w * 0.06, my - sh * 1.56, x1 - w * 0.06, my - sh * 0.72)
    elif ch == "/":
        diag_bar(pen, x0 + w * 0.16, y0 - sh * 0.45, x1 - w * 0.16, y1 + sh * 0.25, sw * 0.84)
    elif ch == "\\":
        diag_bar(pen, x0 + w * 0.16, y1 + sh * 0.25, x1 - w * 0.16, y0 - sh * 0.45, sw * 0.84)
    elif ch == "|":
        rect(pen, mx - sw * 0.44, y0 - sh * 0.6, mx + sw * 0.44, y1 + sh * 0.4)
    elif ch == "[":
        rect(pen, x0 + w * 0.22, y0 - sh * 0.45, x0 + w * 0.22 + sw * 0.88, y1 + sh * 0.35)
        rect(pen, x0 + w * 0.22, y1 - sh * 0.55, x1 - w * 0.14, y1 + sh * 0.35)
        rect(pen, x0 + w * 0.22, y0 - sh * 0.45, x1 - w * 0.14, y0 + sh * 0.45)
    elif ch == "]":
        rect(pen, x1 - w * 0.22 - sw * 0.88, y0 - sh * 0.45, x1 - w * 0.22, y1 + sh * 0.35)
        rect(pen, x0 + w * 0.14, y1 - sh * 0.55, x1 - w * 0.22, y1 + sh * 0.35)
        rect(pen, x0 + w * 0.14, y0 - sh * 0.45, x1 - w * 0.22, y0 + sh * 0.45)
    elif ch == "(":
        stroke_polyline(pen, [(x1 - w * 0.22, y1 + sh * 0.25), (x0 + w * 0.28, y1 - h * 0.22), (x0 + w * 0.28, y0 + h * 0.22), (x1 - w * 0.22, y0 - sh * 0.35)], sw * 0.84)
    elif ch == ")":
        stroke_polyline(pen, [(x0 + w * 0.22, y1 + sh * 0.25), (x1 - w * 0.28, y1 - h * 0.22), (x1 - w * 0.28, y0 + h * 0.22), (x0 + w * 0.22, y0 - sh * 0.35)], sw * 0.84)
    elif ch == "{":
        stroke_polyline(pen, [(x1 - w * 0.18, y1 + sh * 0.2), (mx, y1 - h * 0.12), (mx, my + sh * 0.5), (x0 + w * 0.18, my), (mx, my - sh * 0.5), (mx, y0 + h * 0.12), (x1 - w * 0.18, y0 - sh * 0.3)], sw * 0.78)
    elif ch == "}":
        stroke_polyline(pen, [(x0 + w * 0.18, y1 + sh * 0.2), (mx, y1 - h * 0.12), (mx, my + sh * 0.5), (x1 - w * 0.18, my), (mx, my - sh * 0.5), (mx, y0 + h * 0.12), (x0 + w * 0.18, y0 - sh * 0.3)], sw * 0.78)
    elif ch == "<":
        stroke_polyline(pen, [(x1 - w * 0.14, y0 + h * 0.80), (x0 + w * 0.14, my), (x1 - w * 0.14, y0 + h * 0.20)], sw * 0.84)
    elif ch == ">":
        stroke_polyline(pen, [(x0 + w * 0.14, y0 + h * 0.80), (x1 - w * 0.14, my), (x0 + w * 0.14, y0 + h * 0.20)], sw * 0.84)
    elif ch == "#":
        diag_bar(pen, x0 + w * 0.26, y0 + h * 0.08, x0 + w * 0.38, y1 - h * 0.06, sw * 0.74)
        diag_bar(pen, x1 - w * 0.38, y0 + h * 0.08, x1 - w * 0.26, y1 - h * 0.06, sw * 0.74)
        rect(pen, x0 + w * 0.06, my + h * 0.12, x1 - w * 0.06, my + h * 0.12 + sh * 0.78)
        rect(pen, x0 + w * 0.06, my - h * 0.18, x1 - w * 0.06, my - h * 0.18 + sh * 0.78)
    elif ch == "%":
        chamfer_frame(pen, x0 + w * 0.04, y1 - h * 0.38, x0 + w * 0.42, y1, sw * 0.65, sh * 0.65, 22)
        chamfer_frame(pen, x1 - w * 0.42, y0, x1 - w * 0.04, y0 + h * 0.38, sw * 0.65, sh * 0.65, 22)
        diag_bar(pen, x0 + w * 0.14, y0, x1 - w * 0.14, y1, sw * 0.74)
    elif ch == "*":
        r = w * 0.28
        cy = y1 - h * 0.24
        for ang in (0, 60, 120):
            rad = math.radians(ang)
            diag_bar(pen, mx - math.cos(rad) * r, cy - math.sin(rad) * r, mx + math.cos(rad) * r, cy + math.sin(rad) * r, sw * 0.62)
    elif ch == "×":
        r = w * 0.28
        diag_bar(pen, mx - r, my - r, mx + r, my + r, sw * 0.76)
        diag_bar(pen, mx - r, my + r, mx + r, my - r, sw * 0.76)
    elif ch == "·":
        rect(pen, mx - sw * 0.54, my - sh * 0.56, mx + sw * 0.54, my + sh * 0.56, cut=16)
    elif ch == "•":
        rect(pen, mx - sw * 0.84, my - sh * 0.88, mx + sw * 0.84, my + sh * 0.88, cut=28)
    elif ch == "°":
        r = sw * 1.38
        cy = y1 - r - 12
        chamfer_frame(pen, mx - r, cy - r, mx + r, cy + r, sw * 0.62, sh * 0.62, r * 0.42)
    elif ch == "'":
        rect(pen, mx - sw * 0.44, y1 - h * 0.34, mx + sw * 0.44, y1)
    elif ch == '"':
        rect(pen, mx - sw * 1.1, y1 - h * 0.34, mx - sw * 0.28, y1)
        rect(pen, mx + sw * 0.28, y1 - h * 0.34, mx + sw * 1.1, y1)
    elif ch == "`":
        diag_bar(pen, mx - sw * 0.55, y1, mx + sw * 0.45, y1 - h * 0.26, sw * 0.66)
    elif ch == "^":
        stroke_polyline(pen, [(x0 + w * 0.16, y1 - h * 0.32), (mx, y1), (x1 - w * 0.16, y1 - h * 0.32)], sw * 0.78)
    elif ch == "~":
        stroke_polyline(pen, [(x0 + w * 0.08, my - h * 0.04), (x0 + w * 0.34, my + h * 0.08), (x1 - w * 0.34, my - h * 0.08), (x1 - w * 0.08, my + h * 0.04)], sw * 0.74)
    elif ch == "$":
        draw_capital(pen, "S", x0 + w * 0.04, y0 + h * 0.08, x1 - w * 0.04, y1 - h * 0.08, sw * 0.9, sh * 0.9, cut * 0.85, False)
        rect(pen, mx - sw * 0.38, y0 - sh * 0.5, mx + sw * 0.38, y1 + sh * 0.5)
    elif ch == "&":
        chamfer_frame(pen, x0, y0, x1 - w * 0.16, my + sh * 0.25, sw * 0.88, sh * 0.88, cut * 0.8)
        chamfer_frame(pen, x0 + w * 0.12, my - sh * 0.1, x1 - w * 0.22, y1, sw * 0.84, sh * 0.84, cut * 0.8)
        diag_bar(pen, x0 + w * 0.20, my + sh * 0.2, x1 - w * 0.04, y0, sw * 0.86)
    elif ch == "@":
        chamfer_frame(pen, x0, y0, x1, y1, sw * 0.76, sh * 0.76, cut * 1.15)
        chamfer_frame(pen, x0 + w * 0.26, y0 + h * 0.24, x1 - w * 0.24, y1 - h * 0.24, sw * 0.68, sh * 0.68, cut * 0.6)
    elif ch == "→":
        rect(pen, x0 + w * 0.04, my - sh * 0.42, x1 - w * 0.16, my + sh * 0.42)
        stroke_polyline(pen, [(x1 - w * 0.34, my + h * 0.24), (x1 - w * 0.08, my), (x1 - w * 0.34, my - h * 0.24)], sw * 0.78)
    elif ch == "←":
        rect(pen, x0 + w * 0.16, my - sh * 0.42, x1 - w * 0.04, my + sh * 0.42)
        stroke_polyline(pen, [(x0 + w * 0.34, my + h * 0.24), (x0 + w * 0.08, my), (x0 + w * 0.34, my - h * 0.24)], sw * 0.78)
    elif ch == "↑":
        rect(pen, mx - sw * 0.42, y0 + h * 0.08, mx + sw * 0.42, y1 - h * 0.12)
        stroke_polyline(pen, [(mx - w * 0.26, y1 - h * 0.30), (mx, y1 - h * 0.06), (mx + w * 0.26, y1 - h * 0.30)], sw * 0.78)
    elif ch == "↓":
        rect(pen, mx - sw * 0.42, y0 + h * 0.12, mx + sw * 0.42, y1 - h * 0.08)
        stroke_polyline(pen, [(mx - w * 0.26, y0 + h * 0.30), (mx, y0 + h * 0.06), (mx + w * 0.26, y0 + h * 0.30)], sw * 0.78)
    elif ch == "∞":
        chamfer_frame(pen, x0, my - h * 0.22, mx + sw * 0.42, my + h * 0.22, sw * 0.78, sh * 0.78, 36)
        chamfer_frame(pen, mx - sw * 0.42, my - h * 0.22, x1, my + h * 0.22, sw * 0.78, sh * 0.78, 36)
    else:
        rect(pen, x0 + w * 0.15, my - sh * 0.45, x1 - w * 0.15, my + sh * 0.45)


def advance_for(ch: str, is_mono: bool) -> int:
    if is_mono:
        return 600
    if ch == " ":
        return 290
    if ch in "Iil!|.,:;'`·":
        return 300
    if ch in "1[]()":
        return 420
    if ch in "MWmw∞—":
        return 740
    if ch in "OQGD@#%":
        return 640
    if ch.islower():
        return 540
    return 600


def build_glyph(ch: str, is_mono: bool):
    pen = TTGlyphPen(None)
    adv = advance_for(ch, is_mono)
    if ch == " ":
        return pen.glyph(), adv

    pad_x = 58 if is_mono else 46
    if ch in "Iil!|.,:;'`·" and not is_mono:
        pad_x = 40
    x0 = pad_x
    x1 = adv - pad_x

    sw = 76 if is_mono else 92
    sh = 72 if is_mono else 86
    cut = 62 if is_mono else 82

    if ch.isupper():
        draw_capital(pen, ch, x0, BASE, x1, CAP, sw, sh, cut, is_display=not is_mono)
    elif ch.islower():
        # Geometric small-caps aerospace HUD lowercase (crisp, readable in mixed-case telemetry labels)
        draw_capital(pen, ch.upper(), x0 + 6, BASE, x1 - 6, XH + 26, sw * 0.86, sh * 0.84, cut * 0.78, is_display=not is_mono)
    elif ch.isdigit():
        draw_digit(pen, ch, x0, BASE, x1, CAP, sw, sh, cut, is_mono=is_mono)
    else:
        draw_symbol(pen, ch, x0, BASE, x1, CAP, sw, sh, cut)

    return pen.glyph(), adv


def build_font(family_name: str, is_mono: bool, weight_class: int) -> tuple[Path, int]:
    glyph_order = [".notdef"] + [f"uni{ord(c):04X}" for c in CHARS]

    # .notdef box
    notdef_pen = TTGlyphPen(None)
    chamfer_frame(notdef_pen, 60, 0, 540, CAP, 64, 64, 40)
    glyphs = {".notdef": notdef_pen.glyph()}
    metrics = {".notdef": (600, 60)}
    cmap: dict[int, str] = {}

    for ch in CHARS:
        gname = f"uni{ord(ch):04X}"
        g, adv = build_glyph(ch, is_mono=is_mono)
        glyphs[gname] = g
        metrics[gname] = (adv, 0)
        cmap[ord(ch)] = gname

    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(glyph_order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT)
    fb.setupNameTable(
        {
            "familyName": family_name,
            "styleName": "Regular",
            "fullName": f"{family_name} Regular",
            "psName": f"{family_name.replace(' ', '')}-Regular",
            "version": "Version 2.0",
        }
    )
    fb.setupOS2(
        sTypoAscender=ASCENT,
        sTypoDescender=DESCENT,
        usWinAscent=ASCENT,
        usWinDescent=abs(DESCENT),
        usWeightClass=weight_class,
        sxHeight=XH,
        sCapHeight=CAP,
    )
    fb.setupPost(isFixedPitch=1 if is_mono else 0, keepGlyphNames=True)
    now = timestampNow()
    fb.setupHead(created=now, modified=now, unitsPerEm=UPM)

    out_path = OUT_DIR / f"{family_name}.woff2"
    fb.font.flavor = "woff2"
    fb.save(str(out_path))

    raw = out_path.read_bytes()
    if raw[:4] != b"wOF2":
        raise RuntimeError(f"{out_path.name} is NOT a valid WOFF2 binary (magic={raw[:4]!r})")

    # Validate round-trip load and ensure every non-space glyph has non-empty contours
    check = TTFont(str(out_path))
    glyf = check["glyf"]
    best_cmap = check["cmap"].getBestCmap() or {}
    empty = []
    for cp, gn in best_cmap.items():
        if cp == 32:
            continue
        g_obj = glyf[gn]
        g_obj.expand(glyf)
        if g_obj.numberOfContours <= 0:
            empty.append(hex(cp))
    check.close()
    if empty:
        raise RuntimeError(f"{family_name}: empty non-space glyphs {empty}")

    return out_path, len(glyph_order)


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    CSS_OUT.parent.mkdir(parents=True, exist_ok=True)

    built = [
        build_font("AstraHUD-Display", is_mono=False, weight_class=600),
        build_font("AstraHUD-Telemetry", is_mono=True, weight_class=500),
    ]

    css_lines = [
        "/* Auto-generated offline bespoke WOFF2 HUD fonts for Ad Astra // LONE TRAIL */",
    ]
    for path, count in built:
        b64 = base64.b64encode(path.read_bytes()).decode("ascii")
        css_lines.append(
            f"@font-face {{\n"
            f"  font-family: '{path.stem}';\n"
            f"  src: url('data:font/woff2;base64,{b64}') format('woff2');\n"
            f"  font-weight: 400 700;\n"
            f"  font-style: normal;\n"
            f"  font-display: swap;\n"
            f"}}"
        )
        print(f"[hud-fonts] {path.name}: {path.stat().st_size:,} bytes, {count} glyphs (magic=wOF2)")

    CSS_OUT.write_text("\n".join(css_lines) + "\n", encoding="utf-8")
    print(f"[hud-fonts] emitted {CSS_OUT.relative_to(ROOT)} ({CSS_OUT.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
