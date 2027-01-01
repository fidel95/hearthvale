"""Weather, plants, food and animals."""
import math

from icon_kit import *  # noqa: F401,F403 (shapes and paints)
from lib import ball, box, cyl, group, tube


def cloud(g, color='#eef2f6', z=0.0):
    for x, dz, r in ((-0.56, 0.02, 0.36), (-0.14, 0.2, 0.52), (0.36, 0.12, 0.44), (0.68, -0.04, 0.3), (0.05, -0.1, 0.42), (-0.3, -0.1, 0.36), (0.42, -0.12, 0.34)):
        ball(r, (x, 0, z + dz), color, (1, 0.75, 1), parent=g)


# ---- weather -----------------------------------------------------------------
def sun():
    disc(0.56, 0.4, shiny('#ffc93c', 0.45), (0, 0, 0), 0.18)
    for i in range(8):
        a = TAU * i / 8
        capsule([(math.cos(a) * 0.78, 0, math.sin(a) * 0.78), (math.cos(a) * 1.02, 0, math.sin(a) * 1.02)], 0.11, '#ffb21f')


def snowflake():
    ice = shiny('#8ecbf0', 0.25)
    for i in range(6):
        g = turned((0, 0, 0), ry=TAU * i / 6)
        capsule([(0, 0, 0), (0, 0, 1.0)], 0.09, ice, g)
        for z, n in ((0.52, 0.3), (0.76, 0.2)):
            for s in (-1, 1):
                capsule([(0, 0, z), (s * n, 0, z + n * 0.8)], 0.065, ice, g)
    disc(0.2, 0.24, ice, (0, 0, 0), 0.08)


def rain():
    g = group((0, 0, 0), -0.2)
    cloud(g, '#d6dfe9', 0.3)
    for x, z in ((-0.5, -0.6), (0.02, -0.76), (0.54, -0.6)):
        shape(drop_points(0.15, 0.36), 0.22, shiny(BLUE, 0.25), 0.07, loc=(x, -0.1, z), parent=g)


def tornado():
    for i, (x, z, r, t) in enumerate(((0.0, 0.82, 0.86, 0.17), (0.12, 0.46, 0.66, 0.16), (-0.08, 0.12, 0.5, 0.15), (0.1, -0.2, 0.36, 0.13), (-0.04, -0.5, 0.24, 0.11), (0.08, -0.76, 0.13, 0.09))):
        flat_ring(r, t, '#9fb0bd' if i % 2 == 0 else '#bccad4', (x, 0, z))
    for x, z, c in ((-0.9, -0.5, WOOD), (0.8, -0.2, LEAF), (0.62, -0.7, RED)):
        box((0.18, 0.14, 0.14), (x, -0.2, z), c, bevel=0.03, rot=(0.4, 0.6, 0.3))


def wave():
    water = shiny('#3f97cf', 0.25)
    shape(smooth([(-1.1, -0.7), (-0.9, 0.0), (-0.4, 0.6), (0.2, 0.86), (0.72, 0.68), (0.86, 0.34), (0.62, 0.12), (0.4, 0.3), (0.12, 0.28), (-0.06, -0.02), (0.14, -0.32), (0.62, -0.42), (1.1, -0.26), (1.05, -0.8), (0, -0.86)]), 0.6, water, 0.14)
    for x, z, r in ((0.16, 0.86, 0.17), (0.5, 0.83, 0.15), (0.78, 0.66, 0.14), (0.88, 0.42, 0.12), (-0.14, 0.76, 0.13), (1.0, -0.22, 0.12), (0.72, -0.38, 0.14)):
        ball(r, (x, -0.22, z), WHITE)
    tube([(-0.72, -0.34, -0.3), (-0.46, -0.34, 0.2), (-0.1, -0.34, 0.46)], 0.055, '#a8dcf2', taper=0.4)


def flame_shape(s, color, y, parent=None, z=0.0):
    pts = [(0.04, 1.08), (0.26, 0.66), (0.5, 0.74), (0.7, 0.24), (0.7, -0.32), (0.42, -0.8), (0.0, -0.94), (-0.42, -0.8), (-0.7, -0.34), (-0.64, 0.14), (-0.4, 0.46), (-0.3, 0.16), (-0.2, 0.62)]
    shape(smooth([(x * s, v * s + z) for x, v in pts], 5), 0.34 * s + 0.1, color, 0.12 * s, loc=(0, y, 0), parent=parent)


def fire():
    flame_shape(1.0, glow('#ef6024', 0.45), 0)
    flame_shape(0.62, glow('#fa9b26', 0.55), -0.14, z=-0.34)
    flame_shape(0.34, glow('#ffe066', 0.7), -0.26, z=-0.56)


def drop():
    shape(drop_points(0.66, 1.45, 0, -0.35), 0.5, shiny('#4aa4e2', 0.2), 0.22)
    ball(0.14, (-0.3, -0.3, -0.32), '#d6f0ff', (0.8, 0.4, 1.3), rot=(0, math.radians(20), 0))


def half_moon():
    left = arc(0.95, 90, 270, n=24)
    right = arc(0.95, -90, 90, n=24)
    shape(left, 0.34, shiny('#ffc93c', 0.45), 0.1)
    shape(right, 0.34, shiny('#4a5f94', 0.45), 0.1)
    for x, z, r in ((0.5, 0.3, 0.13), (0.34, -0.36, 0.18), (0.66, -0.1, 0.08)):
        ball(r, (x, -0.17, z), '#8fa0c8', (1, 0.35, 1))


def sparkles():
    for x, z, r in ((-0.2, -0.1, 0.9), (0.66, 0.6, 0.42), (0.6, -0.66, 0.3)):
        shape(star_points(r, r * 0.26, 4), r * 0.34, shiny(GOLD, 0.35), r * 0.1, loc=(x, 0, z))


# ---- plants ------------------------------------------------------------------
def blossom():
    for i in range(5):
        a = TAU * i / 5 + math.pi / 2
        ball(0.46, (math.cos(a) * 0.54, 0, math.sin(a) * 0.54), '#f6a5c2', (1, 0.34, 1))
        ball(0.2, (math.cos(a) * 0.44, -0.12, math.sin(a) * 0.44), '#fbd0de', (1, 0.3, 1))
    ball(0.27, (0, -0.18, 0), shiny(YELLOW, 0.5), (1, 0.7, 1))
    for i in range(7):
        a = TAU * i / 7
        ball(0.055, (math.cos(a) * 0.14, -0.38, math.sin(a) * 0.14), ORANGE)


def maple(s, color, loc, lean, parent=None):
    half = [(0.0, 1.0), (0.18, 0.62), (0.5, 0.74), (0.42, 0.34), (0.94, 0.38), (0.7, 0.04), (0.86, -0.18), (0.36, -0.26), (0.4, -0.54), (0.06, -0.42)]
    pts = half + [(-x, z) for x, z in reversed(half[1:])]
    g = turned(loc, ry=math.radians(lean), parent=parent)
    shape([(x * s, z * s) for x, z in pts], 0.14, color, 0.035, parent=g)
    capsule([(0, -0.08, -0.72 * s), (0, -0.08, -0.3 * s), (0.04, -0.08, 0.5 * s)], 0.035, '#8a3f22', g)


def fall_leaves():
    maple(0.72, '#c8482c', (0.36, 0.18, 0.28), 30)
    maple(0.9, '#f0912e', (-0.18, -0.06, -0.06), -18)


def clump(g, x, y, z, r, color):
    ball(r, (x, y, z), color, parent=g)
    for i in range(7):
        a = TAU * i / 7
        ball(r * 0.42, (x + math.cos(a) * r * 0.82, y - r * 0.15, z + math.sin(a) * r * 0.72), color, parent=g)


def tree():
    g = group((0, 0, 0), -0.2)
    capsule([(0, 0, -1.02), (0, 0, -0.3)], 0.17, WOOD_DEEP, g, end=0.12)
    clump(g, 0, 0.02, 0.3, 0.6, LEAF_DEEP)
    clump(g, -0.36, -0.28, 0.12, 0.36, LEAF)
    clump(g, 0.34, -0.3, 0.22, 0.34, LEAF)
    clump(g, -0.06, -0.36, 0.56, 0.34, '#9ccb5a')


def pine():
    g = group((0, 0, 0), -0.2)
    cyl(0.14, 0.4, (0, 0, -0.92), WOOD_DEEP, parent=g)
    for i, (r, z, c) in enumerate(((0.8, -0.38, '#3f7d3c'), (0.64, 0.1, '#4b8c42'), (0.46, 0.54, '#5a9c49'))):
        cone(r, 0.76, c, (0, 0, z), top=0.06, parent=g, bevel=0.08)


def herb():
    for lean, w, h, c, y in ((-64, 0.4, 1.0, LEAF_DEEP, 0.1), (64, 0.4, 1.0, LEAF_DEEP, 0.1), (-34, 0.46, 1.34, LEAF, 0), (34, 0.46, 1.34, LEAF, 0), (0, 0.52, 1.6, '#93c95f', -0.1)):
        leaf(w, h, c, (lean / 200, y, -0.78), lean, 0.14, vein='#4d8a3a')
    lathe([(0.001, -1.0), (0.46, -0.98), (0.4, -0.8), (0.2, -0.7), (0.001, -0.68)], BROWN)


def seedling():
    lathe([(0.001, -0.98), (0.95, -0.96), (0.78, -0.7), (0.4, -0.52), (0.001, -0.48)], '#8a5a38', scale=(1, 0.8, 1))
    capsule([(0, 0, -0.55), (0.04, 0, -0.05), (0, 0, 0.3)], 0.085, '#6faf45')
    leaf(0.6, 0.94, '#8fce58', (0, -0.04, 0.24), -56, 0.16, vein='#57963a')
    leaf(0.6, 0.94, '#77bb47', (0, 0.0, 0.24), 56, 0.16, vein='#57963a')


def wheat():
    gold = '#e9b744'
    for x0, x1, z1 in ((-0.1, -0.62, 0.34), (0.0, 0.0, 0.6), (0.1, 0.62, 0.34)):
        capsule([(x0, 0, -1.0), ((x0 + x1) / 2, 0, -0.3), (x1, 0, z1 - 0.2)], 0.045, '#c9973a')
        lean = math.atan2(x1 - (x0 + x1) / 2, z1 + 0.1)
        g = turned((x1, 0, z1 - 0.2), ry=lean)
        for k in range(4):
            for s in (-1, 1):
                ball(0.13, (s * 0.11, -0.03, 0.08 + k * 0.18), gold, (0.7, 0.75, 1.3), rot=(0, s * 0.45, 0), parent=g)
        ball(0.12, (0, -0.03, 0.82), gold, (0.7, 0.75, 1.4), parent=g)
    flat_ring(0.17, 0.085, RED, (0, 0, -0.62))


def wilted():
    capsule([(-0.1, 0, -1.0), (-0.16, 0, -0.2), (0.0, 0, 0.36), (0.34, 0, 0.5), (0.54, 0, 0.26)], 0.07, '#8d9a48')
    leaf(0.34, 0.76, '#a39a46', (-0.16, 0, -0.5), -118, 0.1)
    for i, (dx, lean) in enumerate(((-0.24, 34), (0.24, -34), (0.0, 0))):
        g = turned((0.56 + dx * 0.5, -0.04 - i * 0.07, 0.2), ry=math.radians(180 + lean))
        shape(leaf_points(0.34, 0.78, 0, 0.38), 0.1, '#b0643c' if lean else '#c4764a', 0.035, parent=g)
    ball(0.17, (0.56, -0.1, 0.24), '#6b3f28')
    shape(leaf_points(0.2, 0.34), 0.08, '#b0643c', 0.03, loc=(0.2, -0.2, -0.8), rot=(0, math.radians(70), 0))


def sunflower():
    capsule([(0, 0.1, -1.1), (0, 0.1, -0.1)], 0.09, '#5f9a3f')
    leaf(0.42, 0.72, LEAF, (0, 0.06, -0.95), 62, 0.1, vein='#4d8a3a')
    c = (0, 0, 0.14)
    for ring_n, r, h, color, y in ((14, 0.5, 0.52, '#f4a91e', 0.06), (14, 0.42, 0.46, '#fbc82e', -0.04)):
        for i in range(ring_n):
            a = TAU * (i + (0.5 if y < 0 else 0)) / ring_n
            g = turned((c[0] + math.cos(a) * 0.28, y, c[2] + math.sin(a) * 0.28), ry=math.pi / 2 - a)
            shape(leaf_points(0.24, h, 0, h / 2), 0.1, color, 0.035, parent=g)
    disc(0.38, 0.22, '#7a4a25', (0, -0.1, 0.14), 0.09)
    for i in range(14):
        a = i * 2.4
        r = 0.09 * math.sqrt(i)
        ball(0.04, (math.cos(a) * r, -0.22, 0.14 + math.sin(a) * r), '#5a3319')


def pumpkin():
    for x, s, c in ((-0.48, 0.86, '#e87d22'), (0.48, 0.86, '#e87d22'), (-0.22, 0.98, '#f28e2b'), (0.22, 0.98, '#f28e2b'), (0, 1.02, '#f79a34')):
        ball(0.66 * s, (x, -0.1 * s + abs(x) * 0.25, -0.12), shiny(c, 0.45), (0.66, 0.9, 1.0))
    capsule([(0, -0.1, 0.46), (0.06, -0.1, 0.72), (0.24, -0.1, 0.86)], 0.12, '#6f8f3a', end=0.08)
    leaf(0.34, 0.56, LEAF, (-0.06, -0.2, 0.52), -70, 0.08, vein='#4d8a3a')


def mushroom():
    lathe([(0.001, -1.0), (0.34, -0.98), (0.3, -0.6), (0.26, -0.15), (0.001, -0.1)], CREAM)
    lathe([(0.26, -0.18), (0.96, -0.2), (1.02, -0.08), (0.9, 0.3), (0.6, 0.62), (0.001, 0.76)], shiny(RED, 0.4))
    for a, z, r in ((-90, 0.52, 0.16), (-140, 0.18, 0.15), (-45, 0.22, 0.17), (-112, -0.02, 0.09), (-68, -0.04, 0.08), (-170, 0.1, 0.1), (-10, 0.12, 0.1)):
        rad = 0.96 if z < 0 else 0.93 if z < 0.3 else 0.7
        ball(r, (math.cos(math.radians(a)) * rad, math.sin(math.radians(a)) * rad, z), WHITE, (1, 1, 0.7))


# ---- fruit and vegetables ----------------------------------------------------
def strawberry():
    profile = [(0.001, -1.0), (0.24, -0.9), (0.56, -0.52), (0.76, -0.05), (0.72, 0.32), (0.46, 0.52), (0.001, 0.54)]
    lathe(profile, shiny('#e0392f', 0.34), scale=(1, 0.82, 1))
    for z, r, n in ((-0.62, 0.44, 3), (-0.3, 0.66, 4), (0.04, 0.755, 5), (0.32, 0.72, 4)):
        for i in range(n):
            a = math.radians(-160 + 140 * (i + 0.5) / n)
            ball(0.045, (math.cos(a) * r, math.sin(a) * r * 0.82 - 0.005, z), '#ffd66b', (1, 0.7, 1.35))
    for lean in (-100, -58, 0, 58, 100):
        leaf(0.34, 0.6, LEAF_DEEP if abs(lean) > 60 else LEAF, (0, -0.2 if lean == 0 else -0.05, 0.5), lean, 0.14)
    capsule([(0, 0, 0.55), (0.06, 0, 0.98)], 0.07, LEAF_DEEP)


def carrot():
    orange = shiny('#f27f1b', 0.5)
    capsule([(0.34, 0, 0.34), (-0.16, 0, -0.18), (-0.78, 0, -0.86)], 0.36, orange, end=0.05)
    for x, z, w in ((0.06, 0.18, 0.28), (-0.24, -0.22, 0.2), (-0.44, -0.54, 0.13)):
        capsule([(x - w * 0.5, -0.32 * (w / 0.28) - 0.02, z + w * 0.4), (x + w * 0.25, -0.34 * (w / 0.28) - 0.02, z - w * 0.1)], 0.028, '#c65c0c')
    for lean, h, c in ((8, 0.9, LEAF_DEEP), (44, 1.0, LEAF), (80, 0.86, LEAF_DEEP)):
        leaf(0.34, h, c, (0.44, 0, 0.46), lean, 0.12)


def tomato():
    ball(0.88, (0, 0, -0.08), shiny('#e23c2c', 0.26), (1.04, 0.96, 0.9))
    for i in range(6):
        a = TAU * i / 6 + 0.3
        capsule([(0, -0.1, 0.68), (math.cos(a) * 0.3, -0.1 + math.sin(a) * 0.3, 0.74), (math.cos(a) * 0.56, -0.1 + math.sin(a) * 0.56, 0.58)], 0.09, LEAF_DEEP, end=0.015)
    capsule([(0, -0.1, 0.68), (0.08, -0.1, 1.04)], 0.07, LEAF_DEEP)
    ball(0.13, (-0.42, -0.7, 0.2), '#ff9a8a', (1, 0.4, 1.4), rot=(0, math.radians(30), 0))


def corn():
    g = turned((0, 0, 0), ry=math.radians(28))
    ball(0.5, (0, 0, 0.12), '#e9b52c', (0.9, 0.9, 1.85), parent=g)
    for k in range(9):
        z = -0.5 + k * 0.17
        w = math.sqrt(max(0.05, 1 - ((z - 0.12) / 0.93) ** 2)) * 0.45
        for i in range(5):
            a = math.radians(-150 + 30 * i)
            ball(0.095, (math.cos(a) * w, math.sin(a) * w, z), shiny('#fbd23c', 0.4), parent=g)
    for s, c in ((-1, LEAF), (1, LEAF_DEEP)):
        capsule([(s * 0.06, -0.1, -0.92), (s * 0.48, -0.22, -0.4), (s * 0.5, -0.16, 0.3), (s * 0.72, -0.1, 0.66)], 0.2, c, g, end=0.02)
    capsule([(0, 0, -1.14), (0, 0, -0.86)], 0.11, LEAF_DEEP, g)


def grapes():
    purple = shiny('#7a4fa8', 0.3)
    for row, (z, n) in enumerate(((0.34, 4), (-0.04, 3), (-0.42, 2), (-0.8, 1))):
        for i in range(n):
            x = (i - (n - 1) / 2) * 0.43
            ball(0.25, (x, -0.1 if row % 2 else 0.02, z), purple)
    for x in (-0.22, 0.22):
        ball(0.24, (x, 0.22, 0.14), '#63408c')
    capsule([(0, 0.05, 0.55), (0.04, 0.05, 0.86), (0.22, 0.05, 1.02)], 0.065, WOOD_DEEP)
    maple(0.42, LEAF, (-0.34, -0.1, 0.74), -34)


def potato():
    g = turned((0, 0, 0), ry=math.radians(-18))
    skin = '#c79658'
    ball(0.72, (-0.16, 0, 0), skin, (1.12, 0.86, 0.9), parent=g)
    ball(0.58, (0.42, 0.04, -0.06), skin, (1.05, 0.86, 0.94), parent=g)
    for x, z in ((-0.52, 0.18), (-0.1, -0.28), (0.3, 0.16), (0.66, -0.14), (-0.18, 0.34)):
        ball(0.055, (x, -0.63 if x < 0.4 else -0.48, z), '#8a6032', (1.5, 0.5, 0.8), parent=g)


def apple():
    lathe([(0.001, -0.72), (0.3, -0.86), (0.66, -0.68), (0.9, -0.12), (0.86, 0.34), (0.56, 0.64), (0.24, 0.66), (0.001, 0.52)], shiny('#df3a33', 0.24), scale=(1, 0.92, 1))
    capsule([(0, 0, 0.5), (0.02, 0, 0.82), (0.16, 0, 1.06)], 0.07, WOOD_DEEP)
    leaf(0.36, 0.66, LEAF, (0.06, -0.08, 0.74), 68, 0.1, vein='#4d8a3a')
    ball(0.13, (-0.46, -0.66, 0.18), '#ff9d90', (0.8, 0.4, 1.6), rot=(0, math.radians(28), 0))


def cherries():
    for x, z in ((-0.5, -0.5), (0.46, -0.64)):
        ball(0.47, (x, 0, z), shiny('#cf2138', 0.2))
        ball(0.09, (x - 0.18, -0.42, z + 0.16), '#ff97a2', (0.8, 0.4, 1.4))
        capsule([(x, -0.06, z + 0.4), (x * 0.5 + 0.02, -0.06, 0.4), (0.16, -0.06, 0.86)], 0.05, '#6f8f3a')
    leaf(0.44, 0.8, LEAF, (0.14, -0.06, 0.82), 66, 0.1, vein='#4d8a3a')


def orange():
    ball(0.9, (0, 0, -0.08), shiny('#f8931e', 0.42))
    for i in range(34):
        a, z = i * 2.4, 1 - (i + 0.5) * 2 / 34
        r = math.sqrt(1 - z * z)
        ball(0.028, (math.cos(a) * r * 0.9, math.sin(a) * r * 0.9, z * 0.9 - 0.08), '#e07b0c')
    capsule([(0, -0.1, 0.78), (0.02, -0.1, 0.96)], 0.07, '#6f8f3a')
    leaf(0.42, 0.74, LEAF_DEEP, (0.04, -0.12, 0.86), 70, 0.1, vein='#3f7a32')


# ---- food --------------------------------------------------------------------
def egg():
    lathe([(0.001, -0.95), (0.46, -0.86), (0.72, -0.38), (0.68, 0.22), (0.46, 0.68), (0.2, 0.9), (0.001, 0.95)], shiny('#f9e4c4', 0.38))


def milk():
    g = group((0, 0, 0), -0.2)
    lathe([(0.001, -0.98), (0.5, -0.98), (0.54, -0.88), (0.54, 0.16), (0.34, 0.5), (0.27, 0.62), (0.27, 0.78), (0.001, 0.78)], shiny('#f7f8f8', 0.28), parent=g)
    lathe([(0.551, -0.52), (0.551, -0.02), (0.53, -0.01)], BLUE, parent=g)
    disc(0.3, 0.16, shiny(BLUE), (0, 0, 0.84), 0.04, g, rot=(0, 0, 0))
    shape(drop_points(0.11, 0.26), 0.07, WHITE, 0.02, loc=(0, -0.55, -0.32), parent=g)


def bread():
    g = group((0, 0, 0), -0.36)
    shape(smooth([(-0.9, -0.55), (0, -0.6), (0.9, -0.55), (1.0, -0.02), (0.76, 0.42), (0, 0.6), (-0.76, 0.42), (-1.0, -0.02)]), 0.86, '#c98336', 0.22, parent=g)
    for x in (-0.48, 0.0, 0.48):
        capsule([(x - 0.14, -0.47, 0.06), (x + 0.04, -0.47, 0.34), (x + 0.16, -0.34, 0.47)], 0.07, '#f2c878', g, end=0.03)


def cheese():
    g = group((0, 0, 0), -0.34)
    shape([(-1.05, -0.55), (0.9, -0.55), (0.9, 0.5)], 0.82, '#f9c32f', 0.08, parent=g)
    shape([(-1.06, -0.52), (0.92, 0.48), (0.92, 0.58), (-1.06, -0.42)], 0.84, '#fbdb6c', 0.035, parent=g)
    for x, z, r in ((0.5, -0.1, 0.18), (0.0, -0.34, 0.12), (0.64, -0.38, 0.09), (-0.42, -0.4, 0.07), (0.62, 0.2, 0.08)):
        ball(r, (x, -0.41, z), '#d9981a', (1, 0.3, 1), parent=g)


def wine():
    glass = shiny('#d9eef4', 0.12)
    lathe([(0.001, -0.02), (0.26, 0.02), (0.54, 0.3), (0.56, 0.46), (0.001, 0.46)], shiny('#a1213f', 0.18))
    lathe([(0.56, 0.46), (0.52, 0.86), (0.48, 0.98), (0.44, 0.9), (0.47, 0.47)], glass)
    cyl(0.07, 0.8, (0, 0, -0.4), glass)
    lathe([(0.001, -0.98), (0.48, -0.96), (0.46, -0.88), (0.09, -0.78), (0.001, -0.78)], glass)
    ball(0.08, (-0.3, -0.42, 0.32), '#e8889a', (0.7, 0.4, 1.4))


def croissant():
    crust, light = '#d38a34', '#e8a84a'
    for i, (a, r, c) in enumerate(((168, 0.15, light), (142, 0.25, crust), (116, 0.34, light), (90, 0.4, crust), (64, 0.34, light), (38, 0.25, crust), (12, 0.15, light))):
        rad = math.radians(a)
        ball(r, (math.cos(rad) * 0.86, -0.02 * (i % 2), math.sin(rad) * 0.86 - 0.5), shiny(c, 0.5), (1.0, 0.95, 1.0), rot=(0, -rad, 0))


def baguette():
    g = turned((0, 0, 0), ry=math.radians(46))
    capsule([(0, 0, -1.0), (0, 0, 1.0)], 0.33, '#cd8a3c', g)
    for z in (-0.6, -0.18, 0.24, 0.66):
        capsule([(-0.2, -0.27, z - 0.14), (0.04, -0.33, z + 0.02), (0.2, -0.27, z + 0.18)], 0.065, '#f4cd80', g, end=0.035)


def cupcake():
    lathe([(0.001, -0.95), (0.5, -0.94), (0.72, -0.18), (0.001, -0.18)], '#4fa0a0')
    for i in range(16):
        a = TAU * i / 16
        capsule([(math.cos(a) * 0.5, math.sin(a) * 0.5, -0.92), (math.cos(a) * 0.72, math.sin(a) * 0.72, -0.2)], 0.045, '#68b6b0')
    pink = shiny('#f49ab8', 0.45)
    for r, t, z in ((0.6, 0.22, -0.06), (0.42, 0.21, 0.22), (0.23, 0.19, 0.46)):
        flat_ring(r, t, pink, (0, 0, z))
    ball(0.24, (0, 0, 0.6), pink)
    ball(0.2, (0, -0.05, 0.86), shiny('#d42b3d', 0.2))
    tube([(0.02, -0.05, 1.02), (0.16, -0.05, 1.22)], 0.028, '#6f8f3a')
    for i, c in enumerate((YELLOW, WHITE, BLUE, YELLOW, WHITE, BLUE, YELLOW)):
        a = math.radians(-160 + 23 * i)
        capsule([(math.cos(a) * 0.72, math.sin(a) * 0.72, 0.04 + 0.05 * (i % 2)), (math.cos(a) * 0.76, math.sin(a) * 0.76, 0.14)], 0.035, c)


def pie():
    g = turned((0, 0, 0), rx=math.radians(26))
    lathe([(0.001, -0.42), (0.72, -0.4), (1.0, 0.0), (0.86, 0.02), (0.001, 0.02)], metal('#aab6c0'), parent=g)
    disc(0.88, 0.14, '#b34328', (0, 0, 0.04), 0.04, g, rot=(0, 0, 0))
    crust = '#e7a84c'
    for x in (-0.5, -0.17, 0.17, 0.5):
        capsule([(x, -math.sqrt(0.84 - x * x), 0.14), (x, math.sqrt(0.84 - x * x), 0.14)], 0.07, crust, g)
        capsule([(-math.sqrt(0.84 - x * x), x, 0.19), (math.sqrt(0.84 - x * x), x, 0.19)], 0.07, crust, g)
    flat_ring(0.93, 0.13, crust, (0, 0, 0.08), g)


def pretzel():
    dough = shiny('#b96c28', 0.42)
    tube([(-0.5, -0.06, -0.72), (0.02, -0.08, -0.36), (0.46, 0, 0.04), (0.86, 0, 0.44), (0.6, 0, 0.86), (0.2, 0, 0.72), (0, 0, 0.3), (-0.2, 0, 0.72), (-0.6, 0, 0.86), (-0.86, 0, 0.44), (-0.46, 0.06, 0.04), (-0.02, 0.1, -0.36), (0.5, 0.06, -0.72)], 0.19, dough, steps=12)
    ball(0.19, (-0.5, -0.06, -0.72), dough)
    ball(0.19, (0.5, 0.06, -0.72), dough)
    for x, z in ((-0.72, 0.6), (-0.3, 0.84), (0.34, 0.8), (0.82, 0.5), (0.6, 0.16), (-0.64, 0.14), (0.16, -0.24), (-0.28, -0.56)):
        box((0.09, 0.06, 0.07), (x, -0.22, z), WHITE, bevel=0.02, rot=(0.3, 0.7, 0.2))


def honey():
    amber = shiny('#e8a01e', 0.22)
    lathe([(0.001, -0.95), (0.56, -0.94), (0.84, -0.6), (0.86, -0.15), (0.62, 0.25), (0.52, 0.34), (0.52, 0.52), (0.001, 0.52)], amber)
    flat_ring(0.54, 0.08, '#c9821a', (0, 0, 0.44))
    lathe([(0.001, 0.52), (0.62, 0.54), (0.6, 0.7), (0.001, 0.72)], WOOD)
    ball(0.13, (0, 0, 0.8), WOOD_DEEP)
    shape(smooth([(-0.4, 0.34), (0.12, 0.36), (0.1, 0.06), (0.0, -0.26), (-0.1, 0.04), (-0.34, 0.1)]), 0.1, shiny('#ffc23a', 0.2), 0.04, loc=(-0.08, -0.72, 0))
    box((0.74, 0.08, 0.42), (0, -0.83, -0.46), CREAM, bevel=0.1)
    ball(0.13, (0, -0.88, -0.46), shiny(YELLOW), (1.4, 0.4, 0.9))


def preserves():
    lathe([(0.001, -0.95), (0.6, -0.95), (0.7, -0.85), (0.7, 0.28), (0.55, 0.46), (0.001, 0.46)], shiny('#e2532c', 0.18))
    lathe([(0.001, 0.46), (0.64, 0.46), (0.66, 0.74), (0.5, 0.84), (0.001, 0.86)], '#c93a34')
    flat_ring(0.65, 0.05, CREAM, (0, 0, 0.52))
    box((0.86, 0.1, 0.62), (0, -0.68, -0.24), CREAM, bevel=0.12)
    ball(0.17, (0, -0.74, -0.24), shiny(ORANGE), (1, 0.4, 1))
    leaf(0.14, 0.26, LEAF, (0.04, -0.82, -0.12), 40, 0.05)


# ---- animals ------------------------------------------------------------------
def lobster():
    red = shiny('#d9452f', 0.36)
    ball(0.36, (0, 0, 0.2), red, (1, 0.72, 1.25))
    for i, (z, r) in enumerate(((-0.18, 0.31), (-0.44, 0.26), (-0.66, 0.21))):
        ball(r, (0, 0, z), red, (1.12, 0.75, 0.82))
    for i, lean in enumerate((-46, 46, 0)):
        g = turned((0, -0.06 * i, -0.76), ry=math.radians(180 + lean))
        shape(leaf_points(0.26, 0.42, 0, 0.18), 0.14, red, 0.05, parent=g)
    for s in (-1, 1):
        capsule([(s * 0.22, 0, 0.3), (s * 0.66, -0.04, 0.38), (s * 0.68, -0.04, 0.66)], 0.1, red)
        shape([(s * 0.5, 0.66), (s * 0.46, 1.08), (s * 0.62, 0.9), (s * 0.72, 1.16), (s * 0.98, 0.94), (s * 0.92, 0.64), (s * 0.72, 0.54)], 0.24, red, 0.08)
        tube([(s * 0.08, -0.1, 0.6), (s * 0.2, -0.1, 0.96), (s * 0.06, -0.1, 1.2)], 0.022, red)
        ball(0.07, (s * 0.15, -0.28, 0.56), INK)
        for k in range(3):
            capsule([(s * 0.24, 0, 0.08 - k * 0.22), (s * 0.58, -0.02, -0.04 - k * 0.26)], 0.045, red, end=0.025)


def fish():
    g = turned((0, 0, 0), ry=math.radians(-12))
    ball(0.66, (0.14, 0, 0), shiny('#3f9fc4', 0.28), (1.28, 0.58, 0.9), parent=g)
    ball(0.52, (0.18, -0.08, -0.18), '#b9e3ea', (1.3, 0.62, 0.6), parent=g)
    fin = shiny('#f29132', 0.4)
    shape([(-0.6, 0.08), (-1.18, 0.54), (-1.0, 0.0), (-1.18, -0.54), (-0.6, -0.08)], 0.2, fin, 0.07, parent=g)
    shape([(-0.12, 0.52), (0.18, 0.9), (0.46, 0.54)], 0.14, fin, 0.045, parent=g)
    shape([(-0.06, -0.5), (0.06, -0.8), (0.34, -0.52)], 0.14, fin, 0.045, parent=g)
    ball(0.16, (0.62, -0.34, 0.16), WHITE, parent=g)
    ball(0.085, (0.65, -0.47, 0.17), INK, parent=g)
    tube([(0.34, -0.4, 0.34), (0.24, -0.42, 0.02), (0.34, -0.38, -0.28)], 0.032, '#2c7796', parent=g)


def bee():
    g = turned((0, 0, 0), ry=math.radians(-14))
    ball(0.6, (-0.16, 0, -0.12), shiny('#f8c51e', 0.45), (1.25, 0.95, 0.95), parent=g)
    for x, r in ((-0.38, 0.535), (0.04, 0.545)):
        ring(r, 0.095, '#3a332c', (x, 0, -0.12), (0, 0, math.pi / 2), g)
    ball(0.38, (0.62, -0.06, -0.02), '#3a332c', parent=g)
    ball(0.1, (0.72, -0.38, 0.06), WHITE, parent=g)
    ball(0.055, (0.74, -0.47, 0.07), INK, parent=g)
    for x, z, lean, s in ((-0.34, 0.6, -28, 1.0), (0.16, 0.62, 18, 0.84)):
        ball(0.36 * s, (x, 0.05, z), shiny('#dcf0fb', 0.15), (0.72, 0.18, 1.2), rot=(0, math.radians(lean), 0), parent=g)
    cone(0.13, 0.3, '#3a332c', (-1.0, 0, -0.12), rot=(0, -math.pi / 2, 0), parent=g)
    for s in (0.0, 0.26):
        capsule([(0.7 + s * 0.4, -0.1, 0.28), (0.82 + s, -0.1, 0.72)], 0.03, '#3a332c', g)
        ball(0.07, (0.82 + s, -0.1, 0.74), '#3a332c', parent=g)


def shell():
    base = '#f4b58e'
    pts = [(-0.2, -0.86), (-0.98, -0.02)] + [(math.cos(math.radians(a)) * (1.06 + 0.07 * (i % 2)), -0.2 + math.sin(math.radians(a)) * (1.06 + 0.07 * (i % 2))) for i, a in enumerate(range(165, 10, -11))] + [(0.98, -0.02), (0.2, -0.86)]
    shape(pts, 0.3, shiny(base, 0.4), 0.09)
    for a in (150, 128, 106, 90, 74, 52, 30):
        capsule([(0, -0.17, -0.76), (math.cos(math.radians(a)) * 0.94, -0.17, -0.2 + math.sin(math.radians(a)) * 0.94)], 0.028, '#fbd8bd', end=0.06)
    box((0.66, 0.34, 0.24), (0, 0, -0.86), '#e79a72', bevel=0.09)


def crab():
    red = shiny('#e24a2e', 0.36)
    ball(0.62, (0, 0, -0.2), red, (1.25, 0.85, 0.78))
    for s in (-1, 1):
        capsule([(s * 0.5, -0.1, -0.06), (s * 0.86, -0.1, 0.18), (s * 0.76, -0.1, 0.46)], 0.1, red)
        shape([(s * 0.56, 0.44), (s * 0.5, 0.86), (s * 0.68, 0.7), (s * 0.8, 0.98), (s * 1.06, 0.72), (s * 0.98, 0.42), (s * 0.78, 0.34)], 0.24, red, 0.08)
        capsule([(s * 0.18, -0.34, 0.14), (s * 0.24, -0.34, 0.46)], 0.065, red)
        ball(0.13, (s * 0.24, -0.36, 0.54), WHITE)
        ball(0.07, (s * 0.24, -0.47, 0.55), INK)
        for k in range(3):
            capsule([(s * 0.6, 0, -0.3 - k * 0.08), (s * (0.98 - k * 0.04), -0.02, -0.34 - k * 0.2), (s * (0.94 - k * 0.14), -0.02, -0.62 - k * 0.18)], 0.065, red, end=0.03)
    tube([(-0.2, -0.54, -0.26), (0, -0.56, -0.34), (0.2, -0.54, -0.26)], 0.032, '#8f2a1c')


def chicken():
    g = group((0, 0, 0), -0.2)
    white = '#f9f5ec'
    ball(0.62, (-0.1, 0, -0.22), white, (1.1, 0.9, 0.98), parent=g)
    for dz, lean in ((0.3, -32), (0.1, -56), (-0.12, -76)):
        ball(0.28, (-0.74, 0.04, dz), white, (0.6, 0.7, 1.35), rot=(0, math.radians(lean), 0), parent=g)
    ball(0.38, (0.38, -0.06, 0.4), white, parent=g)
    for x, z, r in ((0.24, 0.82, 0.12), (0.4, 0.88, 0.14), (0.56, 0.8, 0.11)):
        ball(r, (x, -0.06, z), shiny(RED), parent=g)
    cone(0.15, 0.32, shiny(ORANGE), (0.84, -0.14, 0.34), rot=(0, math.pi / 2, 0), parent=g)
    ball(0.1, (0.72, -0.2, 0.14), shiny(RED), (0.8, 0.8, 1.3), parent=g)
    ball(0.075, (0.55, -0.39, 0.46), INK, parent=g)
    ball(0.3, (-0.14, -0.52, -0.2), '#ece5d6', (1.25, 0.45, 0.8), parent=g)
    for x in (-0.24, 0.16):
        capsule([(x, -0.1, -0.76), (x, -0.1, -1.04)], 0.055, ORANGE, g)
        capsule([(x, -0.1, -1.04), (x + 0.2, -0.22, -1.06)], 0.05, ORANGE, g)


ICONS = {
    'sun': sun, 'snowflake': snowflake, 'rain': rain, 'tornado': tornado, 'wave': wave, 'fire': fire, 'drop': drop,
    'half-moon': half_moon, 'sparkles': sparkles, 'blossom': blossom, 'fall-leaves': fall_leaves, 'tree': tree, 'pine': pine,
    'herb': herb, 'seedling': seedling, 'wheat': wheat, 'wilted': wilted, 'sunflower': sunflower, 'pumpkin': pumpkin,
    'mushroom': mushroom, 'strawberry': strawberry, 'carrot': carrot, 'tomato': tomato, 'corn': corn, 'grapes': grapes,
    'potato': potato, 'apple': apple, 'cherries': cherries, 'orange': orange, 'egg': egg, 'milk': milk, 'bread': bread,
    'cheese': cheese, 'wine': wine, 'croissant': croissant, 'baguette': baguette, 'cupcake': cupcake, 'pie': pie,
    'pretzel': pretzel, 'honey': honey, 'jar': preserves, 'lobster': lobster, 'fish': fish, 'bee': bee,
    'shell': shell, 'crab': crab, 'chicken': chicken,
}
