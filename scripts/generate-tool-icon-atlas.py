from pathlib import Path
from PIL import Image, ImageDraw

CELL_W, CELL_H = 28, 24
COLS = 7
TOOLS = [
    'road', 'rail', 'bulldoze-up', 'bulldoze-down', 'bulldoze-level', 'delete', 'power',
    'water', 'water-pump', 'water-tower', 'residential', 'commercial', 'industrial', 'upgrade',
    'school', 'police', 'fire', 'clinic', 'solar', 'wind', 'grid-monitor',
    'scope',
]
OUT = Path(__file__).resolve().parents[1] / 'public' / 'assets' / 'tool-icons.png'

INK = '#10272c'
DEEP = '#18343a'
EDGE = '#6f9389'
CREAM = '#e9dfb7'
AMBER = '#f1c75b'
CYAN = '#5ed6df'
CYAN_HI = '#c3f2eb'
BLUE = '#4d88a7'
GREEN = '#67ad72'
RED = '#cf5e4f'
ORANGE = '#e6964b'
STEEL = '#9cafaa'


def base(bg='#35575a'):
    im = Image.new('RGBA', (CELL_W, CELL_H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 27, 23), fill=INK)
    d.rectangle((1, 1, 26, 22), fill=bg)
    d.line((2, 2, 25, 2), fill=EDGE)
    d.line((2, 2, 2, 21), fill='#55766f')
    d.line((2, 21, 25, 21), fill='#203b3f')
    return im, d


def road():
    im, d = base('#455255')
    d.rectangle((2, 7, 25, 17), fill='#202d31')
    d.rectangle((2, 8, 25, 16), fill='#61696a')
    d.line((2, 8, 25, 8), fill=STEEL)
    for x in (4, 11, 18): d.rectangle((x, 11, x + 4, 12), fill=AMBER)
    return im


def rail():
    im, d = base('#34474d')
    for y in (4, 8, 12, 16, 20): d.rectangle((4, y, 23, y + 1), fill='#9b6d42')
    d.rectangle((7, 2, 10, 21), fill=INK); d.rectangle((8, 2, 9, 21), fill='#d8ddd2')
    d.rectangle((18, 2, 21, 21), fill=INK); d.rectangle((19, 2, 20, 21), fill='#d8ddd2')
    return im


def terrain(mode):
    im, d = base('#66523b')
    top = '#d6bd78'; side = '#9a7044'; shadow = '#65472f'
    if mode == 'up':
        d.polygon([(3,16),(14,10),(25,16),(14,22)], fill=shadow)
        d.polygon([(4,14),(14,9),(24,14),(14,19)], fill=top)
        d.polygon([(9,11),(11,11),(11,7),(8,7),(14,2),(20,7),(17,7),(17,11)], fill=INK)
        d.polygon([(11,10),(13,10),(13,6),(11,6),(14,4),(17,6),(15,6),(15,10)], fill=CREAM)
    elif mode == 'down':
        d.polygon([(3,8),(14,3),(25,8),(14,13)], fill=top)
        d.polygon([(4,10),(14,15),(24,10),(24,15),(14,21),(4,15)], fill=shadow)
        d.polygon([(9,8),(17,8),(17,12),(20,12),(14,18),(8,12),(11,12),(11,8)], fill=INK)
        d.polygon([(11,9),(15,9),(15,13),(17,13),(14,16),(11,13),(13,13),(13,9)], fill=CREAM)
    else:
        d.polygon([(3,17),(8,12),(13,16),(18,11),(25,17),(14,22)], fill=shadow)
        d.polygon([(5,16),(8,14),(13,18),(18,13),(23,16),(14,20)], fill=top)
        d.rectangle((2, 6, 25, 13), fill=INK)
        d.rectangle((4, 8, 23, 11), fill=AMBER)
        d.rectangle((11, 8, 17, 11), fill=CYAN_HI)
        d.rectangle((13, 9, 15, 10), fill='#37717a')
    return im


def delete():
    im, d = base('#6d403b')
    d.polygon([(4,15),(10,11),(15,14),(20,10),(25,15),(15,21)], fill=INK)
    d.polygon([(6,15),(10,13),(15,16),(20,12),(23,15),(15,19)], fill='#9a8060')
    d.line((6,4,22,20), fill=INK, width=6)
    d.line((22,4,6,20), fill=INK, width=6)
    d.line((7,5,21,19), fill=RED, width=3)
    d.line((21,5,7,19), fill=RED, width=3)
    return im


def power():
    im, d = base('#5c5535')
    d.line((14, 4, 14, 21), fill=INK, width=4); d.line((14, 5, 14, 20), fill=CREAM, width=2)
    d.rectangle((5, 5, 23, 8), fill=INK); d.rectangle((6, 6, 22, 6), fill=AMBER)
    for x in (7,14,21): d.rectangle((x, 7, x+1, 9), fill=CYAN_HI)
    d.line((3, 3, 8, 6), fill=AMBER); d.line((20, 6, 25, 3), fill=AMBER)
    return im


def water():
    im, d = base('#285664')
    pts = [(7,4),(7,15),(21,15)]
    d.line(pts, fill=INK, width=9)
    d.line(pts, fill=CYAN, width=5)
    d.line([(8,5),(8,13),(21,13)], fill=CYAN_HI, width=1)
    d.rectangle((3,3,11,6), fill=INK); d.rectangle((4,4,10,5), fill=CYAN_HI)
    d.rectangle((19,11,24,19), fill=INK); d.rectangle((20,12,23,18), fill=CYAN)
    return im


def pump():
    im, d = base('#27505a')
    d.rectangle((5,19,22,21), fill=INK); d.rectangle((8,17,17,19), fill=STEEL)
    d.rectangle((8,8,16,18), fill=INK); d.rectangle((10,9,14,17), fill='#72a4a8')
    d.line((4,4,15,7), fill=INK, width=4); d.line((5,4,15,7), fill=CREAM, width=2)
    d.rectangle((13,5,17,9), fill=INK)
    d.line((15,10,21,10,21,14,25,14), fill=INK, width=5)
    d.line((16,11,20,11,20,15,24,15), fill=CYAN_HI, width=2)
    d.rectangle((22,17,24,19), fill=CYAN)
    return im


def tower():
    im, d = base('#314d57')
    d.rectangle((5,3,22,10), fill=INK); d.rectangle((7,4,20,8), fill='#7aa7ad')
    d.line((8,4,19,4), fill=CYAN_HI)
    d.rectangle((11,6,16,7), fill=CYAN)
    d.rectangle((4,8,23,11), fill=INK); d.rectangle((6,9,21,9), fill=STEEL)
    d.line((9,11,7,21), fill=CREAM, width=2); d.line((19,11,21,21), fill=CREAM, width=2)
    d.line((9,14,20,18), fill=STEEL); d.line((19,14,8,18), fill=STEEL)
    d.rectangle((5,20,10,21), fill=INK); d.rectangle((18,20,23,21), fill=INK)
    return im


def residential():
    im, d = base('#486341')
    d.rectangle((5,10,22,20), fill=INK); d.rectangle((7,11,20,19), fill='#d7c89d')
    d.polygon([(3,11),(14,3),(25,11)], fill=INK); d.polygon([(6,10),(14,5),(22,10)], fill='#a85a47')
    d.rectangle((9,13,12,16), fill=BLUE); d.rectangle((15,13,19,19), fill='#744b3b')
    return im


def commercial():
    im, d = base('#2c5368')
    d.rectangle((5,3,22,21), fill=INK); d.rectangle((7,5,20,19), fill='#5b94af')
    d.rectangle((8,6,19,9), fill='#b9e2df')
    d.rectangle((6,11,21,14), fill=INK)
    for x, c in ((7,CREAM),(10,RED),(13,CREAM),(16,RED),(19,CREAM)): d.rectangle((x,12,x+2,14), fill=c)
    d.rectangle((9,15,13,19), fill='#d7e5d5'); d.rectangle((15,15,19,19), fill='#254958')
    return im


def industrial():
    im, d = base('#5c4938')
    d.rectangle((4,11,24,20), fill=INK)
    d.polygon([(5,11),(9,7),(12,11),(16,7),(19,11),(23,8),(23,19),(5,19)], fill='#b07847')
    d.rectangle((5,4,9,13), fill=INK); d.rectangle((6,5,8,12), fill='#765044')
    d.rectangle((18,13,21,16), fill='#ffd26a'); d.rectangle((11,14,14,19), fill='#394d52')
    d.rectangle((4,3,10,5), fill=INK)
    return im


def upgrade():
    im, d = base('#4e543f')
    d.rectangle((3,15,11,21), fill=INK); d.rectangle((5,16,9,19), fill='#83918b')
    d.rectangle((17,10,25,21), fill=INK); d.rectangle((19,12,23,19), fill=BLUE)
    d.rectangle((20,14,22,16), fill=CYAN_HI)
    d.polygon([(8,13),(11,13),(11,8),(8,8),(14,2),(20,8),(17,8),(17,14),(11,14),(11,11),(8,11)], fill=INK)
    d.polygon([(11,11),(13,11),(13,7),(11,7),(14,4),(17,7),(15,7),(15,12),(13,12),(13,9),(11,9)], fill=AMBER)
    return im


def school():
    im, d = base('#5b5042')
    d.rectangle((3,12,25,21), fill=INK); d.rectangle((5,13,23,19), fill='#d7c89d')
    d.polygon([(3,12),(8,8),(12,12)], fill=INK); d.polygon([(16,12),(21,8),(25,12)], fill=INK)
    d.rectangle((10,6,18,20), fill=INK); d.rectangle((12,8,16,18), fill='#ead9a8')
    d.polygon([(9,7),(14,2),(19,7)], fill=INK); d.polygon([(12,6),(14,4),(16,6)], fill='#945149')
    d.rectangle((13,9,15,11), fill=AMBER); d.rectangle((13,15,15,19), fill='#63443b')
    d.line((5,2,5,13), fill=CREAM, width=2); d.polygon([(6,2),(15,5),(6,8)], fill=AMBER)
    return im


def police():
    im, d = base('#274a66')
    d.polygon([(14,3),(23,6),(21,15),(14,21),(7,15),(5,6)], fill=INK)
    d.polygon([(14,5),(21,7),(19,14),(14,18),(9,14),(7,7)], fill='#80aabd')
    d.polygon([(14,7),(16,11),(20,11),(17,14),(18,17),(14,15),(10,17),(11,14),(8,11),(12,11)], fill=AMBER)
    return im


def fire():
    im, d = base('#6b3633')
    d.polygon([(15,2),(22,9),(23,15),(19,21),(10,21),(5,15),(7,9),(11,13),(11,7)], fill=INK)
    d.polygon([(15,4),(20,10),(20,16),(17,19),(11,19),(8,15),(9,11),(13,15),(13,8)], fill=ORANGE)
    d.polygon([(15,10),(18,14),(16,18),(12,17),(12,14)], fill=CREAM)
    return im


def clinic():
    im, d = base('#33635d')
    d.rectangle((4,6,24,21), fill=INK); d.rectangle((6,8,22,19), fill='#9dc6b6')
    d.rectangle((11,8,17,18), fill=INK); d.rectangle((8,11,20,16), fill=INK)
    d.rectangle((13,9,15,17), fill='#f3e7cf'); d.rectangle((9,13,19,14), fill='#f3e7cf')
    d.rectangle((13,10,15,16), fill=RED); d.rectangle((10,13,18,14), fill=RED)
    d.rectangle((13,17,16,20), fill='#2a5351')
    d.rectangle((7,4,21,7), fill=INK); d.rectangle((9,5,19,6), fill=CYAN_HI)
    return im


def solar():
    im, d = base('#223f59')
    d.ellipse((20,2,25,7), fill=AMBER)
    d.polygon([(4,8),(21,6),(24,17),(7,20)], fill=INK)
    d.polygon([(6,9),(20,8),(22,16),(8,18)], fill='#2e7898')
    d.line((13,8,15,17), fill=CYAN_HI); d.line((7,13,21,12), fill=CYAN_HI)
    d.line((12,18,11,21), fill=STEEL); d.line((18,17,20,20), fill=STEEL)
    return im


def wind():
    im, d = base('#456466')
    d.line((14,9,14,21), fill=INK, width=4); d.line((14,10,14,21), fill=CREAM, width=2)
    d.ellipse((11,7,16,12), fill=INK); d.rectangle((13,9,14,10), fill=AMBER)
    d.polygon([(13,8),(5,3),(4,5),(11,10)], fill=CREAM)
    d.polygon([(15,9),(22,3),(24,5),(16,11)], fill=CREAM)
    d.polygon([(13,11),(8,20),(11,21),(15,12)], fill=CREAM)
    d.rectangle((8,20,20,21), fill=INK)
    return im


def grid_monitor():
    im, d = base('#243d4b')
    d.rectangle((2,3,25,19), fill=CREAM); d.rectangle((4,5,23,17), fill=INK); d.rectangle((6,7,21,15), fill='#102b34')
    for x in (9,13,17): d.line((x,8,x,14), fill='#28505a')
    for y in (10,13): d.line((7,y,20,y), fill='#28505a')
    d.line([(7,14),(10,12),(12,14),(15,9),(18,11),(21,7)], fill=CYAN, width=2)
    d.rectangle((18,6,21,9), fill=AMBER)
    d.rectangle((11,19,16,21), fill=INK); d.rectangle((7,21,20,22), fill=INK)
    return im


def scope():
    im, d = base('#314957')
    d.ellipse((4, 3, 19, 18), fill=INK)
    d.ellipse((7, 6, 16, 15), fill=CYAN_HI)
    d.ellipse((9, 8, 14, 13), fill='#315f72')
    d.rectangle((17, 16, 24, 20), fill=INK)
    d.line((17, 16, 24, 22), fill=INK, width=4)
    d.line((17, 16, 23, 21), fill=AMBER, width=2)
    return im


renderers = [road, rail, lambda: terrain('up'), lambda: terrain('down'), lambda: terrain('level'), delete, power,
             water, pump, tower, residential, commercial, industrial, upgrade,
             school, police, fire, clinic, solar, wind, grid_monitor, scope]

atlas = Image.new('RGBA', (CELL_W * COLS, CELL_H * 4), (0, 0, 0, 0))
for index, renderer in enumerate(renderers):
    atlas.alpha_composite(renderer(), ((index % COLS) * CELL_W, (index // COLS) * CELL_H))

OUT.parent.mkdir(parents=True, exist_ok=True)
atlas.save(OUT, optimize=False, compress_level=9)
print(f'{OUT} {atlas.size[0]}x{atlas.size[1]} {len(TOOLS)} icons')
