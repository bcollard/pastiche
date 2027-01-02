#!/usr/bin/env python3
"""Draw the website's desktop wallpaper: a fan of pasted sheets.

    python3 website/scripts/make_wallpaper.py

Writes website/assets/wallpaper-{light,dark}.svg. The fan opens from the lower
right, so it sits behind the popup and leaves the left side calm for the text.
"""
import os

W, H = 2400, 1500
PIVOT = (2080, 1560)
SHEET_W, SHEET_H, RADIUS = 760, 1330, 84
ANGLES = (-64, -47, -30, -13, 4, 21)
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets")

# One (top, bottom) pair per sheet, back to front.
THEMES = {
    "light": {
        "sky": ("#c3cdfb", "#e3e4fb", "#fbe6da"),
        "edge": ("#ffffff", .55),
        "shadow": ("#2a2f7a", .28),
        "sheets": [("#aab6fb", "#7f8ef2"), ("#8f9ef8", "#6373ec"), ("#7385f5", "#4a58d8"),
                   ("#5c70f2", "#383d9e"), ("#ffb48f", "#f5774a"), ("#ffe1cd", "#ffb48f")],
    },
    "dark": {
        "sky": ("#0b0c1e", "#14153a", "#2a1a38"),
        "edge": ("#ffffff", .16),
        "shadow": ("#000000", .5),
        "sheets": [("#23275e", "#15173a"), ("#2d3380", "#1a1d4c"), ("#3b45a8", "#22266a"),
                   ("#5263e6", "#2c3190"), ("#d9683f", "#7a2c2c"), ("#f4a27c", "#a8473a")],
    },
}

for name, t in THEMES.items():
    a, b, c = t["sky"]
    edge, edge_o = t["edge"]
    shade, shade_o = t["shadow"]
    defs = [f'<linearGradient id="s" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="{a}"/>'
            f'<stop offset=".6" stop-color="{b}"/><stop offset="1" stop-color="{c}"/></linearGradient>',
            '<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="34"/></filter>']
    body = []
    rect = f'x="{-SHEET_W // 2}" y="{-SHEET_H}" width="{SHEET_W}" height="{SHEET_H}" rx="{RADIUS}"'
    for i, (angle, (top, bottom)) in enumerate(zip(ANGLES, t["sheets"])):
        defs.append(f'<linearGradient id="g{i}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="{top}"/>'
                    f'<stop offset=".8" stop-color="{bottom}"/></linearGradient>')
        body.append(f'<g transform="rotate({angle})">'
                    f'<rect {rect} fill="{shade}" opacity="{shade_o}" filter="url(#b)"/>'
                    f'<rect {rect} fill="url(#g{i})" stroke="{edge}" stroke-opacity="{edge_o}" stroke-width="2"/></g>')
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
           f'preserveAspectRatio="xMidYMid slice"><defs>{"".join(defs)}</defs>'
           f'<path fill="url(#s)" d="M0 0h{W}v{H}H0z"/>'
           f'<g transform="translate({PIVOT[0]} {PIVOT[1]})">{"".join(body)}</g></svg>\n')
    with open(os.path.join(OUT, f"wallpaper-{name}.svg"), "w", encoding="utf-8") as f:
        f.write(svg)
