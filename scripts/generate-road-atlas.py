from pathlib import Path
from PIL import Image, ImageDraw

CELL = 64
SCALE = 4
HI = CELL * SCALE
ATLAS = Image.new('RGBA', (CELL * 16, CELL), (0, 0, 0, 0))
ENDPOINTS = {
    1: (HI // 2, 0),
    2: (HI, HI // 2),
    4: (HI // 2, HI),
    8: (0, HI // 2),
}
CENTER = (HI // 2, HI // 2)

for mask in range(16):
    shoulder_mask = Image.new('L', (HI, HI), 0)
    asphalt_mask = Image.new('L', (HI, HI), 0)
    shoulder = ImageDraw.Draw(shoulder_mask)
    asphalt = ImageDraw.Draw(asphalt_mask)
    branches = [point for bit, point in ENDPOINTS.items() if mask & bit]

    if not branches:
        shoulder.ellipse(tuple(value * SCALE for value in (12, 12, 52, 52)), fill=255)
        asphalt.ellipse(tuple(value * SCALE for value in (15, 15, 49, 49)), fill=255)
    else:
        for endpoint in branches:
            shoulder.line((*CENTER, *endpoint), fill=255, width=40 * SCALE)
            asphalt.line((*CENTER, *endpoint), fill=255, width=34 * SCALE)
        shoulder.ellipse(tuple(value * SCALE for value in (12, 12, 52, 52)), fill=255)
        asphalt.ellipse(tuple(value * SCALE for value in (15, 15, 49, 49)), fill=255)

    cell = Image.new('RGBA', (HI, HI), (0, 0, 0, 0))
    cell.paste((48, 52, 53, 255), mask=shoulder_mask)
    cell.paste((86, 90, 89, 255), mask=asphalt_mask)
    markings = ImageDraw.Draw(cell)
    for endpoint in branches:
        ex, ey = endpoint
        for start, end in ((0.38, 0.57), (0.76, 0.93)):
            x0 = CENTER[0] + (ex - CENTER[0]) * start
            y0 = CENTER[1] + (ey - CENTER[1]) * start
            x1 = CENTER[0] + (ex - CENTER[0]) * end
            y1 = CENTER[1] + (ey - CENTER[1]) * end
            markings.line((x0, y0, x1, y1), fill=(211, 195, 116, 255), width=2 * SCALE)

    cell = cell.resize((CELL, CELL), Image.Resampling.LANCZOS)
    ATLAS.alpha_composite(cell, (mask * CELL, 0))

out = Path(__file__).resolve().parents[1] / 'public' / 'assets' / 'road-atlas.png'
out.parent.mkdir(parents=True, exist_ok=True)
ATLAS.save(out, optimize=True)
print(out)
