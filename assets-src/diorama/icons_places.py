"""Buildings, places and vehicles."""
import math

from mathutils import Vector

from icon_kit import *  # noqa: F401,F403 (shapes and paints)
from lib import ball, box, cyl, group, raw_mesh, put, tube, mat


def small_house(g, wall='#f6e3bd', roof='#c9553b', w=1.3, x=0.0, z=0.0):
    box((w, 0.9, 0.9), (x, 0, z - 0.45), wall, bevel=0.06, parent=g)
    r = turned((x, 0, z), parent=g)
    roof_x(w, 0.9, 0.7, roof, 0.0, r, over=0.13)
    box((w * 0.22, 0.07, 0.48), (x, -0.46, z - 0.66), WOOD_DEEP, bevel=0.02, parent=g)
    for s in (-1, 1):
        window(x + s * w * 0.31, z - 0.4, w * 0.16, 0.22, -0.46, g)


def house():
    g = group((0, 0, 0), -0.48)
    small_house(g)
    box((0.22, 0.22, 0.5), (0.36, 0.18, 0.55), '#a8533f', bevel=0.04, parent=g)


def houses():
    g = group((0, 0, 0), -0.4)
    small_house(turned((-0.5, 0.2, 0.15), parent=g), '#dfeaf0', '#54698c', 0.9)
    small_house(turned((0.42, -0.35, -0.15), parent=g), '#f6e3bd', '#c9553b', 0.95)


def shop():
    g = group((0, 0, 0), -0.4)
    box((1.6, 0.9, 1.2), (0, 0, -0.2), '#f6e3bd', bevel=0.08, parent=g)
    box((1.72, 1.02, 0.28), (0, 0, 0.54), TEAL, bevel=0.08, parent=g)
    for i in range(6):
        x = -0.7 + i * 0.28
        c = RED if i % 2 == 0 else WHITE
        box((0.28, 0.52, 0.1), (x, -0.62, 0.17), c, bevel=0.035, rot=(math.radians(30), 0, 0), parent=g)
        ball(0.14, (x, -0.85, 0.04), c, (1, 0.45, 0.85), parent=g)
    box((0.4, 0.07, 0.62), (-0.42, -0.46, -0.48), WOOD_DEEP, bevel=0.03, parent=g)
    window(0.32, -0.36, 0.56, 0.4, -0.46, g)


def factory():
    g = group((0, 0, 0), -0.35)
    box((1.6, 0.9, 0.82), (0, 0, -0.5), '#dd9a6c', bevel=0.06, parent=g)
    for i in range(3):
        x = -0.53 + i * 0.53
        shape([(x - 0.27, -0.12), (x + 0.27, -0.12), (x + 0.27, 0.26)], 0.92, '#8fa4b8', 0.04, parent=g)
    cyl(0.18, 1.25, (0.6, 0.2, 0.22), '#c9553b', r_top=0.14, bevel=0.03, parent=g)
    cyl(0.17, 0.14, (0.6, 0.2, 0.8), WHITE, bevel=0.03, parent=g)
    for x, z, r in ((0.72, 1.06, 0.17), (0.94, 1.22, 0.22), (1.14, 1.34, 0.14)):
        ball(r, (x, 0.2, z), '#e9ecef', parent=g)
    for x in (-0.54, -0.12, 0.3):
        window(x, -0.52, 0.22, 0.24, -0.46, g, '#ffd873', WOOD_DEEP)


def landmark():
    g = group((0, 0, 0), -0.28)
    box((1.8, 0.95, 0.16), (0, 0, -0.82), '#cfc7b4', bevel=0.04, parent=g)
    box((1.64, 0.85, 0.14), (0, 0, -0.68), '#e4ddcc', bevel=0.04, parent=g)
    box((1.36, 0.4, 0.86), (0, 0.18, -0.2), '#d9d0bc', bevel=0.03, parent=g)
    for i in range(4):
        cyl(0.11, 0.86, (-0.6 + i * 0.4, -0.27, -0.2), WHITE, bevel=0.02, parent=g)
    box((1.68, 0.88, 0.17), (0, 0, 0.32), WHITE, bevel=0.04, parent=g)
    shape([(-0.9, 0.4), (0.9, 0.4), (0, 0.92)], 0.82, '#e4ddcc', 0.05, parent=g)
    disc(0.13, 0.07, metal(GOLD), (0, -0.43, 0.59), 0.02, g)


def crane():
    g = group((0, 0, 0), -0.18)
    box((0.72, 0.5, 0.2), (-0.45, 0, -0.95), '#6b6f75', bevel=0.05, parent=g)
    yellow = shiny('#f2b52a', 0.45)
    for s in (-1, 1):
        box((0.1, 0.1, 1.75), (-0.45 + s * 0.15, 0, -0.05), yellow, bevel=0.02, parent=g)
    for k in range(5):
        capsule([(-0.6, 0, -0.76 + k * 0.34), (-0.3, 0, -0.48 + k * 0.34)], 0.032, yellow, g)
    box((2.0, 0.18, 0.18), (0.14, 0, 0.88), yellow, bevel=0.04, parent=g)
    box((0.11, 0.11, 0.38), (-0.45, 0, 1.08), yellow, bevel=0.03, parent=g)
    capsule([(-0.45, 0, 1.26), (0.92, 0, 0.94)], 0.022, INK, g)
    capsule([(-0.45, 0, 1.26), (-0.82, 0, 0.94)], 0.022, INK, g)
    box((0.34, 0.34, 0.28), (-0.82, 0, 0.68), '#6b6f75', bevel=0.05, parent=g)
    box((0.36, 0.32, 0.34), (-0.2, -0.06, 0.62), TEAL, bevel=0.06, parent=g)
    capsule([(0.84, 0, 0.8), (0.84, 0, 0.2)], 0.02, INK, g)
    box((0.46, 0.34, 0.3), (0.84, 0, 0.04), RED, bevel=0.05, parent=g)


def city():
    g = group((0, 0, 0), -0.32)
    for x, h, w, c in ((-0.6, 1.2, 0.5, '#8fa4b8'), (0.04, 1.86, 0.56, TEAL), (0.64, 1.46, 0.5, CORAL)):
        box((w, 0.55, h), (x, 0, -0.95 + h / 2), c, bevel=0.06, parent=g)
        rows = int(h / 0.3)
        for k in range(rows):
            for s in (-1, 1):
                box((0.12, 0.05, 0.14), (x + s * w * 0.2, -0.29, -0.78 + k * 0.3), '#ffe9a6', bevel=0.02, parent=g)
    box((2.0, 0.8, 0.14), (0, 0, -1.0), LEAF, bevel=0.04, parent=g)


def school():
    g = group((0, 0, 0), -0.3)
    box((1.72, 0.8, 0.8), (0, 0, -0.55), '#e3a071', bevel=0.06, parent=g)
    roof_x(1.72, 0.8, 0.45, '#7b4a3a', -0.16, g, over=0.08)
    box((0.62, 0.86, 1.3), (0, -0.04, -0.3), '#eab083', bevel=0.05, parent=g)
    roof_x(0.62, 0.86, 0.46, '#7b4a3a', 0.34, g, over=0.08, y=-0.04)
    disc(0.17, 0.07, WHITE, (0, -0.48, 0.1), 0.02, g)
    box((0.03, 0.03, 0.12), (0, -0.53, 0.15), INK, bevel=0, parent=g)
    box((0.1, 0.03, 0.03), (0.04, -0.53, 0.1), INK, bevel=0, parent=g)
    box((0.3, 0.07, 0.44), (0, -0.48, -0.73), WOOD_DEEP, bevel=0.02, parent=g)
    for x in (-0.62, 0.62):
        window(x, -0.48, 0.24, 0.3, -0.41, g)
    capsule([(0, 0, 0.72), (0, 0, 1.18)], 0.025, GREY, g)
    shape([(0, 1.18), (0.36, 1.08), (0, 0.96)], 0.05, RED, 0.01, parent=g)


def hospital():
    g = group((0, 0, 0), -0.32)
    box((1.7, 0.85, 1.1), (0, 0, -0.35), WHITE, bevel=0.08, parent=g)
    box((1.8, 0.95, 0.16), (0, 0, 0.24), '#7fb2c9', bevel=0.05, parent=g)
    box((0.84, 0.8, 0.5), (0, 0, 0.55), WHITE, bevel=0.08, parent=g)
    for w, h in ((0.4, 0.14), (0.14, 0.4)):
        box((w, 0.08, h), (0, -0.42, 0.55), shiny(RED), bevel=0.03, parent=g)
    box((0.42, 0.07, 0.5), (0, -0.44, -0.65), '#4f8fd0', bevel=0.03, parent=g)
    for x in (-0.56, 0.56):
        for z in (-0.1, -0.58):
            window(x, z, 0.26, 0.24, -0.43, g)


def office():
    g = group((0, 0, 0), -0.42)
    box((1.1, 0.8, 1.9), (0, 0, 0), '#8fb3d0', bevel=0.08, parent=g)
    box((1.2, 0.9, 0.14), (0, 0, 1.0), NAVY, bevel=0.04, parent=g)
    for k in range(5):
        for x in (-0.34, 0, 0.34):
            box((0.22, 0.06, 0.22), (x, -0.41, 0.72 - k * 0.32), shiny('#e8f6ff'), bevel=0.025, parent=g)
    box((0.34, 0.07, 0.3), (0, -0.42, -0.8), NAVY, bevel=0.03, parent=g)
    box((1.5, 1.0, 0.16), (0, 0, -1.02), STONE, bevel=0.04, parent=g)


def castle():
    g = group((0, 0, 0), -0.26)
    stone = '#d9d3c3'
    box((1.2, 0.6, 0.9), (0, 0, -0.45), stone, bevel=0.04, parent=g)
    for i in range(4):
        box((0.18, 0.6, 0.2), (-0.45 + i * 0.3, 0, 0.08), stone, bevel=0.03, parent=g)
    for s in (-1, 1):
        cyl(0.3, 1.5, (s * 0.72, -0.05, -0.16), stone, bevel=0.03, parent=g)
        cone(0.4, 0.62, shiny('#c9553b', 0.5), (s * 0.72, -0.05, 0.9), parent=g)
        box((0.1, 0.05, 0.22), (s * 0.72, -0.36, 0.2), NAVY, bevel=0.03, parent=g)
    shape(arc(0.22, 0, 180, 0, -0.56) + [(-0.22, -0.9), (0.22, -0.9)], 0.08, WOOD_DEEP, 0.02, loc=(0, -0.32, 0), parent=g)
    capsule([(0, 0, 0.1), (0, 0, 0.72)], 0.025, GREY, g)
    shape([(0, 0.72), (0.38, 0.6), (0, 0.48)], 0.05, YELLOW, 0.01, parent=g)


def tree_on(g, x, z, s=1.0, y=0.0, color=LEAF):
    cyl(0.07 * s, 0.4 * s, (x, y, z + 0.2 * s), WOOD_DEEP, parent=g)
    ball(0.3 * s, (x, y, z + 0.55 * s), color, parent=g)
    ball(0.2 * s, (x - 0.15 * s, y - 0.1 * s, z + 0.48 * s), color, parent=g)


def park():
    g = group((0, 0, 0), -0.2)
    shape(smooth([(-1.1, -0.35), (-0.55, 0.05), (0.05, -0.2), (0.6, 0.15), (1.1, -0.3), (1.0, -0.8), (-1.0, -0.8)]), 0.8, LEAF, 0.14, parent=g)
    shape(smooth([(-0.15, -0.28), (0.1, -0.4), (-0.12, -0.58), (0.36, -0.82), (-0.42, -0.82), (-0.46, -0.58), (-0.28, -0.42)]), 0.12, shiny(BLUE), 0.03, loc=(0, -0.42, 0), parent=g)
    tree_on(g, -0.62, -0.1, 1.25, -0.2, LEAF_DEEP)
    tree_on(g, 0.62, 0.0, 1.05, -0.2, '#9ccb5a')
    disc(0.2, 0.2, shiny(YELLOW), (0.16, 0.3, 0.62), 0.08, g)


def island():
    g = group((0, 0, 0), -0.15)
    lathe([(0.001, -1.0), (1.05, -0.98), (1.1, -0.86), (0.95, -0.8), (0.001, -0.8)], shiny('#5fb6d8'), parent=g, scale=(1, 0.7, 1))
    lathe([(0.8, -0.82), (0.6, -0.62), (0.3, -0.5), (0.001, -0.47)], '#eccf8f', parent=g, scale=(1, 0.75, 1))
    capsule([(-0.05, 0, -0.5), (0.04, 0, 0.0), (0.22, 0, 0.45)], 0.13, WOOD, g, end=0.08)
    for i, (dx, dz, c) in enumerate(((-0.75, 0.22, LEAF_DEEP), (-0.5, 0.62, LEAF), (0.1, 0.72, LEAF_DEEP), (0.72, 0.5, LEAF), (0.78, 0.06, LEAF_DEEP))):
        capsule([(0.22, 0, 0.5), (0.22 + dx * 0.55, -0.05, 0.5 + dz * 0.6 + 0.12), (0.22 + dx, -0.05, 0.5 + dz * 0.4)], 0.13, c, g, end=0.02)
    for x, z in ((0.14, 0.38), (0.34, 0.4)):
        ball(0.11, (x, -0.1, z), BROWN, parent=g)


def peak(g, x, y, r, h, color, snow=True):
    cone(r, h, color, (x, y, -0.9 + h / 2), parent=g)
    if snow:
        cone(r * 0.4 + 0.02, h * 0.4, WHITE, (x, y - 0.012, -0.9 + h * 0.8 + 0.01), parent=g)


def mountain_snow():
    g = group((0, 0, 0), -0.2)
    peak(g, -0.34, 0, 0.82, 1.7, '#8d8a93')
    peak(g, 0.5, -0.3, 0.66, 1.25, '#a29ca2')
    box((2.1, 1.1, 0.16), (0.05, -0.1, -0.96), LEAF, bevel=0.05, parent=g)


def mountain():
    g = group((0, 0, 0), -0.2)
    peak(g, -0.34, 0, 0.84, 1.66, '#a5805c', False)
    peak(g, 0.52, -0.3, 0.68, 1.2, '#bb9670', False)
    for x, z in ((-0.6, -0.5), (0.5, -0.62), (0.9, -0.74), (-0.1, -0.7)):
        ball(0.2, (x, -0.6, z), LEAF_DEEP, parent=g)
    box((2.1, 1.1, 0.16), (0.05, -0.1, -0.96), LEAF, bevel=0.05, parent=g)


def umbrella_top(g, loc, r, h, colors, n=8, rot=(0, 0, 0)):
    """A parasol: wedges of two colors in turn."""
    steps = 6
    verts, faces, index = [(0, 0, h)], [], []
    rings = 4
    for i in range(n * steps):
        a = TAU * i / (n * steps)
        for k in range(1, rings + 1):
            f = k / rings
            dip = 1 - 0.06 * (f ** 4) * abs(math.sin(math.pi * (i % steps) / steps))
            verts.append((r * f * math.cos(a), r * f * math.sin(a), h * (1 - f ** 2) * dip))
    for i in range(n * steps):
        j = (i + 1) % (n * steps)
        a, b = 1 + i * rings, 1 + j * rings
        faces.append((0, a, b))
        index.append((i // steps) % 2)
        for k in range(rings - 1):
            faces.append((a + k, a + k + 1, b + k + 1, b + k))
            index.append((i // steps) % 2)
    me = raw_mesh('parasol', verts, faces, True, [mat(c, 0.6) for c in colors], index)
    o = put(me, None, loc, rot, parent=g)
    return o


def beach():
    g = group((0, 0, 0), -0.2)
    lathe([(0.001, -1.0), (1.05, -0.98), (0.9, -0.82), (0.5, -0.74), (0.001, -0.72)], '#eccf8f', parent=g, scale=(1, 0.7, 1))
    capsule([(0.05, 0, -0.8), (-0.18, 0, 0.45)], 0.055, WHITE, g)
    umbrella_top(g, (-0.18, 0, 0.3), 0.96, 0.52, [RED, WHITE], rot=(0, math.radians(-11), 0))
    ball(0.09, (-0.29, 0, 0.85), YELLOW, parent=g)
    ball(0.25, (0.62, -0.35, -0.6), shiny(WHITE), parent=g)
    for a in (0, 2.1, 4.2):
        ring(0.25, 0.05, shiny(BLUE), (0.62, -0.35, -0.6), (0, 0, a), g, arc=math.pi, start=-math.pi / 2)


def bridge():
    g = group((0, 0, 0), -0.34)
    stone = '#cdbfa6'
    outline = [(-1.15, -0.75), (-1.15, 0.1), (1.15, 0.1), (1.15, -0.75), (0.72, -0.75)] + arc(0.72, 0, 180, 0, -0.75)[1:]
    shape(outline, 0.7, stone, 0.05, parent=g)
    box((2.4, 0.86, 0.16), (0, 0, 0.18), '#8a8178', bevel=0.04, parent=g)
    for i in range(6):
        box((0.1, 0.08, 0.3), (-1.0 + i * 0.4, -0.36, 0.4), stone, bevel=0.025, parent=g)
    box((2.3, 0.12, 0.1), (0, -0.36, 0.58), stone, bevel=0.03, parent=g)
    box((2.4, 0.9, 0.2), (0, 0.0, -0.86), shiny(BLUE), bevel=0.05, parent=g)


def anchor():
    steel = metal('#5f7f99')
    ring(0.2, 0.09, steel, (0, 0, 0.8))
    capsule([(0, 0, 0.6), (0, 0, -0.74)], 0.12, steel)
    capsule([(-0.46, 0, 0.34), (0.46, 0, 0.34)], 0.09, steel)
    ring(0.68, 0.12, steel, (0, 0, -0.08), arc=math.radians(150), start=math.radians(195))
    for s in (-1, 1):
        shape([(s * 0.9, -0.02), (s * 0.5, -0.26), (s * 0.66, -0.4), (s * 0.82, -0.36)], 0.22, steel, 0.05)


def golf():
    g = group((0, 0, 0), -0.2)
    lathe([(0.001, -0.95), (1.0, -0.94), (0.86, -0.8), (0.45, -0.72), (0.001, -0.7)], LEAF, parent=g, scale=(1, 0.7, 1))
    disc(0.17, 0.05, INK, (0.05, -0.2, -0.735), 0.01, g, rot=(0, 0, 0))
    capsule([(0.05, -0.2, -0.75), (0.05, -0.2, 0.9)], 0.035, WHITE, g)
    shape([(0.07, 0.92), (0.82, 0.66), (0.07, 0.38)], 0.07, shiny(RED), 0.02, loc=(0, -0.2, 0), parent=g)
    ball(0.17, (-0.5, -0.45, -0.58), shiny(WHITE), parent=g)


def ferris():
    pink = shiny('#e56f82', 0.45)
    ring(0.82, 0.055, pink, (0, 0, 0.12))
    ring(0.6, 0.035, pink, (0, 0, 0.12))
    for i in range(8):
        a = TAU * i / 8
        capsule([(0, 0, 0.12), (math.cos(a) * 0.82, 0, 0.12 + math.sin(a) * 0.82)], 0.028, WHITE)
        c = (YELLOW, TEAL, BLUE, CORAL)[i % 4]
        box((0.24, 0.2, 0.22), (math.cos(a) * 0.86, -0.08, 0.12 + math.sin(a) * 0.86 - 0.08), shiny(c, 0.4), bevel=0.08)
    disc(0.13, 0.2, metal(GOLD), (0, -0.05, 0.12), 0.05)
    for s in (-1, 1):
        capsule([(0, 0.06, 0.12), (s * 0.55, 0.06, -1.0)], 0.07, '#8fa4b8')
    box((1.6, 0.5, 0.14), (0, 0, -1.06), STONE, bevel=0.05)


def coaster():
    g = group((0, 0, 0), -0.22)
    red = shiny('#d9503a', 0.45)
    path = [(-1.15, 0, -0.5), (-0.8, 0, 0.35), (-0.35, 0, 0.62), (0.05, 0, -0.05), (0.4, 0, -0.5), (0.75, 0, -0.1), (1.15, 0, 0.2)]
    for y in (-0.16, 0.16):
        tube([(x, y, z) for x, _, z in path], 0.055, red, parent=g)
    for x, _, z in path[1:-1]:
        capsule([(x, 0, z - 0.06), (x, 0, -0.98)], 0.05, WHITE, g)
        capsule([(x, -0.16, z), (x, 0.16, z)], 0.035, WHITE, g)
    car = turned((-0.55, 0, 0.72), ry=math.radians(-20), parent=g)
    box((0.62, 0.44, 0.28), (0, 0, 0), shiny(TEAL), bevel=0.12, parent=car)
    for s in (-1, 1):
        ball(0.13, (s * 0.15, -0.02, 0.22), '#f2c097', parent=car)
    box((2.4, 0.7, 0.12), (0, 0, -1.02), LEAF, bevel=0.04, parent=g)


def cable_car():
    capsule([(-1.15, 0, 0.62), (1.15, 0, 1.0)], 0.035, INK)
    disc(0.12, 0.12, metal(SILVER), (0, 0, 0.84), 0.04)
    capsule([(0, 0, 0.8), (0, 0, 0.3)], 0.055, GREY)
    g = group((0, 0, -0.35), -0.4)
    box((1.25, 0.8, 1.05), (0, 0, 0), shiny(RED, 0.42), bevel=0.26, parent=g)
    box((1.33, 0.88, 0.16), (0, 0, 0.5), CREAM, bevel=0.07, parent=g)
    for x in (-0.33, 0.33):
        box((0.46, 0.08, 0.46), (x, -0.4, 0.1), shiny(SKY, 0.15), bevel=0.08, parent=g)
    box((0.08, 0.86, 0.46), (0.6, 0, 0.1), shiny(SKY, 0.15), bevel=0.02, parent=g)


def pirate_flag():
    capsule([(-0.85, 0, -1.0), (-0.85, 0, 0.9)], 0.07, WOOD_DEEP)
    ball(0.12, (-0.85, 0, 0.98), metal(GOLD))
    shape(smooth([(-0.8, 0.78), (-0.2, 0.92), (0.4, 0.72), (1.05, 0.82), (1.0, -0.4), (0.4, -0.5), (-0.2, -0.3), (-0.8, -0.44)], 4), 0.12, '#30323a', 0.03)
    ball(0.27, (0.12, -0.1, 0.34), WHITE, (1, 0.5, 0.95))
    box((0.26, 0.1, 0.18), (0.12, -0.12, 0.08), WHITE, bevel=0.05)
    for s in (-1, 1):
        ball(0.07, (0.12 + s * 0.11, -0.24, 0.34), '#30323a', (1, 0.5, 1.1))
        capsule([(0.12 - 0.42, -0.1, -0.02 - s * 0.0 + (s * 0.22 - 0.08)), (0.12 + 0.42, -0.1, -0.08 - s * 0.22)], 0.055, WHITE)


def pickaxe():
    g = turned((0, 0, 0), ry=math.radians(36))
    capsule([(0, 0, -1.0), (0, 0, 0.6)], 0.11, WOOD, g)
    capsule([(0, 0, -1.0), (0, 0, -0.62)], 0.14, WOOD_DEEP, g)
    steel = metal('#9aa2ab')
    capsule([(0, 0, 0.66), (-0.5, 0, 0.6), (-0.92, 0, 0.22)], 0.16, steel, g, end=0.025)
    capsule([(0, 0, 0.66), (0.5, 0, 0.6), (0.92, 0, 0.22)], 0.16, steel, g, end=0.025)
    box((0.34, 0.34, 0.36), (0, 0, 0.64), '#7d868f', bevel=0.08, parent=g)


# ---- vehicles ---------------------------------------------------------------
def car():
    g = group((0, 0, 0), -0.45)
    paint = shiny('#d9503a', 0.3)
    shape(rrect(1.96, 0.62, 0.26, 0, -0.18), 0.9, paint, 0.12, parent=g)
    shape(smooth([(-0.66, 0.08), (0.56, 0.08), (0.3, 0.56), (-0.02, 0.64), (-0.38, 0.56)], 5), 0.78, paint, 0.1, parent=g)
    glass = shiny('#a9dcf2', 0.15)
    shape([(-0.46, 0.14), (-0.08, 0.14), (-0.08, 0.48), (-0.32, 0.46)], 0.84, glass, 0.02, parent=g)
    shape([(0.04, 0.14), (0.4, 0.14), (0.22, 0.46), (0.04, 0.5)], 0.84, glass, 0.02, parent=g)
    for x in (-0.58, 0.58):
        for y in (-0.46, 0.46):
            wheel(x, y, -0.5, 0.29, g)
    ball(0.1, (0.94, -0.36, -0.1), glow('#ffe27a', 0.4), parent=g)
    ball(0.08, (-0.95, -0.36, -0.1), ORANGE, parent=g)


def racecar():
    g = group((0, 0, 0), -0.42)
    paint = shiny('#d9503a', 0.28)
    shape([(-1.05, -0.4), (1.15, -0.4), (1.12, -0.22), (0.5, 0.0), (-0.5, 0.08), (-1.05, 0.05)], 0.62, paint, 0.09, parent=g)
    ball(0.26, (-0.2, 0, 0.14), shiny(YELLOW), parent=g)
    box((0.22, 0.06, 0.1), (-0.06, -0.24, 0.16), INK, bevel=0.03, parent=g)
    box((0.34, 0.92, 0.09), (-0.98, 0, 0.42), paint, bevel=0.035, parent=g)
    for y in (-0.24, 0.24):
        box((0.1, 0.07, 0.4), (-0.95, y, 0.22), INK, bevel=0.02, parent=g)
    disc(0.17, 0.05, WHITE, (0.22, -0.33, -0.2), 0.01, g)
    for x in (-0.66, 0.72):
        for y in (-0.46, 0.46):
            wheel(x, y, -0.44, 0.34, g, 0.3)


def bus():
    g = group((0, 0, 0), -0.4)
    paint = shiny('#f4b526', 0.4)
    box((2.1, 0.86, 1.08), (0, 0, 0.04), paint, bevel=0.24, parent=g)
    for i in range(4):
        box((0.34, 0.07, 0.4), (-0.66 + i * 0.4, -0.43, 0.22), shiny('#a9dcf2', 0.15), bevel=0.06, parent=g)
    box((0.08, 0.6, 0.44), (1.05, 0, 0.22), shiny('#a9dcf2', 0.15), bevel=0.04, parent=g)
    box((2.14, 0.9, 0.14), (0, 0, -0.17), TEAL, bevel=0.05, parent=g)
    ball(0.1, (1.05, -0.28, -0.3), glow('#fff1b0', 0.4), parent=g)
    for x in (-0.65, 0.62):
        wheel(x, -0.42, -0.52, 0.29, g)
        wheel(x, 0.42, -0.52, 0.29, g)


def firetruck():
    g = group((0, 0, 0), -0.4)
    red = shiny('#d93f30', 0.38)
    box((1.4, 0.82, 0.66), (-0.36, 0, -0.14), red, bevel=0.12, parent=g)
    box((0.74, 0.86, 0.96), (0.72, 0, 0.01), red, bevel=0.2, parent=g)
    box((0.48, 0.07, 0.36), (0.74, -0.43, 0.18), shiny('#a9dcf2', 0.15), bevel=0.06, parent=g)
    box((0.07, 0.62, 0.38), (1.09, 0, 0.18), shiny('#a9dcf2', 0.15), bevel=0.04, parent=g)
    ball(0.13, (0.72, 0, 0.55), glow('#4aa8ff', 0.8), (1, 1, 0.8), parent=g)
    ladder = turned((-0.36, -0.1, 0.34), ry=math.radians(-9), parent=g)
    for z in (0, 0.26):
        capsule([(-0.78, 0, z), (0.72, 0, z)], 0.045, metal(SILVER), ladder)
    for i in range(7):
        capsule([(-0.66 + i * 0.22, 0, 0), (-0.66 + i * 0.22, 0, 0.26)], 0.032, metal(SILVER), ladder)
    box((1.44, 0.86, 0.12), (-0.36, 0, -0.18), YELLOW, bevel=0.04, parent=g)
    for x in (-0.72, 0.66):
        wheel(x, -0.42, -0.52, 0.29, g)
        wheel(x, 0.42, -0.52, 0.29, g)


def truck():
    g = group((0, 0, 0), -0.4)
    box((1.38, 0.84, 1.08), (-0.38, 0, 0.1), CREAM, bevel=0.14, parent=g)
    box((1.4, 0.86, 0.14), (-0.38, 0, 0.0), CORAL, bevel=0.04, parent=g)
    box((0.72, 0.82, 0.8), (0.74, 0, -0.06), shiny(TEAL, 0.38), bevel=0.22, parent=g)
    box((0.42, 0.07, 0.3), (0.78, -0.41, 0.08), shiny('#a9dcf2', 0.15), bevel=0.06, parent=g)
    box((0.07, 0.6, 0.32), (1.09, 0, 0.08), shiny('#a9dcf2', 0.15), bevel=0.04, parent=g)
    box((2.1, 0.7, 0.14), (0.06, 0, -0.48), INK, bevel=0.04, parent=g)
    for x in (-0.76, -0.14, 0.76):
        wheel(x, -0.42, -0.56, 0.27, g)
        wheel(x, 0.42, -0.56, 0.27, g)


def tractor():
    g = group((0, 0, 0), -0.38)
    green = shiny('#4f9a45', 0.42)
    box((1.0, 0.54, 0.46), (0.36, 0, -0.18), green, bevel=0.14, parent=g)
    box((0.72, 0.64, 0.3), (-0.42, 0, -0.18), green, bevel=0.1, parent=g)
    for x in (-0.72, -0.14):
        box((0.08, 0.6, 0.72), (x, 0, 0.32), INK, bevel=0.03, parent=g)
    box((0.86, 0.7, 0.13), (-0.43, 0, 0.74), shiny(YELLOW, 0.42), bevel=0.05, parent=g)
    box((0.5, 0.52, 0.5), (-0.43, 0, 0.3), shiny('#a9dcf2', 0.15), bevel=0.08, parent=g)
    capsule([(0.5, -0.1, 0.0), (0.5, -0.1, 0.52)], 0.07, '#6b6f75', g)
    for y in (-0.42, 0.42):
        wheel(-0.52, y, -0.36, 0.55, g, 0.26)
        wheel(0.66, y, -0.6, 0.31, g)
        disc(0.22, 0.07, YELLOW, (-0.52, y - 0.16 if y < 0 else y, -0.36), 0.02, g)


def train():
    g = group((0, 0, 0), -0.5)
    box((1.3, 1.3, 1.62), (0, 0.25, 0.08), shiny('#e9eef2', 0.35), bevel=0.42, parent=g)
    box((1.34, 1.34, 0.34), (0, 0.25, -0.38), shiny(TEAL, 0.4), bevel=0.12, parent=g)
    box((0.94, 0.1, 0.6), (0, -0.4, 0.4), shiny('#2f4766', 0.14), bevel=0.2, parent=g)
    for s in (-1, 1):
        ball(0.13, (s * 0.36, -0.42, -0.38), glow('#fff1b0', 0.6), (1, 0.6, 1), parent=g)
    box((1.16, 1.1, 0.24), (0, 0.25, -0.82), INK, bevel=0.08, parent=g)
    for s in (-1, 1):
        capsule([(s * 0.42, -0.65, -1.06), (s * 0.42, 0.9, -1.06)], 0.06, metal(SILVER), g)
    for y in (-0.5, -0.1, 0.3, 0.7):
        box((1.24, 0.14, 0.08), (0, y, -1.15), WOOD_DEEP, bevel=0.02, parent=g)


def station():
    g = group((0, 0, 0), -0.36)
    box((2.2, 1.1, 0.2), (0, 0, -0.9), STONE, bevel=0.05, parent=g)
    for x in (-0.85, 0.85):
        cyl(0.07, 1.3, (x, 0.2, -0.16), '#5f7f99', parent=g)
    shape([(-1.2, 0.46), (1.2, 0.46), (0.95, 0.9), (-0.95, 0.9)], 1.05, '#c9553b', 0.08, parent=g)
    box((1.15, 0.5, 0.86), (0, -0.16, -0.36), shiny('#e9eef2', 0.35), bevel=0.2, parent=g)
    box((1.18, 0.53, 0.18), (0, -0.16, -0.58), shiny(TEAL, 0.4), bevel=0.06, parent=g)
    for s in (-1, 1):
        box((0.4, 0.08, 0.34), (s * 0.26, -0.42, -0.2), shiny('#2f4766', 0.14), bevel=0.08, parent=g)
    disc(0.16, 0.08, WHITE, (0, -0.55, 0.68), 0.02, g)


def hull(g, color, top=0.0, low=-0.5, half=1.1, depth=0.7):
    shape([(-half, top), (half + 0.12, top), (half * 0.72, low), (-half * 0.78, low)], depth, shiny(color, 0.4), 0.14, parent=g)


def sea(g, z=-0.66, width=2.5):
    shape(smooth([(-width / 2, z + 0.1), (-width / 4, z + 0.2), (0, z + 0.08), (width / 4, z + 0.2), (width / 2, z + 0.08), (width / 2 - 0.1, z - 0.18), (-width / 2 + 0.1, z - 0.18)]), 0.9, shiny(BLUE, 0.3), 0.1, parent=g)


def ship():
    g = group((0, 0, 0), -0.32)
    hull(g, '#34506e', 0.02, -0.52)
    box((2.0, 0.74, 0.12), (0.04, 0, -0.34), RED, bevel=0.04, parent=g)
    box((1.1, 0.5, 0.36), (-0.24, 0, 0.22), WHITE, bevel=0.07, parent=g)
    box((0.62, 0.46, 0.3), (-0.32, 0, 0.54), WHITE, bevel=0.07, parent=g)
    for x in (-0.56, -0.24, 0.08):
        disc(0.08, 0.06, shiny(SKY, 0.15), (x, -0.26, 0.22), 0.01, g)
    cyl(0.17, 0.46, (-0.3, 0, 0.9), shiny(RED), bevel=0.05, parent=g)
    cyl(0.18, 0.12, (-0.3, 0, 1.08), INK, bevel=0.03, parent=g)
    for x, c in ((0.5, ORANGE), (0.82, TEAL)):
        box((0.3, 0.48, 0.28), (x, 0, 0.18), c, bevel=0.04, parent=g)
    sea(g)


def ferry():
    g = group((0, 0, 0), -0.32)
    hull(g, '#f2efe8', -0.02, -0.52)
    box((2.1, 0.74, 0.12), (0.04, 0, -0.3), TEAL, bevel=0.04, parent=g)
    box((1.7, 0.6, 0.38), (-0.04, 0, 0.2), WHITE, bevel=0.14, parent=g)
    box((1.2, 0.52, 0.3), (-0.12, 0, 0.54), WHITE, bevel=0.12, parent=g)
    for i in range(6):
        box((0.17, 0.06, 0.18), (-0.72 + i * 0.28, -0.31, 0.22), shiny('#3f78b0', 0.2), bevel=0.04, parent=g)
    for i in range(4):
        box((0.17, 0.06, 0.14), (-0.54 + i * 0.28, -0.27, 0.56), shiny('#3f78b0', 0.2), bevel=0.03, parent=g)
    cyl(0.14, 0.34, (-0.34, 0, 0.84), shiny(ORANGE), bevel=0.05, parent=g)
    sea(g)


def sailboat():
    g = group((0, 0, 0), -0.24)
    hull(g, '#b5572f', -0.36, -0.72, 0.9, 0.56)
    capsule([(0, 0, -0.36), (0, 0, 1.1)], 0.045, WOOD_DEEP, g)
    shape([(0.08, 1.02), (0.96, -0.2), (0.08, -0.2)], 0.09, WHITE, 0.03, parent=g)
    shape([(-0.08, 0.82), (-0.08, -0.2), (-0.72, -0.2)], 0.09, CORAL, 0.03, parent=g)
    shape([(0.02, 1.16), (0.34, 1.08), (0.02, 0.99)], 0.04, RED, 0.008, parent=g)
    sea(g, -0.84, 2.3)


def speedboat():
    g = group((0, 0, 0), -0.34)
    tip = turned((0, 0, 0), ry=math.radians(-8), parent=g)
    shape([(-1.0, 0.0), (1.25, 0.08), (0.62, -0.42), (-0.92, -0.42)], 0.72, shiny('#e9eef2', 0.3), 0.14, parent=tip)
    box((1.75, 0.76, 0.14), (-0.08, 0, -0.14), shiny(RED), bevel=0.05, parent=tip)
    shape([(-0.2, 0.06), (0.4, 0.07), (0.14, 0.4), (-0.18, 0.38)], 0.52, shiny('#6fb6d6', 0.15), 0.06, parent=tip)
    box((0.34, 0.4, 0.24), (-0.72, 0, 0.12), INK, bevel=0.08, parent=tip)
    sea(g, -0.6, 2.5)
    for x, z, r in ((-1.14, -0.3, 0.2), (-1.34, -0.44, 0.13), (-0.94, -0.42, 0.15)):
        ball(r, (x, -0.2, z), WHITE, parent=g)


def plane():
    g = turned((0, 0, 0), rz=math.radians(-26), ry=math.radians(-24), rx=math.radians(8))
    white = shiny('#eef1f4', 0.32)
    capsule([(-0.95, 0, 0.04), (-0.4, 0, 0), (0.88, 0, 0)], 0.25, white, g, end=0.25)
    shape([(-0.95, 0.06), (-1.2, 0.72), (-0.92, 0.72), (-0.52, 0.14)], 0.09, shiny(RED), 0.03, parent=g)
    wing = shiny('#5f9bd6', 0.38)
    for s in (-1, 1):
        shape([(0.3, 0.0), (-0.34, s * 1.18), (-0.62, s * 1.18), (-0.34, 0.0)], 0.09, wing, 0.03, rot=(math.pi / 2, 0, 0), parent=g)
        shape([(-0.72, 0.0), (-1.06, s * 0.5), (-1.18, s * 0.5), (-1.02, 0.0)], 0.07, wing, 0.02, rot=(math.pi / 2, 0, 0), parent=g)
        capsule([(-0.22, s * 0.52, -0.16), (0.14, s * 0.52, -0.16)], 0.11, '#6b6f75', g)
    for i in range(5):
        ball(0.06, (0.46 - i * 0.24, -0.23, 0.07), shiny('#2f4766', 0.14), parent=g)
    ball(0.17, (0.86, -0.04, 0.1), shiny('#2f4766', 0.14), (1, 1.1, 0.7), parent=g)


def rocket():
    g = turned((0, 0, 0), ry=math.radians(38))
    lathe([(0.001, -0.6), (0.3, -0.6), (0.44, -0.3), (0.45, 0.2), (0.36, 0.55)], shiny('#eef1f4', 0.3), parent=g)
    lathe([(0.36, 0.55), (0.2, 0.86), (0.001, 1.05)], shiny(RED), parent=g)
    for s in (-1, 1):
        shape([(s * 0.36, -0.14), (s * 0.78, -0.66), (s * 0.76, -0.84), (s * 0.28, -0.6)], 0.12, shiny(RED), 0.04, parent=g)
    shape([(-0.06, -0.2), (0.06, -0.2), (0.05, -0.68), (-0.05, -0.68)], 0.34, shiny(RED), 0.03, loc=(0, -0.36, 0), parent=g)
    ring(0.19, 0.05, metal(SILVER), (0, -0.45, 0.16), parent=g)
    disc(0.17, 0.08, shiny('#5fb6e8', 0.14), (0, -0.42, 0.16), 0.02, g)
    shape(smooth([(-0.24, -0.66), (0.24, -0.66), (0.16, -0.96), (0, -1.2), (-0.16, -0.96)]), 0.28, glow('#ff9a2a', 0.7), 0.1, parent=g)
    shape(smooth([(-0.12, -0.66), (0.12, -0.66), (0.07, -0.86), (0, -0.98), (-0.07, -0.86)]), 0.34, glow('#ffe36a', 0.9), 0.08, parent=g)


def ufo():
    g = turned((0, 0, 0), ry=math.radians(-12), rx=math.radians(6))
    lathe([(0.001, -0.3), (0.5, -0.26), (1.1, -0.02), (1.14, 0.04), (0.6, 0.22), (0.001, 0.26)], metal('#b9c0c9'), parent=g)
    ball(0.5, (0, 0, 0.24), shiny('#7fe0c4', 0.14), (1, 1, 0.88), parent=g)
    for i in range(8):
        a = TAU * i / 8 + 0.2
        ball(0.1, (math.cos(a) * 0.9, math.sin(a) * 0.9, 0.0), glow(YELLOW if i % 2 else CORAL, 0.8), parent=g)
    flat_ring(0.4, 0.05, glow('#aef0ff', 0.6), (0, 0, -0.32), g)
    for x, z in ((-0.3, -0.7), (0.3, -0.62), (0.0, -0.92)):
        ball(0.07, (x, -0.3, z), glow('#ffe27a', 0.6), parent=g)


ICONS = {
    'house': house, 'houses': houses, 'shop': shop, 'factory': factory, 'landmark': landmark, 'crane': crane, 'city': city,
    'school': school, 'hospital': hospital, 'office': office, 'castle': castle, 'park': park, 'island': island,
    'mountain-snow': mountain_snow, 'mountain': mountain, 'beach': beach, 'bridge': bridge, 'anchor': anchor, 'golf': golf,
    'ferris': ferris, 'coaster': coaster, 'cable-car': cable_car, 'pirate-flag': pirate_flag, 'pickaxe': pickaxe,
    'car': car, 'racecar': racecar, 'bus': bus, 'firetruck': firetruck, 'truck': truck, 'tractor': tractor, 'train': train,
    'station': station, 'ship': ship, 'ferry': ferry, 'sailboat': sailboat, 'speedboat': speedboat, 'plane': plane,
    'rocket': rocket, 'ufo': ufo,
}
