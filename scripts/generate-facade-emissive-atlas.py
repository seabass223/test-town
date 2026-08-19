"""Generate the deterministic nighttime facade/emissive overlay atlas.

The art is original, uses only explicit geometry, and contains no text, logos,
noise, or stochastic detail. Every cell is rendered at 4x and downsampled once.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageDraw

CELL = 64
SCALE = 4
COLUMNS = 4
ROWS = 4
HI = CELL * SCALE
SEMANTICS = (
    "window-warm-sparse",
    "window-warm-bands",
    "window-cool-sparse",
    "window-cool-bands",
    "sign-cyan-wide",
    "sign-cyan-tall",
    "sign-magenta-wide",
    "sign-amber-wide",
    "rooftop-hvac-cluster",
    "rooftop-vent-bank",
    "rooftop-service-box",
    "rooftop-aerial-rail",
    "rail-amber-dashes",
    "rail-cyan-nodes",
    "rail-mixed-platform",
    "rail-safety-endcaps",
)

TRANSPARENT = (0, 0, 0, 0)
MOUNT = (13, 23, 31, 238)
MOUNT_EDGE = (39, 57, 65, 255)
ROOF = (27, 39, 46, 250)
ROOF_EDGE = (71, 87, 91, 255)
WARM = (255, 187, 91, 255)
WARM_SOFT = (222, 119, 58, 112)
COOL = (104, 231, 239, 255)
COOL_SOFT = (34, 143, 171, 104)
CYAN = (79, 236, 239, 255)
MAGENTA = (222, 89, 169, 255)
AMBER = (255, 176, 70, 255)


def q(value: int) -> int:
    return value * SCALE


def box(coords: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    return tuple(q(value) for value in coords)  # type: ignore[return-value]


def rounded(draw: ImageDraw.ImageDraw, coords: tuple[int, int, int, int], radius: int, fill: tuple[int, ...]) -> None:
    draw.rounded_rectangle(box(coords), radius=q(radius), fill=fill)


def panel(draw: ImageDraw.ImageDraw, coords: tuple[int, int, int, int], color: tuple[int, int, int, int]) -> None:
    x0, y0, x1, y1 = coords
    rounded(draw, (x0 - 3, y0 - 3, x1 + 3, y1 + 3), 4, (*color[:3], 38))
    rounded(draw, (x0 - 1, y0 - 1, x1 + 1, y1 + 1), 3, MOUNT)
    rounded(draw, coords, 2, (*color[:3], 154))
    rounded(draw, (x0 + 2, y0 + 2, x1 - 2, y1 - 2), 1, color)
    draw.line((q(x0 + 3), q(y0 + 2), q(x1 - 3), q(y0 + 2)), fill=(*color[:3], 190), width=q(1))


def draw_windows(draw: ImageDraw.ImageDraw, warm: bool, bands: bool) -> None:
    core, soft = (WARM, WARM_SOFT) if warm else (COOL, COOL_SOFT)
    rows = ((9, 14, (0, 1, 3, 4, 6)), (25, 30, (0, 2, 3, 6)), (42, 47, (1, 2, 4, 5, 6)))
    if bands:
        rows = ((9, 14, (0, 1, 2, 4, 5, 6)), (24, 29, (0, 1, 3, 4, 6)), (39, 44, (1, 2, 3, 5, 6)), (52, 56, (0, 2, 3, 4, 6)))
    widths = (5, 6, 5, 7, 5, 6, 5)
    gap = 2
    for row_index, (y0, y1, active) in enumerate(rows):
        x = 5 + (row_index % 2)
        for index, width in enumerate(widths):
            if index in active:
                rounded(draw, (x - 1, y0 - 1, x + width + 1, y1 + 1), 1, soft)
                rounded(draw, (x, y0, x + width, y1), 1, core)
                draw.rectangle(box((x + 1, y0 + 1, x + width - 1, y0 + 2)), fill=(*core[:3], 184))
            x += width + gap


def rooftop_base(draw: ImageDraw.ImageDraw) -> None:
    rounded(draw, (5, 39, 59, 55), 3, ROOF)
    draw.line(box((8, 40, 56, 40)), fill=ROOF_EDGE, width=q(1))


def build_cells() -> list[Image.Image]:
    cells: list[Image.Image] = []
    for index, semantic in enumerate(SEMANTICS):
        image = Image.new("RGBA", (HI, HI), TRANSPARENT)
        draw = ImageDraw.Draw(image, "RGBA")
        if index < 4:
            draw_windows(draw, warm=index < 2, bands=index % 2 == 1)
        elif semantic == "sign-cyan-wide":
            panel(draw, (8, 22, 56, 41), CYAN)
        elif semantic == "sign-cyan-tall":
            panel(draw, (22, 7, 42, 57), CYAN)
        elif semantic == "sign-magenta-wide":
            panel(draw, (9, 23, 55, 40), MAGENTA)
            draw.rectangle(box((30, 25, 33, 38)), fill=(35, 26, 45, 180))
        elif semantic == "sign-amber-wide":
            panel(draw, (7, 24, 57, 40), AMBER)
            draw.rectangle(box((12, 29, 52, 31)), fill=(255, 221, 141, 210))
        elif semantic == "rooftop-hvac-cluster":
            rooftop_base(draw)
            rounded(draw, (10, 27, 28, 47), 2, MOUNT_EDGE)
            rounded(draw, (12, 29, 26, 45), 1, (49, 66, 72, 255))
            draw.ellipse(box((15, 32, 23, 40)), fill=(20, 31, 37, 255), outline=ROOF_EDGE, width=q(1))
            rounded(draw, (35, 31, 53, 48), 2, (43, 58, 64, 255))
            draw.line(box((39, 34, 49, 34)), fill=ROOF_EDGE, width=q(1))
        elif semantic == "rooftop-vent-bank":
            rooftop_base(draw)
            for x, height in ((12, 14), (25, 19), (38, 12), (49, 17)):
                draw.rectangle(box((x, 40 - height, x + 6, 44)), fill=(37, 51, 58, 255), outline=ROOF_EDGE, width=q(1))
                draw.rectangle(box((x - 1, 40 - height, x + 7, 40 - height + 3)), fill=(58, 76, 81, 255))
        elif semantic == "rooftop-service-box":
            rooftop_base(draw)
            rounded(draw, (16, 17, 49, 48), 2, (43, 57, 63, 255))
            draw.line(box((18, 18, 47, 18)), fill=ROOF_EDGE, width=q(2))
            draw.rectangle(box((35, 28, 44, 47)), fill=(18, 29, 35, 255))
            draw.rectangle(box((20, 25, 30, 31)), fill=(77, 94, 95, 255))
        elif semantic == "rooftop-aerial-rail":
            rooftop_base(draw)
            draw.line(box((12, 20, 12, 45)), fill=ROOF_EDGE, width=q(2))
            draw.line(box((52, 20, 52, 45)), fill=ROOF_EDGE, width=q(2))
            draw.line(box((12, 22, 52, 22)), fill=(88, 105, 106, 255), width=q(2))
            for x in (19, 28, 37, 46):
                draw.line(box((x, 22, x, 29)), fill=(67, 84, 88, 255), width=q(1))
        else:
            # Rail cells intentionally meet both horizontal boundaries for seamless strips.
            draw.rectangle(box((0, 26, 64, 38)), fill=(18, 29, 36, 245))
            draw.line(box((0, 27, 64, 27)), fill=(63, 78, 82, 255), width=q(2))
            draw.line(box((0, 37, 64, 37)), fill=(8, 17, 23, 255), width=q(2))
            if semantic == "rail-amber-dashes":
                for x in (5, 20, 35, 50):
                    rounded(draw, (x, 30, x + 8, 34), 1, WARM_SOFT)
                    rounded(draw, (x + 1, 30, x + 7, 33), 1, AMBER)
            elif semantic == "rail-cyan-nodes":
                for x in (8, 24, 40, 56):
                    draw.ellipse(box((x - 3, 29, x + 3, 35)), fill=COOL_SOFT)
                    draw.rectangle(box((x - 1, 30, x + 1, 34)), fill=CYAN)
            elif semantic == "rail-mixed-platform":
                for x, color in ((5, AMBER), (18, AMBER), (38, CYAN), (51, AMBER)):
                    rounded(draw, (x, 30, x + 8, 34), 1, color)
                draw.line(box((27, 30, 34, 30)), fill=(115, 132, 132, 255), width=q(1))
            else:
                rounded(draw, (1, 29, 10, 35), 1, AMBER)
                rounded(draw, (54, 29, 63, 35), 1, AMBER)
                for x in (21, 31, 41):
                    draw.rectangle(box((x, 31, x + 3, 34)), fill=(77, 92, 94, 255))

        image = image.resize((CELL, CELL), Image.Resampling.LANCZOS)
        # PNG decoders may expose RGB under fully transparent antialias pixels. Normalize it.
        pixels = [(0, 0, 0, 0) if a == 0 else (r, g, b, a) for r, g, b, a in image.get_flattened_data()]
        image.putdata(pixels)
        cells.append(image)
    return cells


def make_atlas(cells: list[Image.Image]) -> Image.Image:
    atlas = Image.new("RGBA", (CELL * COLUMNS, CELL * ROWS), TRANSPARENT)
    for index, cell in enumerate(cells):
        atlas.alpha_composite(cell, ((index % COLUMNS) * CELL, (index // COLUMNS) * CELL))
    return atlas


def make_qa(cells: list[Image.Image]) -> Image.Image:
    margin, label_height, display = 12, 14, 128
    width = margin * 2 + COLUMNS * display
    height = margin * 2 + ROWS * (display + label_height)
    qa = Image.new("RGB", (width, height), (11, 19, 27))
    draw = ImageDraw.Draw(qa)
    for index, cell in enumerate(cells):
        col, row = index % COLUMNS, index // COLUMNS
        x, y = margin + col * display, margin + row * (display + label_height)
        for yy in range(0, display, 16):
            for xx in range(0, display, 16):
                shade = 42 if (xx // 16 + yy // 16) % 2 == 0 else 54
                draw.rectangle((x + xx, y + yy, x + xx + 15, y + yy + 15), fill=(shade, shade + 4, shade + 7))
        enlarged = cell.resize((display, display), Image.Resampling.NEAREST)
        qa.paste(enlarged, (x, y), enlarged)
        draw.rectangle((x, y, x + display - 1, y + display - 1), outline=(99, 117, 120), width=1)
        draw.text((x + 3, y + display + 2), f"{index:02d} {SEMANTICS[index]}", fill=(204, 214, 210))
    return qa


def verify(cells: list[Image.Image], atlas: Image.Image) -> dict[str, object]:
    assert atlas.mode == "RGBA"
    assert atlas.size == (CELL * COLUMNS, CELL * ROWS)
    transparent_rgb_violations = 0
    partial_alpha = 0
    isolated_strong_pixels = 0
    cell_stats = []
    for index, cell in enumerate(cells):
        px = cell.load()
        nonzero = partial = edge = 0
        for y in range(CELL):
            for x in range(CELL):
                r, g, b, a = px[x, y]
                if a == 0 and (r or g or b):
                    transparent_rgb_violations += 1
                if a:
                    nonzero += 1
                    if x in (0, CELL - 1) or y in (0, CELL - 1):
                        edge += 1
                if 0 < a < 255:
                    partial += 1
                if a >= 192:
                    neighbors = sum(
                        px[nx, ny][3] >= 64
                        for nx in range(max(0, x - 1), min(CELL, x + 2))
                        for ny in range(max(0, y - 1), min(CELL, y + 2))
                        if (nx, ny) != (x, y)
                    )
                    if neighbors == 0:
                        isolated_strong_pixels += 1
        assert nonzero > 100, SEMANTICS[index]
        assert partial > 0, SEMANTICS[index]
        if index < 12:
            assert edge == 0, f"unexpected cell-edge alpha: {SEMANTICS[index]}"
        else:
            assert any(px[0, y][3] for y in range(CELL)), SEMANTICS[index]
            assert any(px[CELL - 1, y][3] for y in range(CELL)), SEMANTICS[index]
            assert not any(px[x, 0][3] or px[x, CELL - 1][3] for x in range(CELL)), SEMANTICS[index]
        partial_alpha += partial
        cell_stats.append({"index": index, "semantic": SEMANTICS[index], "nonzeroAlpha": nonzero, "partialAlpha": partial, "edgeAlpha": edge})
    assert transparent_rgb_violations == 0
    assert isolated_strong_pixels == 0
    return {
        "mode": atlas.mode,
        "size": list(atlas.size),
        "cellSize": CELL,
        "columns": COLUMNS,
        "rows": ROWS,
        "transparentRgbViolations": transparent_rgb_violations,
        "isolatedStrongPixels": isolated_strong_pixels,
        "partialAlphaPixels": partial_alpha,
        "cells": cell_stats,
    }


def write_assets(output_dir: Path) -> dict[str, object]:
    cells = build_cells()
    atlas = make_atlas(cells)
    stats = verify(cells, atlas)
    qa = make_qa(cells)
    output_dir.mkdir(parents=True, exist_ok=True)
    atlas_path = output_dir / "facade-emissive-atlas.png"
    qa_path = output_dir / "facade-emissive-atlas-qa.png"
    manifest_path = output_dir / "facade-emissive-atlas.json"
    atlas.save(atlas_path, optimize=True)
    qa.save(qa_path, optimize=True)
    manifest = {
        "asset": atlas_path.name,
        "qaComposite": qa_path.name,
        "cellSize": CELL,
        "columns": COLUMNS,
        "rows": ROWS,
        "semantics": list(SEMANTICS),
        "sha256": hashlib.sha256(atlas_path.read_bytes()).hexdigest(),
        "verification": stats,
    }
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8", newline="\n")
    return manifest


def main() -> None:
    default_output = Path(__file__).resolve().parents[1] / "public" / "assets"
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", type=Path, default=default_output)
    args = parser.parse_args()
    manifest = write_assets(args.output_dir.resolve())
    print(json.dumps(manifest, sort_keys=True))


if __name__ == "__main__":
    main()
