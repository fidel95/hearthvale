"""Things: the counters and toolbar pictures, collectibles, materials and signs."""
import math

from icon_kit import *  # noqa: F401,F403 (shapes and paints)
from icons_people import bust
from lib import ball, box, cyl, group, tube

GOLD_DEEP = '#d8922a'


def line(a, b, r, color, parent=None):
    """A straight rod between two (x, z) points on the front face."""
    capsule([(a[0], a[1], a[2]), (b[0], b[1], b[2])], r, color, parent)


def stroke(points, r, color, y=-0.2, parent=None):
    """Straight strokes joining (x, z) points: letters and tick marks."""
    for (x0, z0), (x1, z1) in zip(points, points[1:]):
        capsule([(x0, y, z0), (x1, y, z1)], r, color, parent)


def tile(color, parent=None, w=1.9, h=1.9, d=0.4):
    box((w, d, h), (0, 0, 0), shiny(color, 0.4), bevel=0.28, parent=parent)


# ---- the counters and the bottom bar ----------------------------------------
def coin_face(x, y, z, turn=0.0):
    g = group((x, y, z), turn)
    disc(0.78, 0.26, shiny(GOLD), (0, 0, 0), 0.08, g)
    ring(0.6, 0.06, mat(GOLD_DEEP, 0.4, spec=0.4), (0, -0.13, 0), parent=g)
    shape(star_points(0.34, 0.16), 0.08, mat(GOLD_DEEP, 0.4, spec=0.4), 0.025, (0, -0.14, 0), parent=g)


def coin():
    coin_face(0.22, 0.32, 0.12, 0.35)
    coin_face(-0.14, -0.1, -0.1, -0.3)


def star():
    g = group((0, 0, -0.06), -0.28)
    shape(star_points(1.08, 0.52), 0.42, shiny(GOLD), 0.12, parent=g)


def star_empty():
    g = group((0, 0, 0), -0.28)
    shape(star_points(1.08, 0.52), 0.34, '#c9c3b0', 0.1, parent=g)
    shape(star_points(0.76, 0.37), 0.1, CREAM, 0.03, loc=(0, -0.19, -0.02), parent=g)


def bolt():
    pts = [(0.22, 1.05), (-0.62, -0.08), (-0.08, -0.08), (-0.26, -1.05), (0.64, 0.2), (0.08, 0.2), (0.44, 1.05)]
    g = group((0, 0, 0), -0.3)
    shape(pts, 0.4, shiny('#f7c531', 0.35), 0.09, parent=g)


def crate():
    g = group((0, 0, -0.08), math.radians(34))
    s = 1.24
    box((s, s, s), (0, 0, 0), WOOD, bevel=0.07, parent=g)
    h = s / 2
    for sx in (-1, 1):  # the darker frame on the corners...
        for sy in (-1, 1):
            box((0.2, 0.2, s + 0.06), (sx * (h - 0.07), sy * (h - 0.07), 0), WOOD_DEEP, bevel=0.05, parent=g)
    for z in (-1, 1):  # ...and round the top and bottom
        for sy in (-1, 1):
            box((s + 0.06, 0.2, 0.18), (0, sy * (h - 0.07), z * (h - 0.06)), WOOD_DEEP, bevel=0.045, parent=g)
        for sx in (-1, 1):
            box((0.2, s + 0.06, 0.18), (sx * (h - 0.07), 0, z * (h - 0.06)), WOOD_DEEP, bevel=0.045, parent=g)
    box((0.16, 0.08, s * 1.2), (0, -h - 0.01, 0), WOOD_DEEP, bevel=0.03, rot=(0, math.radians(45), 0), parent=g)


def people():
    bust('#e8b083', CORAL, '#3c2c22', loc=(0.42, 0.4, 0.22), scale=0.86)
    bust('#f7cba4', TEAL, '#8a5428', loc=(-0.3, -0.2, -0.06), scale=0.96)


def calendar():
    g = group((0, 0, -0.08), -0.3)
    box((1.6, 0.3, 1.5), (0, 0, 0), '#fbf3df', bevel=0.14, parent=g)
    box((1.62, 0.34, 0.44), (0, 0, 0.55), RED, bevel=0.12, parent=g)
    for s in (-1, 1):
        ring(0.16, 0.055, metal(SILVER), (s * 0.4, -0.14, 0.82), parent=g)
    for i in range(3):
        for k in range(2):
            box((0.28, 0.1, 0.24), ((i - 1) * 0.42, -0.16, 0.04 - k * 0.38), RED if (i, k) == (2, 1) else PAPER, bevel=0.04, parent=g)


def hammer_on(g):
    cyl(0.17, 1.7, (0, 0, -0.18), WOOD, r_top=0.13, bevel=0.07, parent=g)
    box((1.12, 0.5, 0.48), (-0.04, 0, 0.72), metal('#aeb4bb'), bevel=0.14, parent=g)
    box((0.22, 0.56, 0.54), (0.42, 0, 0.72), metal('#8d949c'), bevel=0.09, parent=g)


def hammer():
    hammer_on(turned(ry=math.radians(38), rz=math.radians(-18)))


def spanner_on(g, color=SILVER):
    steel = metal(color)
    capsule([(0, 0, -0.7), (0, 0, 0.42)], 0.16, steel, g)
    ring(0.3, 0.14, steel, (0, 0, 0.72), parent=g, arc=math.radians(280), start=math.radians(130))
    ring(0.2, 0.13, steel, (0, 0, -0.86), parent=g)


def spanner():
    spanner_on(turned(ry=math.radians(40)))


def tools():
    spanner_on(turned((0.02, 0.1, 0), ry=math.radians(-45)))
    hammer_on(turned((0, -0.25, 0), ry=math.radians(45), scale=0.95))


def scroll():
    g = turned(ry=math.radians(8), rz=math.radians(-18))
    box((1.24, 0.12, 1.5), (0, 0, 0), '#fbf3df', bevel=0.04, parent=g)
    for z in (0.78, -0.78):
        cyl(0.19, 1.46, (0, -0.02, z), PAPER, bevel=0.06, rot=SIDE, parent=g)
        for s in (-1, 1):
            ball(0.13, (s * 0.77, -0.02, z), WOOD, parent=g)
    for i, w in enumerate((0.8, 0.86, 0.6)):
        box((w, 0.05, 0.085), (-(0.86 - w) / 2, -0.07, 0.36 - i * 0.3), '#a58f68', bevel=0.02, parent=g)
    disc(0.21, 0.1, RED, (0.33, -0.1, -0.4), 0.04, g)


def backpack():
    g = group((0, 0, -0.08), -0.35)
    bag, flap = '#d9683a', '#b94f2b'
    ring(0.3, 0.09, flap, (0, 0.05, 0.72), parent=g, arc=math.pi)
    box((1.32, 0.86, 1.5), (0, 0, 0), bag, bevel=0.4, parent=g)
    box((1.4, 0.94, 0.54), (0, -0.01, 0.52), flap, bevel=0.24, parent=g)
    box((0.9, 0.3, 0.6), (0, -0.44, -0.34), '#eb9a53', bevel=0.14, parent=g)
    box((0.96, 0.34, 0.14), (0, -0.44, -0.06), flap, bevel=0.06, parent=g)
    for s in (-1, 1):
        box((0.13, 0.1, 0.42), (s * 0.3, -0.5, 0.2), WOOD_DEEP, bevel=0.035, parent=g)
        box((0.2, 0.12, 0.14), (s * 0.3, -0.53, 0.06), shiny(GOLD), bevel=0.035, parent=g)


def trophy():
    g = group((0, 0, 0.07), -0.25)
    gold, deep = shiny(GOLD), mat(GOLD_DEEP, 0.4, spec=0.4)
    box((0.98, 0.72, 0.3), (0, 0, -0.9), WOOD_DEEP, bevel=0.08, parent=g)
    cyl(0.34, 0.16, (0, 0, -0.68), deep, bevel=0.05, parent=g)
    cyl(0.13, 0.4, (0, 0, -0.44), gold, bevel=0.03, parent=g)
    cyl(0.2, 0.7, (0, 0, 0.11), gold, r_top=0.66, bevel=0.1, seg=40, parent=g)
    flat_ring(0.6, 0.075, gold, (0, 0, 0.47), g)
    for s in (-1, 1):  # two handles, each curving out from the cup
        ring(0.27, 0.075, deep, (s * 0.5, 0, 0.16), parent=g, arc=math.radians(210), start=math.radians(-110 if s > 0 else 80))
    shape(star_points(0.2, 0.095), 0.07, CREAM, 0.02, (0, -0.47, 0.12), parent=g)


def map_():
    g = turned((0, 0, -0.05), rx=math.radians(-12), rz=math.radians(-10))
    w, ys = 0.62, (0.16, -0.16, 0.16, -0.16)  # three panels of folded paper
    for i in range(3):
        x0, x1 = -0.93 + i * w, -0.93 + (i + 1) * w
        mid, turn = (x0 + x1) / 2, math.atan2(ys[i + 1] - ys[i], w)
        box((math.hypot(w, ys[i + 1] - ys[i]) + 0.02, 0.09, 1.36), (mid, (ys[i] + ys[i + 1]) / 2, 0), '#fbf3df' if i != 1 else PAPER, bevel=0.03, rot=(0, 0, turn), parent=g)
    ball(0.3, (-0.5, -0.02, -0.18), LEAF, (1, 0.25, 0.8), parent=g)
    ball(0.24, (0.5, -0.02, 0.2), '#6fb6d6', (1.1, 0.25, 0.8), parent=g)
    tube([(-0.6, -0.14, 0.36), (-0.2, -0.2, 0.05), (0.15, -0.1, -0.3), (0.55, -0.12, -0.34)], 0.032, '#c98b3f', parent=g)
    cyl(0.035, 0.42, (0.16, -0.18, 0.14), metal(SILVER), parent=g)
    ball(0.2, (0.16, -0.18, 0.42), RED, parent=g)


# ---- materials ----------------------------------------------------------------
def log():
    g = turned(rz=math.radians(-34), ry=math.radians(-8))
    cyl(0.52, 1.8, (0, 0, 0), '#9a6233', rot=SIDE, bevel=0.06, parent=g)
    for s in (-1, 1):
        disc(0.44, 0.08, '#eccb8c', (s * 0.9, 0, 0), 0.02, g, rot=SIDE)
        for r in (0.28, 0.13):
            o = ring(r, 0.025, '#b9854a', (s * 0.95, 0, 0), (0, 0, math.pi / 2), g)
    for z, y in ((0.3, -0.44), (-0.05, -0.525), (-0.34, -0.4)):
        capsule([(-0.55, y, z), (0.4, y, z + 0.02)], 0.03, '#7a4a24', g)
    capsule([(0.1, -0.1, 0.48), (0.22, -0.12, 0.76)], 0.14, '#9a6233', g, end=0.1)


def rock():
    lump(0.78, '#a7a196', (-0.16, 0, 0.0), (1.1, 0.9, 0.94), 0.14, 3)
    lump(0.42, '#bdb7ac', (0.7, -0.34, -0.42), (1.05, 0.9, 0.85), 0.18, 7)
    lump(0.22, '#928c82', (-0.86, -0.4, -0.6), (1, 1, 0.8), 0.2, 11)


def bricks():
    g = group((0, 0, 0), -0.36)
    for row in range(3):
        xs = (-0.5, 0.5) if row != 1 else (-0.75, 0.05, 0.8)
        widths = (0.94, 0.94) if row != 1 else (0.46, 0.94, 0.4)
        for x, w in zip(xs, widths):
            box((w, 0.62, 0.46), (x, 0, -0.52 + row * 0.52), '#c8603c' if (row + int(x * 3)) % 2 else '#d67048', bevel=0.07, parent=g)


def window_pane():
    g = group((0, 0, 0), -0.25)
    box((1.6, 0.28, 1.7), (0, 0, 0), '#c88a4a', bevel=0.08, parent=g)
    for x in (-0.36, 0.36):
        for z in (-0.38, 0.38):
            box((0.62, 0.08, 0.66), (x, -0.14, z), shiny(SKY, 0.12), bevel=0.03, parent=g)
    for x, z in ((-0.48, 0.52), (-0.36, 0.4)):
        capsule([(x - 0.1, -0.2, z - 0.1), (x + 0.1, -0.2, z + 0.1)], 0.028, '#eaf7ff', g)
    box((1.86, 0.5, 0.18), (0, -0.06, -0.92), '#e9e2cf', bevel=0.05, parent=g)


def screw():
    g = turned(ry=math.radians(-34), rx=math.radians(12))
    steel = metal('#aab2bc')
    cyl(0.62, 0.42, (0, 0, 0.6), steel, seg=6, bevel=0.07, rot=(0, 0, math.radians(12)), parent=g)
    disc(0.2, 0.1, '#6d747d', (0, 0, 0.83), 0.02, g, rot=(0, 0, 0))
    cyl(0.28, 1.3, (0, 0, -0.26), steel, bevel=0.08, parent=g)
    for i in range(6):
        flat_ring(0.29, 0.055, metal('#8d959f'), (0, 0, -0.78 + i * 0.17), g)


# ---- money and rewards --------------------------------------------------------
def receipt():
    g = turned(rz=math.radians(-14), ry=math.radians(-6))
    pts = [(-0.62, 0.95), (0.62, 0.95), (0.62, -0.86)] + [(0.62 - 0.207 * i, -1.04 if i % 2 else -0.86) for i in range(1, 6)] + [(-0.62, -0.86)]
    shape([(x * 1.09, z * 1.06) for x, z in pts], 0.08, '#b9ad8e', 0.02, loc=(0, 0.06, 0), parent=g)
    shape(pts, 0.12, WHITE, 0.03, parent=g)
    for i, w in enumerate((0.84, 0.66, 0.76, 0.5)):
        box((w, 0.05, 0.09), (-(0.84 - w) / 2, -0.07, 0.6 - i * 0.3), '#a9a597', bevel=0.02, parent=g)
    disc(0.22, 0.09, shiny(GOLD), (0.28, -0.08, -0.6), 0.03, g)


def money_bag():
    sack = '#c9a06a'
    lathe([(0.001, -0.95), (0.66, -0.94), (0.92, -0.62), (0.84, -0.12), (0.52, 0.26), (0.22, 0.46), (0.001, 0.46)], sack, scale=(1, 0.86, 1))
    lathe([(0.22, 0.46), (0.42, 0.76), (0.38, 0.86), (0.18, 0.74), (0.001, 0.72)], '#b98f58')
    flat_ring(0.25, 0.08, '#a8412f', (0, 0, 0.48))
    gold = shiny(GOLD)
    tube([(0.2, -0.79, -0.18), (0, -0.82, -0.08), (-0.2, -0.79, -0.22), (0, -0.83, -0.36), (0.2, -0.8, -0.5), (0, -0.8, -0.62), (-0.22, -0.76, -0.52)], 0.07, gold)
    capsule([(0, -0.84, 0.04), (0, -0.81, -0.74)], 0.045, gold)


def money_wings():
    g = turned(ry=math.radians(-10), rz=math.radians(-8))
    box((1.16, 0.12, 0.74), (0, 0, -0.1), '#7cc06a', bevel=0.05, parent=g)
    box((1.0, 0.04, 0.58), (0, -0.07, -0.1), '#a9dc96', bevel=0.02, parent=g)
    disc(0.2, 0.06, '#4f9a45', (0, -0.1, -0.1), 0.01, g)
    for s in (-1, 1):
        for i, (h, lean) in enumerate(((0.86, 34), (0.72, 58), (0.56, 82))):
            f = turned((s * (0.5 - i * 0.02), 0.08 + i * 0.03, 0.16 - i * 0.06), ry=math.radians(s * lean), parent=g)
            shape(leaf_points(0.28, h, 0, h / 2), 0.1, '#bcd8f0', 0.035, parent=f)


def gift():
    g = group((0, 0, 0), -0.4)
    box((1.4, 1.1, 1.05), (0, 0, -0.34), shiny(CORAL, 0.4), bevel=0.1, parent=g)
    box((1.54, 1.22, 0.34), (0, 0, 0.3), shiny(RED, 0.4), bevel=0.09, parent=g)
    ribbon = shiny(YELLOW, 0.35)
    box((0.26, 1.26, 1.09), (0, 0, -0.33), ribbon, bevel=0.03, parent=g)
    box((0.26, 1.28, 0.38), (0, 0, 0.31), ribbon, bevel=0.03, parent=g)
    for s in (-1, 1):
        o = ring(0.26, 0.11, ribbon, (s * 0.28, -0.1, 0.68), (0, math.radians(s * 28), 0), g)
        o.scale = (1.15, 1, 0.8)
    ball(0.17, (0, -0.1, 0.56), ribbon, parent=g)


def party():
    g = turned((-0.25, 0, -0.3), ry=math.radians(44))
    cone(0.06, 1.35, shiny(PURPLE, 0.4), (0, 0, -0.3), top=0.56, parent=g)
    for z, r in ((-0.55, 0.23), (-0.1, 0.38)):
        flat_ring(r, 0.065, shiny(YELLOW), (0, 0, z), g)
    disc(0.52, 0.06, '#4d2f6b', (0, 0, 0.38), 0.01, g, rot=(0, 0, 0))
    for i, (x, z, c) in enumerate(((0.3, 0.9, RED), (0.85, 0.5, LEAF), (0.62, 0.8, BLUE), (1.0, 0.0, YELLOW), (-0.1, 0.82, ORANGE), (0.95, 0.86, PINK), (0.46, 0.34, TEAL))):
        box((0.17, 0.09, 0.17), (x, -0.2, z), shiny(c), bevel=0.03, rot=(0.3, 0.5 * i, 0.2))
    tube([(0.0, -0.1, 0.3), (0.16, -0.1, 0.62), (0.52, -0.1, 0.56), (0.62, -0.1, 0.98)], 0.045, shiny(CORAL))
    tube([(0.14, -0.1, 0.16), (0.52, -0.1, 0.22), (0.6, -0.1, -0.06), (1.02, -0.1, -0.18)], 0.045, shiny(BLUE))


def medal_on(ribbon_a, ribbon_b, face):
    for s, c in ((-1, ribbon_a), (1, ribbon_b)):
        shape([(s * 0.62, 1.0), (s * 0.2, 1.0), (-s * 0.14, 0.14), (s * 0.28, 0.14)], 0.14, shiny(c, 0.45), 0.04, loc=(0, 0.03 if s > 0 else -0.02, 0))
    disc(0.66, 0.24, shiny(GOLD), (0, -0.06, -0.36), 0.08)
    ring(0.5, 0.045, mat(GOLD_DEEP, 0.4), (0, -0.19, -0.36))
    shape(star_points(0.36, 0.17), 0.08, face, 0.025, (0, -0.2, -0.36))


def medal():
    medal_on(BLUE, RED, mat(GOLD_DEEP, 0.4))


def badge():
    box((1.02, 0.16, 0.5), (0, 0, 0.74), '#3f7d3c', bevel=0.06)
    for x in (-0.24, 0.0, 0.24):
        box((0.13, 0.18, 0.5), (x, 0, 0.74), RED if x == 0 else CREAM, bevel=0.02)
    ring(0.16, 0.055, metal(GOLD), (0, -0.02, 0.38))
    shape(star_points(0.82, 0.4), 0.26, metal(GOLD), 0.07, (0, -0.04, -0.4))
    disc(0.24, 0.1, mat(GOLD_DEEP, 0.4), (0, -0.18, -0.4), 0.03)


# ---- everyday things ------------------------------------------------------------
def basket():
    straw, dark = '#c98c46', '#a96e2f'
    ring(0.72, 0.085, dark, (0, 0.05, -0.04), arc=math.pi)
    lathe([(0.001, -0.9), (0.6, -0.9), (0.86, -0.08), (0.001, -0.08)], straw, scale=(1, 0.8, 1))
    for z, r in ((-0.66, 0.68), (-0.42, 0.755), (-0.2, 0.82)):
        o = flat_ring(r, 0.05, dark, (0, 0, z))
        o.scale = (1, 1, 1)
    flat_ring(0.87, 0.09, dark, (0, 0, -0.08))
    for x, z, c in ((-0.4, 0.06, RED), (0.06, 0.16, RED), (0.46, 0.04, LEAF)):
        ball(0.28, (x, -0.22, z), shiny(c, 0.3))


def suitcase():
    g = group((0, 0, 0), -0.32)
    ring(0.3, 0.085, BROWN, (0, 0, 0.6), parent=g, arc=math.pi)
    box((1.74, 0.72, 1.28), (0, 0, -0.1), shiny(TEAL, 0.45), bevel=0.24, parent=g)
    for x in (-0.46, 0.46):
        box((0.2, 0.78, 1.32), (x, 0, -0.1), '#b87636', bevel=0.05, parent=g)
    shape(star_points(0.18, 0.09), 0.05, YELLOW, 0.012, (0.02, -0.38, 0.14), parent=g)
    disc(0.17, 0.05, CORAL, (-0.02, -0.37, -0.36), 0.01, g)


def warning():
    pts = []
    for cx, cz, a0 in ((0.82, -0.62, -90), (0.0, 0.76, 30), (-0.82, -0.62, 150)):
        pts += arc(0.22, a0, a0 + 120, cx, cz, 8)
    shape(pts, 0.34, shiny('#fbc62c', 0.4), 0.09)
    capsule([(0, -0.22, 0.34), (0, -0.22, -0.18)], 0.15, INK, end=0.1)
    ball(0.14, (0, -0.2, -0.52), INK)


def roadblock():
    for x in (-0.76, 0.76):
        capsule([(x, 0, -0.9), (x, 0, 0.42)], 0.09, '#6b6f75')
        box((0.44, 0.5, 0.14), (x, 0, -0.92), INK, bevel=0.05)
        disc(0.17, 0.2, glow('#ffc22a', 0.7), (x, 0, 0.66), 0.07)
    box((1.98, 0.2, 0.62), (0, -0.1, 0.06), WHITE, bevel=0.06)
    for i in range(4):
        x = -0.78 + i * 0.46
        shape([(x - 0.13, -0.23), (x + 0.12, -0.23), (x + 0.36, 0.35), (x + 0.11, 0.35)], 0.07, shiny('#f2701d', 0.4), 0.012, loc=(0, -0.2, 0))
    box((1.86, 0.14, 0.2), (0, -0.06, -0.52), shiny('#f2701d', 0.4), bevel=0.05)


def handshake():
    left, right = '#e8b083', '#b8794c'
    for s, skin, sleeve in ((-1, left, TEAL), (1, right, CORAL)):
        capsule([(s * 0.94, 0.04, -0.72), (s * 0.62, 0.02, -0.28)], 0.34, sleeve)
        capsule([(s * 0.64, 0.01, -0.3), (s * 0.52, 0, -0.14)], 0.36, WHITE)
        capsule([(s * 0.46, 0, -0.08), (s * 0.12, -0.05 * s, 0.14)], 0.3, skin)
    ball(0.38, (0.08, -0.02, 0.12), right, (1.05, 0.8, 0.95))
    # the left hand's thumb over the top, the right hand's fingers round the front
    capsule([(-0.3, -0.22, 0.34), (0.06, -0.36, 0.44), (0.34, -0.3, 0.26)], 0.14, left)
    for x, z in ((-0.34, 0.02), (-0.16, -0.12), (0.04, -0.22)):
        capsule([(x, -0.22, z + 0.1), (x + 0.14, -0.4, z - 0.1)], 0.11, right)


def globe():
    sea_paint = shiny('#3f9fd0', 0.25)
    ball(0.95, (0, 0, 0), sea_paint, sub=4)
    for x, z, sx, sz, lean in ((-0.38, 0.34, 0.46, 0.34, 20), (0.34, 0.12, 0.32, 0.44, -30), (0.46, -0.44, 0.24, 0.2, 10), (-0.46, -0.36, 0.22, 0.34, 35), (0.06, 0.72, 0.3, 0.14, 0), (-0.06, -0.06, 0.16, 0.14, 0)):
        depth = math.sqrt(max(0.05, 0.9 - x * x - z * z))
        ball(0.5, (x, -depth + 0.03, z), LEAF, (sx * 1.35, 0.22, sz * 1.35), rot=(math.radians(-z * 30), math.radians(lean), math.radians(x * 45)))


def pin():
    red = shiny('#e0443a', 0.3)
    cone(0.004, 1.0, red, (0, 0, -0.44), top=0.44, )
    ball(0.64, (0, 0, 0.34), red)
    ball(0.24, (0, -0.52, 0.38), WHITE, (1, 0.6, 1))
    disc(0.36, 0.04, '#b9b2a4', (0, 0, -0.98), 0.01, rot=(0, 0, 0))


def lock():
    g = group((0, 0, 0), -0.25)
    steel = metal('#aab2bc')
    ring(0.4, 0.13, steel, (0, 0, 0.36), parent=g, arc=math.pi)
    for s in (-1, 1):
        capsule([(s * 0.4, 0, 0.36), (s * 0.4, 0, 0.0)], 0.13, steel, g)
    box((1.34, 0.6, 1.06), (0, 0, -0.42), shiny(GOLD, 0.35), bevel=0.22, parent=g)
    disc(0.15, 0.08, INK, (0, -0.3, -0.32), 0.02, g)
    shape([(-0.06, -0.36), (0.06, -0.36), (0.11, -0.66), (-0.11, -0.66)], 0.08, INK, 0.015, loc=(0, -0.3, 0), parent=g)


def key_on(g, paint, fancy=False):
    if fancy:
        for x, z in ((0, 0.82), (-0.27, 0.48), (0.27, 0.48)):
            ring(0.2, 0.085, paint, (x, 0, z), parent=g)
    else:
        ring(0.36, 0.14, paint, (0, 0, 0.58), parent=g)
    capsule([(0, 0, 0.24), (0, 0, -0.86)], 0.12, paint, g)
    flat_ring(0.14, 0.07, paint, (0, 0, 0.16), g)
    for z, w in ((-0.56, 0.32), (-0.82, 0.4)):
        box((w, 0.2, 0.15), (w / 2, 0, z), paint, bevel=0.04, parent=g)


def key():
    key_on(turned(ry=math.radians(44)), metal(GOLD))


def old_key():
    key_on(turned(ry=math.radians(-44)), metal('#8a6a3c'), True)


def books():
    g = group((0, 0, 0), -0.38)
    for i, (c, w, turn) in enumerate(((BLUE, 1.6, 0.06), (RED, 1.44, -0.12), (LEAF_DEEP, 1.28, 0.08))):
        b = turned((0, 0, -0.62 + i * 0.52), rz=turn, parent=g)
        box((w - 0.08, 0.96, 0.34), (0.06, -0.01, 0), WHITE, bevel=0.03, parent=b)
        for z in (-0.2, 0.2):
            box((w, 1.04, 0.1), (0, 0, z), shiny(c, 0.45), bevel=0.04, parent=b)
        box((0.16, 1.04, 0.5), (-w / 2 + 0.04, 0, 0), shiny(c, 0.45), bevel=0.06, parent=b)


def teddy():
    fur, pale = '#b57a45', '#ecc894'
    ball(0.52, (0, 0.05, -0.38), fur, (1, 0.85, 1.05))
    ball(0.3, (0, -0.3, -0.42), pale, (1, 0.55, 1.15))
    ball(0.55, (0, -0.02, 0.38), fur, (1.05, 0.95, 0.95))
    for s in (-1, 1):
        ball(0.24, (s * 0.46, 0, 0.82), fur, (1, 0.7, 1))
        ball(0.13, (s * 0.46, -0.14, 0.82), pale, (1, 0.5, 1))
        ball(0.065, (s * 0.2, -0.52, 0.46), INK)
        capsule([(s * 0.38, -0.08, -0.14), (s * 0.72, -0.2, -0.44)], 0.18, fur)
        ball(0.28, (s * 0.4, -0.3, -0.82), fur, (1, 0.9, 0.9))
        ball(0.17, (s * 0.4, -0.54, -0.82), pale, (1, 0.35, 0.9))
    ball(0.24, (0, -0.48, 0.24), pale, (1.1, 0.75, 0.85))
    ball(0.085, (0, -0.68, 0.3), INK, (1.2, 0.8, 0.9))
    for s in (-1, 1):
        shape([(0, -0.06), (s * 0.28, 0.07), (s * 0.28, -0.19)], 0.1, shiny(RED), 0.03, loc=(0, -0.5, 0))
    ball(0.075, (0, -0.56, -0.06), shiny(RED))


def candle():
    lathe([(0.001, -0.98), (0.8, -0.96), (0.86, -0.78), (0.72, -0.8), (0.001, -0.8)], metal(GOLD))
    ring(0.17, 0.06, metal(GOLD), (0.9, 0, -0.78), arc=math.radians(320), start=math.radians(200))
    cyl(0.34, 1.16, (0, 0, -0.24), '#f6e7c6', bevel=0.1)
    for x, y, z in ((-0.3, -0.16, 0.22), (0.2, -0.28, 0.08), (0.32, 0.06, 0.28)):
        capsule([(x, y, 0.32), (x * 1.04, y * 1.04, z)], 0.075, '#f6e7c6')
    capsule([(0, 0, 0.34), (0, 0, 0.46)], 0.025, INK)
    shape(drop_points(0.2, 0.46, 0, 0.66), 0.24, glow('#ff9a2a', 0.8), 0.1)
    shape(drop_points(0.09, 0.22, 0, 0.6), 0.28, glow('#ffe98a', 1.0), 0.05)


def picture():
    g = group((0, 0, 0), -0.25)
    box((1.9, 0.24, 1.6), (0, 0, 0), metal('#d6a23c'), bevel=0.1, parent=g)
    box((1.54, 0.08, 1.24), (0, -0.11, 0), '#bfe3f5', bevel=0.02, parent=g)
    disc(0.18, 0.06, '#ffd23f', (0.4, -0.16, 0.3), 0.01, g)
    shape([(-0.76, -0.6), (-0.24, 0.16), (0.3, -0.6)], 0.06, '#5f9a5a', 0.012, loc=(0, -0.17, 0), parent=g)
    shape([(-0.1, -0.6), (0.36, -0.02), (0.76, -0.6)], 0.06, '#7fbb55', 0.012, loc=(0, -0.19, 0), parent=g)


def sunhat():
    g = turned(rx=math.radians(20), ry=math.radians(-10))
    straw = '#eac25f'
    lathe([(0.001, -0.1), (1.1, -0.14), (1.14, -0.08), (0.62, 0.02), (0.6, 0.34), (0.44, 0.56), (0.001, 0.62)], straw, parent=g, scale=(1, 0.86, 1))
    lathe([(0.628, 0.04), (0.622, 0.24), (0.6, 0.27)], shiny(RED, 0.45), parent=g, scale=(1, 0.86, 1))
    for i in range(5):
        a = TAU * i / 5
        ball(0.14, (0.52 + math.cos(a) * 0.14, -0.5, 0.18 + math.sin(a) * 0.14), WHITE, (1, 0.5, 1), parent=g)
    ball(0.085, (0.52, -0.56, 0.18), shiny(YELLOW), parent=g)
    for s in (0.0, 0.16):
        capsule([(-0.5, -0.46, 0.08), (-0.78 - s, -0.62, -0.46 - s)], 0.07, shiny(RED, 0.45), g, end=0.05)


def compass():
    brass = metal('#d6a23c')
    disc(0.94, 0.3, brass, (0, 0, 0), 0.1)
    ring(0.2, 0.08, brass, (0, 0, 1.06))
    disc(0.76, 0.08, WHITE, (0, -0.15, 0), 0.02)
    for i in range(12):
        a = TAU * i / 12
        ball(0.028 if i % 3 else 0.048, (math.sin(a) * 0.64, -0.2, math.cos(a) * 0.64), INK)
    n = turned((0, -0.22, 0), ry=math.radians(34))
    shape([(-0.15, 0), (0.15, 0), (0, 0.6)], 0.08, shiny(RED), 0.02, parent=n)
    shape([(-0.15, 0), (0, -0.6), (0.15, 0)], 0.08, shiny(NAVY), 0.02, parent=n)
    disc(0.11, 0.08, brass, (0, -0.28, 0), 0.02)


def newspaper():
    g = turned(rz=math.radians(-20), rx=math.radians(-6))
    box((1.7, 0.16, 1.4), (0, 0, 0), '#f1ecdd', bevel=0.05, parent=g)
    box((1.7, 0.1, 1.4), (0.06, 0.14, -0.06), '#d9d3c2', bevel=0.04, parent=g)
    box((1.44, 0.05, 0.22), (0, -0.09, 0.48), INK, bevel=0.02, parent=g)
    box((0.66, 0.05, 0.5), (-0.38, -0.09, 0.0), '#7fb2c9', bevel=0.02, parent=g)
    for i in range(4):
        box((0.62, 0.04, 0.07), (0.4, -0.09, 0.2 - i * 0.16), '#8f8c81', bevel=0.012, parent=g)
    for i in range(2):
        box((1.44, 0.04, 0.07), (0, -0.09, -0.4 - i * 0.16), '#8f8c81', bevel=0.012, parent=g)


def ticket_one(g, color, loc, lean):
    t = turned(loc, ry=math.radians(lean), parent=g)
    pts = [(-0.95, 0.5), (0.95, 0.5)] + [(0.95 - 0.16 * math.sin(math.radians(a)), 0.16 * math.cos(math.radians(a))) for a in range(0, 181, 30)] + [(0.95, -0.5), (-0.95, -0.5)] + [(-0.95 + 0.16 * math.sin(math.radians(a)), -0.16 * math.cos(math.radians(a))) for a in range(0, 181, 30)]
    shape(pts, 0.14, shiny(color, 0.45), 0.035, parent=t)
    return t


def ticket():
    g = group((0, 0, 0), -0.22)
    ticket_one(g, TEAL, (0.08, 0.2, 0.2), -6)
    t = ticket_one(g, CORAL, (-0.06, -0.05, -0.12), 14)
    for i in range(5):
        box((0.06, 0.05, 0.1), (0.42, -0.09, -0.32 + i * 0.16), CREAM, bevel=0.012, parent=t)
    shape(star_points(0.26, 0.12), 0.07, CREAM, 0.02, (-0.22, -0.1, 0), parent=t)


def trumpet():
    g = turned(ry=math.radians(-24), rz=math.radians(-6))
    gold = metal(GOLD)
    capsule([(-1.0, 0, 0.14), (0.3, 0, 0.14)], 0.1, gold, g)
    lathe([(0.1, 0.0), (0.14, 0.34), (0.26, 0.56), (0.52, 0.72), (0.44, 0.7), (0.2, 0.52), (0.001, 0.3)], gold, loc=(0.24, 0, 0.14), rot=(0, math.pi / 2, 0), parent=g)
    tube([(0.16, 0, 0.1), (0.34, 0, -0.16), (0.16, 0, -0.4), (-0.5, 0, -0.4), (-0.7, 0, -0.16), (-0.56, 0, 0.1)], 0.085, gold, parent=g)
    for x in (-0.36, -0.14, 0.08):
        cyl(0.085, 0.62, (x, -0.06, 0.1), gold, bevel=0.02, parent=g)
        disc(0.11, 0.08, shiny(WHITE), (x, -0.06, 0.46), 0.025, g, rot=(0, 0, 0))
    ring(0.12, 0.055, gold, (-1.08, 0, 0.14), (0, 0, math.pi / 2), g)


def tag():
    g = turned(ry=math.radians(-40))
    shape([(-0.62, 0.42), (0, 1.0), (0.62, 0.42), (0.62, -0.98), (-0.62, -0.98)], 0.26, shiny('#ff9d3b', 0.4), 0.08, parent=g)
    ring(0.15, 0.055, metal(SILVER), (0, -0.15, 0.5), parent=g)
    disc(0.1, 0.03, '#7a3b10', (0, -0.13, 0.5), 0.008, g)
    tube([(0, -0.18, 0.56), (0.1, -0.2, 1.06), (0.46, -0.1, 1.28), (0.66, 0, 1.04)], 0.035, BROWN, parent=g)
    for z, w in ((-0.14, 0.7), (-0.46, 0.5)):
        box((w, 0.06, 0.13), (-(0.7 - w) / 2, -0.15, z), CREAM, bevel=0.025, parent=g)


def cart():
    g = group((0, 0, 0), -0.42)
    steel = metal('#b4bcc6')
    top = [(-0.86, 0.42), (0.9, 0.42), (0.6, -0.34), (-0.6, -0.34)]
    for y in (-0.34, 0.34):
        for (x0, z0), (x1, z1) in zip(top, top[1:] + top[:1]):
            capsule([(x0, y, z0), (x1, y, z1)], 0.06, steel, g)
        for t in (0.25, 0.5, 0.75):
            capsule([(-0.86 + 1.76 * t, y, 0.42), (-0.6 + 1.2 * t, y, -0.34)], 0.032, steel, g)
    for x, z in top:
        capsule([(x, -0.34, z), (x, 0.34, z)], 0.055, steel, g)
    capsule([(-0.86, 0.34, 0.42), (-1.06, 0.34, 0.72), (-1.06, -0.34, 0.72), (-0.86, -0.34, 0.42)], 0.07, shiny(RED), g, steps=6)
    for x in (-0.46, 0.46):
        capsule([(x, -0.34, -0.34), (x, -0.34, -0.68)], 0.045, steel, g)
        for y in (-0.36, 0.36):
            wheel(x, y, -0.76, 0.17, g, 0.12)
    for x, z, c in ((-0.34, 0.3, LEAF), (0.08, 0.42, ORANGE), (0.44, 0.28, RED)):
        ball(0.26, (x, 0, z), shiny(c, 0.35), parent=g)


def shirt():
    g = group((0, 0, 0), -0.2)
    shape([(-0.36, 0.86), (-0.7, 0.74), (-1.12, 0.28), (-0.84, -0.06), (-0.6, 0.14), (-0.6, -0.92), (0.6, -0.92), (0.6, 0.14), (0.84, -0.06), (1.12, 0.28), (0.7, 0.74), (0.36, 0.86), (0.22, 0.64), (0, 0.58), (-0.22, 0.64)], 0.36, shiny(TEAL, 0.55), 0.12, parent=g)
    tube([(-0.34, -0.2, 0.84), (-0.18, -0.22, 0.6), (0, -0.23, 0.54), (0.18, -0.22, 0.6), (0.34, -0.2, 0.84)], 0.05, CREAM, parent=g)
    shape(star_points(0.24, 0.11), 0.06, CREAM, 0.015, (0, -0.2, 0.05), parent=g)


def sofa():
    g = group((0, 0, 0), -0.34)
    main, soft = '#d97a4a', '#eb9662'
    box((1.6, 0.42, 1.0), (0, 0.28, 0.14), main, bevel=0.2, parent=g)
    box((1.7, 0.86, 0.46), (0, 0, -0.4), main, bevel=0.14, parent=g)
    for x in (-0.4, 0.4):
        box((0.76, 0.72, 0.24), (x, -0.1, -0.1), soft, bevel=0.11, parent=g)
        box((0.7, 0.26, 0.56), (x, 0.06, 0.28), soft, bevel=0.12, parent=g)
    for s in (-1, 1):
        box((0.36, 0.94, 0.74), (s * 0.96, -0.02, -0.26), main, bevel=0.17, parent=g)
        capsule([(s * 0.86, -0.34, -0.66), (s * 0.9, -0.38, -0.86)], 0.075, WOOD_DEEP, g, end=0.05)


def yarn():
    wool = '#e2688a'
    ball(0.78, (0, 0, 0.02), wool, sub=4)
    for i, (rx, ry, rz) in enumerate(((0.5, 0.2, 0.0), (-0.4, 0.6, 0.3), (0.1, -0.7, 0.2), (1.2, 0.1, -0.5), (0.9, -0.5, 0.4), (-0.2, 1.1, -0.2), (0.6, 0.9, 0.9))):
        ring(0.76, 0.055, '#ee86a4' if i % 2 else '#c94f73', (0, 0, 0.02), (rx, ry, rz))
    tube([(0.46, -0.6, -0.48), (0.86, -0.5, -0.86), (0.3, -0.5, -1.0), (-0.3, -0.45, -0.9), (-0.86, -0.4, -1.02)], 0.05, '#ee86a4')


def road():
    g = turned((0, 0, -0.1), rx=math.radians(46))
    # painted flat, then leaned back: narrow far away, wide close by
    shape([(-1.15, -1.0), (1.15, -1.0), (0.62, 1.05), (-0.62, 1.05)], 0.16, LEAF, 0.05, parent=g)
    shape([(-0.72, -1.01), (0.72, -1.01), (0.32, 1.06), (-0.32, 1.06)], 0.2, '#5f6268', 0.03, parent=g)
    for z, h, w in ((-0.66, 0.4, 0.15), (0.06, 0.32, 0.11), (0.66, 0.24, 0.08)):
        shape([(-w / 2, z - h / 2), (w / 2, z - h / 2), (w * 0.4, z + h / 2), (-w * 0.4, z + h / 2)], 0.08, YELLOW, 0.012, loc=(0, -0.11, 0), parent=g)


def track():
    g = turned((0, 0, -0.1), rx=math.radians(46))
    shape([(-1.15, -1.0), (1.15, -1.0), (0.7, 1.05), (-0.7, 1.05)], 0.16, '#b9ae9a', 0.05, parent=g)
    for i in range(6):
        z = -0.82 + i * 0.33
        box((1.55 - i * 0.13, 0.14, 0.17), (0, -0.14, z), WOOD_DEEP, bevel=0.035, parent=g)
    for s in (-1, 1):
        capsule([(s * 0.52, -0.25, -1.02), (s * 0.25, -0.25, 1.05)], 0.07, metal('#aab2bc'), g, end=0.05)


def bulb():
    lathe([(0.001, -0.24), (0.3, -0.22), (0.34, -0.06), (0.66, 0.3), (0.7, 0.62), (0.5, 0.94), (0.001, 1.06)], glow('#ffd73e', 0.5))
    lathe([(0.001, -0.74), (0.26, -0.72), (0.32, -0.62), (0.32, -0.24), (0.001, -0.22)], metal('#aab2bc'))
    for z in (-0.56, -0.4):
        flat_ring(0.33, 0.035, metal('#8d959f'), (0, 0, z))
    ball(0.15, (0, 0, -0.78), INK, (1, 1, 0.6))
    ball(0.13, (-0.34, -0.58, 0.66), '#fff6cf', (0.7, 0.4, 1.3))
    for a in (20, 55, 125, 160):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        capsule([(c * 0.96, 0, 0.5 + s * 0.8), (c * 1.2, 0, 0.5 + s * 1.04)], 0.06, '#ffb21f')


def plug():
    g = turned(ry=math.radians(34))
    white = shiny('#e9eef2', 0.35)
    for x in (-0.2, 0.2):
        box((0.14, 0.14, 0.46), (x, 0, 0.72), metal(GOLD), bevel=0.05, parent=g)
    box((0.86, 0.52, 0.74), (0, 0, 0.14), white, bevel=0.2, parent=g)
    cone(0.16, 0.34, white, (0, 0, -0.36), top=0.36, parent=g)
    tube([(0, 0, -0.5), (0, 0, -0.84), (0.34, 0, -1.04), (0.72, 0, -0.84), (0.62, 0, -0.46)], 0.11, INK, parent=g)
    shape([(0.05, 0.4), (-0.17, 0.1), (-0.02, 0.1), (-0.07, -0.14), (0.18, 0.18), (0.03, 0.18), (0.1, 0.4)], 0.06, shiny(YELLOW), 0.012, loc=(0, -0.28, 0), parent=g)


def extinguisher():
    red = shiny('#d93a2f', 0.3)
    lathe([(0.001, -0.98), (0.44, -0.96), (0.48, -0.86), (0.48, 0.28), (0.36, 0.52), (0.16, 0.62), (0.001, 0.62)], red)
    cyl(0.13, 0.22, (0, 0, 0.7), metal(SILVER), bevel=0.03)
    box((0.6, 0.18, 0.11), (0.16, 0, 0.92), INK, bevel=0.04)
    box((0.5, 0.18, 0.09), (0.18, 0, 0.74), INK, bevel=0.03)
    tube([(-0.1, 0, 0.72), (-0.6, -0.1, 0.62), (-0.72, -0.16, 0.06), (-0.62, -0.3, -0.34)], 0.07, INK)
    cone(0.07, 0.3, INK, (-0.58, -0.34, -0.5), top=0.13, rot=(0, math.radians(-14), 0))
    box((0.48, 0.08, 0.44), (0, -0.47, -0.2), CREAM, bevel=0.08)
    shape(drop_points(0.1, 0.24, 0, -0.26), 0.06, ORANGE, 0.015, loc=(0, -0.52, 0))


def barrel():
    blue = shiny('#3a6ea8', 0.36)
    cyl(0.72, 1.7, (0, 0, 0), blue, bevel=0.08, seg=40)
    for z in (-0.78, -0.28, 0.28, 0.78):
        flat_ring(0.72, 0.055, shiny('#2d5783', 0.36), (0, 0, z))
    disc(0.13, 0.08, metal(SILVER), (0.3, -0.2, 0.87), 0.02, rot=(0, 0, 0))
    shape(drop_points(0.2, 0.42, 0, -0.12), 0.08, shiny(YELLOW), 0.02, loc=(0, -0.72, 0))


def helmet():
    olive = shiny('#6f7f3f', 0.5)
    g = turned(ry=math.radians(-8), rz=math.radians(-16))
    lathe([(0.98, -0.18), (0.94, 0.16), (0.76, 0.5), (0.44, 0.7), (0.001, 0.76)], olive, parent=g, scale=(1, 0.94, 1))
    lathe([(0.9, -0.2), (1.1, -0.28), (1.08, -0.18), (0.94, -0.12)], olive, parent=g, scale=(1, 0.94, 1))
    flat_ring(0.93, 0.07, '#556332', (0, 0, 0.12), g).scale = (1, 1, 1)
    tube([(-0.72, -0.5, -0.22), (-0.42, -0.72, -0.66), (0, -0.76, -0.76), (0.42, -0.72, -0.66), (0.72, -0.5, -0.22)], 0.06, '#5a4630', parent=g)
    shape(star_points(0.2, 0.095), 0.07, CREAM, 0.02, (0, -0.9, 0.24), parent=g)


def camera_():
    g = group((0, 0, 0), -0.32)
    box((1.86, 0.62, 1.18), (0, 0, -0.14), '#444b54', bevel=0.22, parent=g)
    box((1.9, 0.66, 0.3), (0, 0, 0.18), metal('#c3c9d1'), bevel=0.07, parent=g)
    box((0.62, 0.5, 0.3), (-0.08, 0, 0.56), '#444b54', bevel=0.09, parent=g)
    disc(0.54, 0.26, metal('#c3c9d1'), (0, -0.38, -0.16), 0.07, g)
    disc(0.4, 0.14, '#2b3038', (0, -0.52, -0.16), 0.04, g)
    ball(0.26, (0, -0.54, -0.16), shiny('#3f7fc0', 0.08), (1, 0.5, 1), parent=g)
    ball(0.07, (-0.1, -0.68, -0.07), WHITE, (1, 0.5, 1), parent=g)
    cyl(0.14, 0.16, (0.6, 0, 0.54), shiny(RED), bevel=0.04, parent=g)
    disc(0.09, 0.06, glow('#fff6c0', 0.4), (0.68, -0.33, 0.18), 0.01, g)


def disk():
    g = turned(rz=math.radians(-16), rx=math.radians(-4))
    shape([(-0.92, 0.92), (0.66, 0.92), (0.92, 0.66), (0.92, -0.92), (-0.92, -0.92)], 0.28, shiny('#3f78c0', 0.4), 0.08, parent=g)
    box((1.0, 0.1, 0.62), (-0.04, -0.14, 0.56), metal('#c3c9d1'), bevel=0.04, parent=g)
    box((0.22, 0.06, 0.42), (0.22, -0.19, 0.56), '#33507a', bevel=0.02, parent=g)
    box((1.36, 0.08, 0.86), (0, -0.14, -0.4), WHITE, bevel=0.05, parent=g)
    for i in range(3):
        box((1.06, 0.05, 0.07), (0, -0.19, -0.18 - i * 0.22), '#a9a597', bevel=0.012, parent=g)


def trash():
    grey = shiny('#9aa6b2', 0.38)
    lathe([(0.001, -0.98), (0.56, -0.96), (0.7, 0.42), (0.001, 0.42)], grey)
    for i in range(7):
        a = math.radians(-160 + 140 * i / 6)
        capsule([(math.cos(a) * 0.58, math.sin(a) * 0.58, -0.74), (math.cos(a) * 0.67, math.sin(a) * 0.67, 0.2)], 0.045, shiny('#7f8b97', 0.4))
    lid = turned((0, 0, 0.56), ry=math.radians(-7))
    disc(0.84, 0.2, grey, (0, 0, 0), 0.07, lid, rot=(0, 0, 0))
    ring(0.2, 0.07, shiny('#7f8b97', 0.4), (0, 0, 0.1), parent=lid, arc=math.pi)


def sign_post():
    capsule([(0, 0, -1.0), (0, 0, 0.9)], 0.09, WOOD_DEEP)
    shape([(-0.75, 0.86), (0.6, 0.86), (0.95, 0.6), (0.6, 0.34), (-0.75, 0.34)], 0.2, CREAM, 0.05, loc=(0, -0.1, 0))


def check_box():
    g = group((0, 0, 0), -0.18)
    tile('#5fae48', g)
    stroke([(-0.48, -0.02), (-0.14, -0.38), (0.52, 0.38)], 0.17, WHITE, -0.25, g)


def box_empty():
    g = group((0, 0, 0), -0.18)
    tile('#c9c3b0', g)
    box((1.46, 0.12, 1.46), (0, -0.19, 0), CREAM, bevel=0.16, parent=g)


def pause():
    g = group((0, 0, 0), -0.18)
    tile(BLUE, g)
    for x in (-0.32, 0.32):
        box((0.34, 0.2, 1.08), (x, -0.22, 0), WHITE, bevel=0.1, parent=g)


def fast_forward():
    g = group((0, 0, 0), -0.18)
    tile(BLUE, g)
    for x in (-0.62, 0.06):
        shape([(x, 0.5), (x + 0.66, 0.0), (x, -0.5)], 0.18, WHITE, 0.07, loc=(0, -0.23, 0), parent=g)


def question():
    red = shiny('#e0503e', 0.3)
    tube([(-0.48, 0, 0.42), (-0.3, 0, 0.86), (0.18, 0, 0.94), (0.5, 0, 0.62), (0.36, 0, 0.22), (0.04, 0, 0.0), (0, 0, -0.34)], 0.2, red, parent=None)
    ball(0.2, (-0.48, 0, 0.42), red)
    ball(0.2, (0, 0, -0.34), red)
    ball(0.23, (0, 0, -0.84), red)


def info():
    disc(0.96, 0.34, shiny(BLUE, 0.4), (0, 0, 0), 0.12)
    ball(0.15, (0, -0.2, 0.46), WHITE)
    capsule([(0, -0.2, 0.08), (0, -0.2, -0.52)], 0.14, WHITE)


def arrow(down):
    s = -1 if down else 1
    g = group((0, 0, 0), -0.24)
    shape([(-0.34, -0.95 * s), (0.34, -0.95 * s), (0.34, 0.0), (0.86, 0.0), (0, 0.98 * s), (-0.86, 0.0), (-0.34, 0.0)], 0.44, shiny('#4f9a45' if not down else BLUE, 0.4), 0.13, parent=g)


def arrow_up():
    arrow(False)


def arrow_down():
    arrow(True)


def refresh():
    blue = shiny('#3f8fd0', 0.35)
    for start in (25, 205):
        ring(0.74, 0.17, blue, arc=math.radians(130), start=math.radians(start))
        a = math.radians(start + 130)
        tip = turned((math.cos(a) * 0.74, 0, math.sin(a) * 0.74), ry=-a)
        shape([(-0.38, 0), (0.38, 0), (0, 0.46)], 0.34, blue, 0.09, parent=tip)


def cog():
    g = turned(rz=math.radians(-18))
    steel = metal('#a8b0ba')
    shape(gear_points(9, 1.02, 0.78), 0.36, steel, 0.06, parent=g)
    disc(0.36, 0.44, metal('#8a929c'), (0, 0, 0), 0.08, g)
    disc(0.17, 0.5, '#5a6069', (0, 0, 0), 0.04, g)


def stopwatch():
    steel = metal('#c3c9d1')
    disc(0.84, 0.34, steel, (0, 0, -0.12), 0.11)
    box((0.22, 0.24, 0.22), (0, 0, 0.8), steel, bevel=0.05)
    box((0.42, 0.28, 0.16), (0, 0, 0.98), shiny(RED), bevel=0.06)
    capsule([(0.54, 0, 0.52), (0.7, 0, 0.68)], 0.085, steel)
    disc(0.68, 0.08, WHITE, (0, -0.17, -0.12), 0.02)
    for i in range(12):
        a = TAU * i / 12
        ball(0.026 if i % 3 else 0.045, (math.sin(a) * 0.56, -0.22, -0.12 + math.cos(a) * 0.56), INK)
    capsule([(0, -0.24, -0.12), (0.3, -0.24, 0.22)], 0.045, shiny(RED), end=0.02)
    ball(0.075, (0, -0.26, -0.12), INK)


def clock():
    disc(0.96, 0.32, shiny(TEAL, 0.4), (0, 0, 0), 0.11)
    disc(0.76, 0.08, WHITE, (0, -0.16, 0), 0.02)
    for i in range(12):
        a = TAU * i / 12
        ball(0.03 if i % 3 else 0.052, (math.sin(a) * 0.62, -0.21, math.cos(a) * 0.62), INK)
    capsule([(0, -0.23, 0), (0, -0.23, 0.48)], 0.055, INK)
    capsule([(0, -0.25, 0), (0.34, -0.25, -0.04)], 0.07, INK)
    ball(0.09, (0, -0.28, 0), shiny(RED))


def heart():
    g = turned(rz=math.radians(-18))
    puff(heart_points(1.05), 0.74, shiny('#e23e4a', 0.25), parent=g)
    ball(0.15, (-0.5, -0.36, 0.28), '#ffb0b4', (0.8, 0.35, 1.25), rot=(0, math.radians(35), 0), parent=g)


def chart_card(g):
    box((1.9, 0.22, 1.7), (0, 0, 0), WHITE, bevel=0.1, parent=g)


def chart_bars():
    g = group((0, 0, 0), -0.25)
    chart_card(g)
    for x, h, c in ((-0.52, 0.6, TEAL), (0.0, 0.96, CORAL), (0.52, 1.32, BLUE)):
        box((0.36, 0.22, h), (x, -0.16, -0.7 + h / 2), shiny(c), bevel=0.06, parent=g)
    box((1.6, 0.16, 0.07), (0, -0.12, -0.72), INK, bevel=0.02, parent=g)


def chart_up():
    g = group((0, 0, 0), -0.25)
    chart_card(g)
    stroke([(-0.66, -0.52), (-0.2, -0.08), (0.12, -0.3), (0.56, 0.36)], 0.09, shiny('#4f9a45'), -0.18, g)
    shape([(0.72, 0.62), (0.28, 0.5), (0.68, 0.14)], 0.14, shiny('#4f9a45'), 0.04, loc=(0, -0.18, 0), parent=g)
    for x, z in ((-0.66, -0.52), (-0.2, -0.08), (0.12, -0.3)):
        ball(0.12, (x, -0.2, z), shiny(GOLD), parent=g)


def clipboard():
    g = turned(rz=math.radians(-18), ry=math.radians(4))
    box((1.42, 0.18, 1.84), (0, 0, -0.06), '#b87636', bevel=0.09, parent=g)
    box((1.16, 0.1, 1.48), (0, -0.1, -0.14), WHITE, bevel=0.03, parent=g)
    box((0.66, 0.2, 0.3), (0, -0.1, 0.78), metal(SILVER), bevel=0.08, parent=g)
    ring(0.13, 0.055, metal(SILVER), (0, -0.12, 0.98), parent=g)
    for i in range(3):
        z = 0.3 - i * 0.4
        stroke([(-0.42, z), (-0.33, z - 0.09), (-0.16, z + 0.09)], 0.045, '#4f9a45', -0.17, g)
        box((0.5, 0.04, 0.09), (0.2, -0.16, z), '#a9a597', bevel=0.02, parent=g)


def speaker():
    g = group((0, 0, 0), -0.2)
    box((0.42, 0.46, 0.62), (-0.72, 0, 0), shiny(INK, 0.45), bevel=0.1, parent=g)
    lathe([(0.3, 0.0), (0.78, 0.58), (0.68, 0.6), (0.001, 0.34)], shiny(TEAL, 0.4), loc=(-0.6, 0, 0), rot=(0, math.pi / 2, 0), parent=g)
    for r in (0.38, 0.7, 1.02):
        ring(r, 0.085, shiny(ORANGE), (0.14, 0, 0), parent=g, arc=math.radians(90), start=math.radians(-45))


def letters():
    g = group((0, 0, 0), -0.2)
    box((1.24, 0.5, 1.36), (-0.36, 0.1, 0.1), shiny(CREAM, 0.5), bevel=0.14, parent=g)
    stroke([(-0.72, -0.34), (-0.36, 0.56), (0.0, -0.34)], 0.11, shiny(RED), -0.18, g)
    stroke([(-0.56, 0.02), (-0.16, 0.02)], 0.085, shiny(RED), -0.18, g)
    box((0.86, 0.46, 0.92), (0.58, -0.36, -0.36), shiny(SKY, 0.5), bevel=0.12, parent=g)
    ring(0.18, 0.08, shiny(NAVY), (0.54, -0.62, -0.46), parent=g)
    capsule([(0.74, -0.62, -0.16), (0.74, -0.62, -0.66)], 0.08, shiny(NAVY), g)
    tube([(0.4, -0.62, -0.12), (0.58, -0.62, -0.06), (0.74, -0.62, -0.18)], 0.07, shiny(NAVY), parent=g)


def mouse():
    g = turned(rz=math.radians(-14), ry=math.radians(-24))
    body = smooth([(0, 0.86), (0.48, 0.68), (0.6, 0.1), (0.64, -0.5), (0.4, -0.94), (0, -1.04), (-0.4, -0.94), (-0.64, -0.5), (-0.6, 0.1), (-0.48, 0.68)], 5)
    puff(body, 0.62, shiny('#d4dbe3', 0.3), parent=g)
    line_paint = '#6b737d'
    tube([(-0.56, -0.22, 0.14), (0, -0.33, 0.06), (0.56, -0.22, 0.14)], 0.032, line_paint, parent=g)
    capsule([(0, -0.3, 0.1), (0, -0.25, 0.72)], 0.032, line_paint, g)
    capsule([(0, -0.34, 0.3), (0, -0.33, 0.54)], 0.11, shiny(TEAL), g)
    tube([(0, 0, 0.86), (0.08, 0, 1.12), (-0.2, 0, 1.28), (0.1, 0, 1.46)], 0.06, INK, parent=g)


def phone():
    g = group((0, 0, 0), -0.28)
    box((1.04, 0.26, 1.9), (0, 0, 0), '#3b424c', bevel=0.22, parent=g)
    box((0.86, 0.08, 1.62), (0, -0.12, 0), shiny('#bfe3f5', 0.18), bevel=0.09, parent=g)
    box((0.3, 0.06, 0.08), (0, -0.17, 0.7), '#3b424c', bevel=0.025, parent=g)
    shape([(-0.15, 0.46), (0.15, 0.46), (0.15, 0.04), (0.36, 0.04), (0, -0.4), (-0.36, 0.04), (-0.15, 0.04)], 0.12, shiny('#4f9a45'), 0.035, loc=(0, -0.22, 0), parent=g)
    box((0.5, 0.1, 0.1), (0, -0.2, -0.56), shiny('#4f9a45'), bevel=0.035, parent=g)


def xmas_tree():
    g = group((0, 0, 0), -0.15)
    cyl(0.15, 0.3, (0, 0, -0.98), WOOD_DEEP, parent=g)
    for r, z in ((0.86, -0.48), (0.68, -0.02), (0.48, 0.42)):
        cone(r, 0.74, '#3f7d3c', (0, 0, z), top=0.05, parent=g, bevel=0.07)
    for x, y, z, c in ((-0.52, -0.46, -0.62, RED), (0.1, -0.68, -0.66, YELLOW), (0.6, -0.4, -0.56, BLUE), (-0.28, -0.46, -0.16, YELLOW), (0.34, -0.42, -0.1, RED), (-0.08, -0.32, 0.32, BLUE), (0.2, -0.24, 0.56, YELLOW)):
        ball(0.1, (x, y, z), shiny(c, 0.2), parent=g)
    shape(star_points(0.3, 0.14), 0.14, glow(GOLD, 0.35), 0.035, (0, 0, 0.96), parent=g)


def mailbox():
    g = group((0, 0, 0), -0.5)
    blue = shiny('#3f78c0', 0.35)
    box((0.22, 0.22, 0.8), (0, 0, -0.72), WOOD_DEEP, bevel=0.05, parent=g)
    box((1.5, 0.82, 0.52), (0, 0, -0.08), blue, bevel=0.07, parent=g)
    cyl(0.41, 1.5, (0, 0, 0.18), blue, rot=SIDE, bevel=0.06, parent=g)
    disc(0.34, 0.06, shiny('#2d5783', 0.4), (0.76, 0, 0.14), 0.01, g, rot=SIDE)
    box((0.62, 0.08, 0.42), (0.86, -0.1, 0.22), WHITE, bevel=0.03, rot=(0, math.radians(-16), math.radians(8)), parent=g)
    capsule([(-0.3, -0.46, 0.0), (-0.3, -0.46, 0.86)], 0.055, shiny(RED), g)
    box((0.44, 0.08, 0.28), (-0.06, -0.46, 0.76), shiny(RED), bevel=0.04, parent=g)


def bucket():
    blue = shiny('#4f9be3', 0.35)
    ring(0.74, 0.05, metal('#8a929c'), (0, 0.06, 0.26), arc=math.pi)
    lathe([(0.001, -0.94), (0.56, -0.92), (0.78, 0.26), (0.72, 0.24), (0.52, -0.8), (0.001, -0.8)], blue, scale=(1, 0.86, 1))
    flat_ring(0.78, 0.075, shiny('#6fb2ee', 0.35), (0, 0, 0.26)).scale = (1, 0.86, 1)
    disc(0.72, 0.05, shiny('#8fd0f5', 0.1), (0, 0, 0.12), 0.01, rot=(0, 0, 0)).scale = (1, 0.86, 1)
    for s in (-1, 1):
        disc(0.09, 0.08, metal('#8a929c'), (s * 0.74, 0, 0.26), 0.02, rot=SIDE)


def coral():
    pink = shiny('#f4708f', 0.45)
    lathe([(0.001, -0.98), (0.96, -0.96), (0.72, -0.76), (0.001, -0.68)], '#eccf8f', scale=(1, 0.7, 1))
    branches = [
        [(0, 0, -0.76), (0, 0, -0.18), (0.02, 0, 0.34), (-0.06, 0, 0.9)],
        [(0, 0, -0.36), (-0.4, -0.06, 0.0), (-0.48, -0.06, 0.52)],
        [(-0.38, -0.06, 0.02), (-0.76, -0.04, 0.16), (-0.84, -0.04, 0.44)],
        [(0.02, 0, -0.16), (0.42, -0.08, 0.16), (0.46, -0.08, 0.68)],
        [(0.4, -0.08, 0.16), (0.76, -0.1, 0.26), (0.9, -0.1, 0.52)],
        [(-0.02, -0.1, -0.56), (-0.52, -0.3, -0.34), (-0.62, -0.3, -0.06)],
        [(0.02, -0.1, -0.58), (0.48, -0.3, -0.4), (0.68, -0.3, -0.12)],
    ]
    for pts in branches:
        capsule(pts, 0.14, pink, end=0.1)


ICONS = {
    'coin': coin, 'crate': crate, 'people': people, 'bolt': bolt, 'star': star, 'star-empty': star_empty, 'calendar': calendar,
    'hammer': hammer, 'spanner': spanner, 'tools': tools, 'scroll': scroll, 'backpack': backpack, 'trophy': trophy, 'map': map_,
    'log': log, 'rock': rock, 'bricks': bricks, 'window': window_pane, 'screw': screw,
    'receipt': receipt, 'money-bag': money_bag, 'money-wings': money_wings, 'gift': gift, 'party': party, 'medal': medal, 'badge': badge,
    'basket': basket, 'suitcase': suitcase, 'warning': warning, 'roadblock': roadblock, 'handshake': handshake, 'globe': globe,
    'pin': pin, 'lock': lock, 'key': key, 'old-key': old_key, 'books': books, 'teddy': teddy, 'candle': candle,
    'picture': picture, 'sunhat': sunhat, 'compass': compass, 'newspaper': newspaper, 'ticket': ticket, 'trumpet': trumpet,
    'tag': tag, 'cart': cart, 'shirt': shirt, 'sofa': sofa, 'yarn': yarn, 'road': road, 'track': track, 'bulb': bulb, 'plug': plug,
    'extinguisher': extinguisher, 'barrel': barrel, 'helmet': helmet, 'camera': camera_, 'disk': disk, 'trash': trash,
    'check-box': check_box, 'box-empty': box_empty, 'pause': pause, 'fast-forward': fast_forward, 'question': question,
    'arrow-up': arrow_up, 'arrow-down': arrow_down, 'refresh': refresh, 'cog': cog, 'stopwatch': stopwatch, 'clock': clock,
    'heart': heart, 'chart-bars': chart_bars, 'chart-up': chart_up, 'clipboard': clipboard, 'speaker': speaker, 'letters': letters,
    'mouse': mouse, 'phone': phone, 'info': info, 'xmas-tree': xmas_tree, 'mailbox': mailbox, 'bucket': bucket, 'coral': coral,
}
