from pathlib import Path
from random import Random
from PIL import Image, ImageFilter

CELL = 64
KINDS = ['grass', 'hill', 'mountain', 'beach', 'forest', 'river', 'lake', 'ocean']
RAMPS = {
    'grass': ((86, 124, 70), (150, 159, 91), 24, 48, (7, 7)),
    'hill': ((104, 108, 70), (177, 164, 99), 25, 49, (7, 5)),
    'mountain': ((72, 84, 84), (179, 183, 169), 28, 54, (9, 7)),
    'beach': ((180, 151, 85), (241, 211, 139), 22, 43, (7, 5)),
    'forest': ((34, 82, 49), (100, 133, 72), 28, 55, (8, 8)),
    'river': ((68, 126, 136), (155, 203, 199), 18, 38, (10, 4)),
    'lake': ((66, 119, 135), (151, 201, 200), 17, 36, (7, 5)),
    'ocean': ((45, 100, 124), (137, 188, 195), 18, 39, (11, 4)),
}

def tileable_field(seed: int, size: tuple[int, int]) -> Image.Image:
    width, height = size
    rng = Random(seed)
    values = [[rng.randrange(36, 220) for _ in range(width - 1)] for _ in range(height - 1)]
    pixels = []
    for y in range(height):
        source_y = y % (height - 1)
        for x in range(width): pixels.append(values[source_y][x % (width - 1)])
    small = Image.new('L', (width, height)); small.putdata(pixels)
    return small.resize((CELL, CELL), Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(2.2))

def mix(a: int, b: int, t: float) -> int: return round(a + (b - a) * t)

atlas = Image.new('RGBA', (CELL * len(KINDS), CELL), (0, 0, 0, 0))
for index, kind in enumerate(KINDS):
    low, high, alpha_low, alpha_high, field_size = RAMPS[kind]
    field = tileable_field(9001 + index * 7919, field_size)
    output = Image.new('RGBA', (CELL, CELL))
    rgba = []
    for value in field.get_flattened_data():
        t = value / 255
        rgba.append((mix(low[0], high[0], t), mix(low[1], high[1], t), mix(low[2], high[2], t), mix(alpha_low, alpha_high, t)))
    output.putdata(rgba)
    atlas.alpha_composite(output, (index * CELL, 0))

out = Path(__file__).resolve().parents[1] / 'public' / 'assets' / 'terrain-atlas.png'
out.parent.mkdir(parents=True, exist_ok=True)
atlas.save(out, optimize=True)
# Neutral-ground QA composite makes low-alpha structure inspectable without a black transparency preview.
qa = Image.new('RGB', atlas.size, (137, 142, 103)); qa.paste(atlas, mask=atlas.getchannel('A'))
qa_path = out.parents[2] / '.hermes' / 'qa' / 'terrain-atlas-qa.png'
qa_path.parent.mkdir(parents=True, exist_ok=True); qa.save(qa_path, optimize=True)
print(out)
