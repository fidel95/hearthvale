"""People: the quest givers and neighbors, and a few things about people."""
import math

from icon_kit import *  # noqa: F401,F403 (shapes and paints)
from lib import ball, box, cyl, group, tube

PALE, WARM, TAN, DEEP = '#f7cba4', '#e8b083', '#c68a5c', '#96603f'


def shoulders(color, g):
    lathe([(0.74, -0.98), (0.76, -0.8), (0.68, -0.56), (0.5, -0.38), (0.24, -0.28), (0.001, -0.27)], color, parent=g, scale=(1, 0.72, 1))


def bust(skin, shirt, hair='#5a3a26', style='short', loc=(0, 0, 0), scale=1.0, parent=None, turn=-0.14):
    """Head and shoulders, the shape of every person here."""
    g = group(loc, turn, scale, parent)
    shoulders(shirt, g)
    cyl(0.17, 0.2, (0, 0, -0.24), skin, parent=g)
    ball(0.5, (0, 0, 0.18), skin, (1, 0.92, 1.02), parent=g)
    for s in (-1, 1):
        ball(0.11, (s * 0.49, 0.02, 0.14), skin, parent=g)
        ball(0.062, (s * 0.17, -0.45, 0.2), INK, (1, 0.6, 1.25), parent=g)
        ball(0.085, (s * 0.29, -0.385, 0.03), '#ee9581', (1, 0.32, 0.7), parent=g)
    tube([(-0.11, -0.455, -0.0), (0, -0.475, -0.055), (0.11, -0.455, -0.0)], 0.024, '#7a3b30', parent=g)
    if style != 'bald':
        ball(0.53, (0, 0.09, 0.34), hair, (1.01, 0.9, 0.8), parent=g)
    if style == 'long':
        ball(0.52, (0, 0.22, 0.06), hair, (1.08, 0.7, 1.0), parent=g)
        for s in (-1, 1):
            capsule([(s * 0.47, 0.0, 0.34), (s * 0.54, 0.02, 0.0), (s * 0.49, 0.06, -0.3)], 0.13, hair, g)
    if style == 'bun':
        ball(0.24, (0, 0.14, 0.82), hair, parent=g)
    if style == 'braids':
        for s in (-1, 1):
            for k in range(4):
                ball(0.12 - k * 0.008, (s * 0.53, -0.02, 0.14 - k * 0.17), hair, parent=g)
            ball(0.07, (s * 0.53, -0.06, -0.52), RED, parent=g)
    if style == 'curly':
        for i in range(9):
            a = math.pi * i / 8
            ball(0.18, (math.cos(a) * 0.46, 0.02, 0.34 + math.sin(a) * 0.34), hair, parent=g)
    return g


# ---- hats ------------------------------------------------------------------
def hardhat(g, color=YELLOW):
    lathe([(0.56, 0.45), (0.55, 0.62), (0.45, 0.78), (0.25, 0.88), (0.001, 0.9)], shiny(color), parent=g)
    lathe([(0.68, 0.42), (0.68, 0.47), (0.55, 0.5)], shiny(color), parent=g)
    tube([(0, -0.5, 0.56), (0, -0.3, 0.86), (0, 0.1, 0.94), (0, 0.46, 0.72)], 0.055, shiny(color), parent=g)


def chef_hat(g):
    cyl(0.44, 0.26, (0, 0, 0.66), WHITE, bevel=0.05, parent=g)
    for x, y, z, r in ((-0.27, 0, 0.92, 0.27), (0.27, 0, 0.92, 0.27), (0, -0.05, 1.02, 0.31), (0, 0.2, 0.94, 0.28)):
        ball(r, (x, y, z), WHITE, parent=g)


def officer_cap(g, color, badge=GOLD):
    lathe([(0.5, 0.46), (0.52, 0.6), (0.68, 0.77), (0.62, 0.85), (0.3, 0.91), (0.001, 0.91)], color, parent=g)
    lathe([(0.54, 0.46), (0.552, 0.58), (0.5, 0.59)], '#2a2f38', parent=g)
    ball(0.3, (0, -0.47, 0.46), '#23262e', (1.2, 0.75, 0.15), parent=g)
    disc(0.11, 0.08, metal(badge), (0, -0.58, 0.68), 0.02, g)


def straw_hat(g, band=RED):
    tip = (math.radians(-9), 0, 0)
    lathe([(0.88, 0.5), (0.89, 0.55), (0.5, 0.6), (0.46, 0.82), (0.3, 0.92), (0.001, 0.94)], '#e8bc57', parent=g, rot=tip)
    lathe([(0.51, 0.59), (0.5, 0.7), (0.47, 0.72)], band, parent=g, rot=tip)


def beret(g, color):
    ball(0.6, (-0.09, 0.03, 0.68), color, (1.05, 0.95, 0.36), rot=(0, math.radians(-13), 0), parent=g)
    capsule([(-0.12, 0, 0.86), (-0.16, 0, 0.98)], 0.04, color, g)


def cap(g, color):
    lathe([(0.545, 0.42), (0.53, 0.6), (0.42, 0.75), (0.22, 0.83), (0.001, 0.85)], color, parent=g)
    ball(0.33, (0, -0.48, 0.47), color, (1.1, 0.82, 0.17), parent=g)
    ball(0.07, (0, 0, 0.86), color, parent=g)


def glasses(g):
    for s in (-1, 1):
        ring(0.13, 0.028, INK, (s * 0.18, -0.5, 0.2), parent=g)
    capsule([(-0.06, -0.51, 0.22), (0.06, -0.51, 0.22)], 0.022, INK, g)


def mustache(g, color):
    for s in (-1, 1):
        capsule([(s * 0.02, -0.49, 0.08), (s * 0.13, -0.47, 0.05), (s * 0.22, -0.43, 0.09)], 0.055, color, g, end=0.018)


def tie(g, color):
    shape([(-0.08, -0.34), (0.08, -0.34), (0.05, -0.46), (0.11, -0.82), (0, -0.95), (-0.11, -0.82), (-0.05, -0.46)], 0.07, color, 0.02, loc=(0, -0.53, 0), parent=g)


def lapels(g, color=WHITE):
    shape([(-0.24, -0.3), (0.24, -0.3), (0, -0.74)], 0.06, color, 0.015, loc=(0, -0.5, 0), parent=g)


def bib(g, color):
    shape(rrect(0.62, 0.5, 0.1, 0, -0.72), 0.08, color, 0.03, loc=(0, -0.52, 0), parent=g)
    for s in (-1, 1):
        capsule([(s * 0.24, -0.55, -0.5), (s * 0.34, -0.44, -0.34)], 0.055, color, g)
        ball(0.045, (s * 0.2, -0.57, -0.55), GOLD, parent=g)


# ---- the people ------------------------------------------------------------
def person():
    bust(PALE, TEAL)


def person_office():
    g = bust(WARM, NAVY, '#3c2c22')
    lapels(g)
    tie(g, RED)


def farmer(skin, hair, style):
    g = bust(skin, '#d97a3c', hair, style)
    bib(g, '#4d7c3f')
    straw_hat(g)
    return g


def person_farmer():
    farmer(TAN, '#3c2c22', 'short')


def woman_farmer():
    farmer(WARM, '#a4522a', 'braids')


def cook(skin, hair):
    g = bust(skin, '#6f93b8', hair)  # a blue jacket: white on white is lost at small sizes
    for x, z in ((-0.13, -0.5), (0.13, -0.5), (-0.13, -0.72), (0.13, -0.72)):
        ball(0.05, (x, -0.54, z), GREY, parent=g)
    shape([(-0.34, -0.28), (0.34, -0.28), (0, -0.62)], 0.08, RED, 0.02, loc=(0, -0.49, 0), parent=g)
    chef_hat(g)
    flat_ring(0.44, 0.045, RED, (0, 0, 0.56), g)  # a band round the hat
    return g


def person_cook():
    cook(DEEP, '#2c211b')


def man_cook():
    mustache(cook(WARM, '#4a3222'), '#4a3222')


def person_builder():
    g = bust(TAN, ORANGE, '#3c2c22')
    for s in (-1, 1):
        box((0.15, 0.07, 0.58), (s * 0.3, -0.5, -0.66), '#f4ee7a', bevel=0.02, rot=(0, s * -0.18, 0), parent=g)
    hardhat(g)


def artist(skin, hair, style, shirt):
    g = bust(skin, shirt, hair, style)
    beret(g, RED)
    p = turned((0.56, -0.62, -0.62), ry=math.radians(-18), parent=g)
    shape(smooth([(-0.36, 0.06), (-0.16, 0.3), (0.22, 0.26), (0.38, 0.0), (0.2, -0.24), (-0.14, -0.2), (-0.1, -0.04)]), 0.1, '#d9a066', 0.03, parent=p)
    for x, z, c in ((-0.14, 0.14, RED), (0.06, 0.16, YELLOW), (0.22, 0.04, BLUE), (0.06, -0.1, LEAF)):
        ball(0.066, (x, -0.07, z), shiny(c), (1, 0.6, 1), parent=p)
    return g


def person_artist():
    artist(PALE, '#c9762f', 'curly', TEAL)


def woman_artist():
    artist(TAN, '#2c211b', 'long', '#b05a86')


def person_hand():
    g = bust(DEEP, '#e0a32e', '#2c211b', 'curly', loc=(-0.2, 0, 0))
    capsule([(0.5, -0.1, -0.6), (0.9, -0.2, -0.25), (0.92, -0.2, 0.25)], 0.17, '#e0a32e', g)
    open_hand(DEEP, g, (0.92, -0.2, 0.62), scale=0.55)


def person_mechanic():
    g = bust(WARM, '#4a6fa5', '#3c2c22')
    bib(g, '#365a8c')
    cap(g, '#c8553a')
    w = turned((0.66, -0.55, -0.45), ry=math.radians(28), parent=g)
    capsule([(0, 0, -0.45), (0, 0, 0.2)], 0.085, metal(SILVER), w)
    ring(0.19, 0.085, metal(SILVER), (0, 0, 0.4), parent=w, arc=math.radians(285), start=math.radians(128))


def teacher(skin, hair, style, shirt):
    g = bust(skin, shirt, hair, style)
    glasses(g)
    lapels(g, CREAM)
    b = turned((0.5, -0.62, -0.72), ry=math.radians(-14), parent=g)
    box((0.48, 0.16, 0.56), (0, 0, 0), RED, bevel=0.05, parent=b)
    box((0.4, 0.17, 0.48), (0.05, 0, 0), WHITE, bevel=0.02, parent=b)
    box((0.48, 0.05, 0.56), (0, -0.1, 0), RED, bevel=0.02, parent=b)
    return g


def person_teacher():
    teacher(TAN, '#3c2c22', 'short', TEAL)


def woman_teacher():
    teacher(DEEP, '#2c211b', 'bun', PURPLE)


def person_detective():
    g = bust(PALE, '#c9a16b', '#5a3a26')
    lapels(g, '#a98052')
    tie(g, INK)
    fedora = '#8a6a48'
    lathe([(0.8, 0.49), (0.81, 0.54), (0.5, 0.58), (0.46, 0.86), (0.34, 0.94), (0.14, 0.89), (0.001, 0.88)], fedora, parent=g)
    lathe([(0.51, 0.58), (0.5, 0.68), (0.47, 0.69)], '#3a3029', parent=g)
    ring(0.24, 0.05, metal(GOLD), (0.56, -0.66, -0.4), parent=g)
    disc(0.22, 0.05, shiny('#bfe3f5', 0.12), (0.56, -0.64, -0.4), 0.01, g)
    capsule([(0.72, -0.66, -0.58), (0.92, -0.66, -0.84)], 0.065, WOOD_DEEP, g)


def person_pilot():
    g = bust(WARM, '#2f4766', '#2c211b')
    lapels(g)
    tie(g, INK)
    officer_cap(g, '#2f4766')
    shape([(-0.2, 0.02), (0, -0.06), (0.2, 0.02), (0.0, 0.04)], 0.06, metal(GOLD), 0.01, loc=(0.36, -0.52, -0.6), parent=g)


def person_police():
    g = bust(DEEP, '#34558b', '#2c211b')
    lapels(g, '#c8d8f0')
    tie(g, NAVY)
    officer_cap(g, '#34558b')
    shape(star_points(0.14, 0.07), 0.07, metal(GOLD), 0.015, loc=(0.34, -0.52, -0.6), parent=g)


def person_tux():
    g = bust(PALE, '#2e3236', '#2c211b')
    lapels(g)
    for s in (-1, 1):
        shape([(0, -0.38), (s * 0.24, -0.27), (s * 0.24, -0.49)], 0.1, INK, 0.03, loc=(0, -0.56, 0), parent=g)
    ball(0.065, (0, -0.57, -0.38), INK, parent=g)
    ball(0.1, (0.34, -0.5, -0.6), RED, parent=g)


def person_welder():
    g = bust(TAN, '#7c848f', '#3c2c22')
    lathe([(0.56, 0.4), (0.55, 0.62), (0.42, 0.78), (0.001, 0.84)], '#596270', parent=g)
    tilt = (math.radians(-30), 0, 0)
    box((0.72, 0.14, 0.46), (0, -0.46, 0.76), '#7a8390', bevel=0.09, rot=tilt, parent=g)
    box((0.46, 0.07, 0.16), (0, -0.55, 0.78), shiny('#1f3642', 0.15), bevel=0.02, rot=tilt, parent=g)


def person_doctor():
    g = bust(DEEP, WHITE, '#2c211b', 'bun')
    shape([(-0.2, -0.3), (0.2, -0.3), (0, -0.62)], 0.06, '#7fc0c9', 0.015, loc=(0, -0.5, 0), parent=g)
    tube([(-0.26, -0.42, -0.3), (-0.36, -0.6, -0.62), (-0.1, -0.64, -0.82), (0.16, -0.62, -0.7), (0.22, -0.58, -0.54)], 0.035, INK, parent=g)
    disc(0.13, 0.09, metal(SILVER), (0.24, -0.62, -0.46), 0.03, g)
    box((0.24, 0.05, 0.07), (0.45, -0.46, -0.64), RED, bevel=0.015, parent=g)
    box((0.07, 0.05, 0.24), (0.45, -0.46, -0.64), RED, bevel=0.015, parent=g)


def astronaut():
    g = group((0, 0, 0), -0.22)
    shoulders('#e9e6de', g)
    ball(0.66, (0, 0, 0.22), '#f4f1ea', parent=g)
    ball(0.5, (0, -0.3, 0.21), shiny('#2c4a6e', 0.14), (1.0, 0.82, 0.86), parent=g)
    ball(0.1, (-0.22, -0.7, 0.4), '#cfe9fb', (1, 0.5, 0.8), parent=g)
    ball(0.045, (-0.04, -0.72, 0.5), '#cfe9fb', parent=g)
    flat_ring(0.48, 0.08, '#cfc8ba', (0, 0, -0.36), g)
    for s in (-1, 1):
        disc(0.17, 0.2, ORANGE, (s * 0.66, 0.02, 0.22), 0.06, g, rot=SIDE)
    box((0.34, 0.1, 0.22), (0, -0.55, -0.66), ORANGE, bevel=0.04, parent=g)


def surfer():
    sea = turned((0, 0, -0.75))
    shape(smooth([(-1.1, 0.08), (-0.6, 0.3), (-0.1, 0.08), (0.5, 0.32), (1.1, 0.12), (1.0, -0.22), (-1.0, -0.22)]), 0.6, shiny(BLUE), 0.12, parent=sea)
    b = turned((0, -0.3, -0.34), ry=math.radians(78))
    shape(leaf_points(0.5, 2.1), 0.14, shiny(YELLOW), 0.05, parent=b)
    capsule([(0, -0.09, -0.8), (0, -0.09, 0.8)], 0.035, RED, b)
    bust(TAN, CORAL, '#c9762f', 'curly', loc=(0.06, -0.32, 0.4), scale=0.66)


def fishing():
    capsule([(-0.9, 0, -0.9), (-0.1, 0, 0.3), (0.55, 0, 0.95)], 0.07, WOOD, end=0.028)
    capsule([(-0.82, -0.02, -0.78), (-0.6, -0.02, -0.45)], 0.11, INK)
    disc(0.17, 0.16, metal(SILVER), (-0.38, -0.12, -0.42), 0.05)
    tube([(0.55, 0, 0.95), (0.7, 0, 0.4), (0.7, 0, -0.1)], 0.016, GREY)
    f = turned((0.66, 0, -0.44), ry=math.radians(-70))
    ball(0.36, (0, 0, 0), shiny(ORANGE), (1.25, 0.55, 0.75), parent=f)
    shape([(-0.36, 0), (-0.7, 0.28), (-0.62, 0), (-0.7, -0.28)], 0.12, shiny(CORAL), 0.03, parent=f)
    ball(0.07, (0.2, -0.22, 0.08), INK, parent=f)


def open_hand(skin, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    g = turned(loc, rot[2], rot[1], rot[0], scale, parent)
    box((0.58, 0.3, 0.56), (0, 0, -0.1), skin, bevel=0.13, parent=g)
    for x, h in ((-0.21, 0.44), (-0.07, 0.56), (0.075, 0.54), (0.22, 0.4)):
        capsule([(x, 0, 0.08), (x * 1.14, 0, 0.1 + h)], 0.07, skin, g)
    capsule([(-0.22, -0.02, -0.22), (-0.46, -0.04, -0.02), (-0.55, -0.04, 0.22)], 0.09, skin, g)
    return g


def hand():
    g = open_hand(WARM, rot=(0, 0, -0.25))
    cyl(0.24, 0.34, (0, 0, -0.52), TEAL, bevel=0.06, parent=g)


def wave_hand():
    g = open_hand(WARM, loc=(0, 0, -0.05), rot=(0, math.radians(22), -0.2))
    cyl(0.24, 0.34, (0, 0, -0.52), CORAL, bevel=0.06, parent=g)
    for r in (0.82, 1.04):
        ring(r, 0.045, SKY, parent=None, arc=math.radians(38), start=math.radians(28))
        ring(r, 0.045, SKY, parent=None, arc=math.radians(38), start=math.radians(182))


def footprints():
    for x, z, lean in ((-0.4, -0.35, 14), (0.4, 0.3, -12)):
        g = turned((x, 0, z), ry=math.radians(lean))
        shape(smooth([(0, 0.26), (0.24, 0.1), (0.14, -0.2), (0.2, -0.46), (0, -0.62), (-0.2, -0.46), (-0.16, -0.18), (-0.24, 0.1)]), 0.24, BROWN, 0.08, parent=g)
        for i, (tx, tz, r) in enumerate(((-0.2, 0.42, 0.1), (-0.02, 0.5, 0.085), (0.14, 0.45, 0.075), (0.26, 0.34, 0.065))):
            ball(r, (tx if x < 0 else -tx, 0, tz), BROWN, (1, 0.7, 1), parent=g)


def paw():
    shape(smooth([(0, 0.08), (0.42, -0.14), (0.6, -0.56), (0.32, -0.82), (0, -0.7), (-0.32, -0.82), (-0.6, -0.56), (-0.42, -0.14)]), 0.34, BROWN, 0.12)
    for x, z, lean in ((-0.72, 0.1, -22), (-0.28, 0.52, -8), (0.28, 0.52, 8), (0.72, 0.1, 22)):
        ball(0.24, (x, 0, z), BROWN, (0.9, 0.75, 1.15), rot=(0, math.radians(lean), 0))


def smile():
    ball(0.95, (0, 0, 0), shiny('#fbd04a', 0.45))
    for s in (-1, 1):
        ball(0.12, (s * 0.32, -0.88, 0.22), BROWN, (1, 0.5, 1.35))
        ball(0.17, (s * 0.58, -0.72, -0.1), '#f59a6c', (1, 0.3, 0.7))
    tube([(-0.44, -0.84, -0.2), (-0.22, -0.9, -0.42), (0, -0.92, -0.48), (0.22, -0.9, -0.42), (0.44, -0.84, -0.2)], 0.065, BROWN)


def skier():
    snow = turned((0, 0, -0.92))
    shape(smooth([(-1.1, 0.1), (0, -0.05), (1.1, -0.4), (0.4, -0.5), (-1.0, -0.2)]), 0.7, WHITE, 0.1, parent=snow)
    for y in (-0.2, 0.2):
        capsule([(-0.95, y, -0.62), (0.5, y, -0.92), (0.9, y, -0.78)], 0.055, RED)
    capsule([(-0.15, 0, -0.72), (0.12, 0, -0.34), (-0.18, 0, -0.06)], 0.15, NAVY)
    capsule([(-0.18, 0, -0.06), (0.1, -0.05, 0.38)], 0.24, CORAL)
    ball(0.28, (0.22, -0.05, 0.72), WARM)
    ball(0.3, (0.2, 0.01, 0.82), TEAL, (1, 1, 0.75))
    ball(0.1, (0.18, 0, 1.08), WHITE)
    box((0.42, 0.14, 0.13), (0.29, -0.28, 0.73), INK, bevel=0.05)
    capsule([(0.12, -0.25, 0.3), (0.52, -0.3, 0.18)], 0.09, CORAL)
    capsule([(0.52, -0.32, 0.2), (0.16, -0.32, -0.75)], 0.028, SILVER)


ICONS = {
    'person': person, 'person-office': person_office, 'person-farmer': person_farmer, 'woman-farmer': woman_farmer,
    'person-cook': person_cook, 'man-cook': man_cook, 'person-builder': person_builder, 'person-artist': person_artist,
    'woman-artist': woman_artist, 'person-hand': person_hand, 'person-mechanic': person_mechanic, 'person-teacher': person_teacher,
    'woman-teacher': woman_teacher, 'person-detective': person_detective, 'person-pilot': person_pilot, 'person-police': person_police,
    'person-tux': person_tux, 'person-welder': person_welder, 'person-doctor': person_doctor, 'astronaut': astronaut, 'surfer': surfer,
    'fishing': fishing, 'hand': hand, 'wave-hand': wave_hand, 'footprints': footprints, 'paw': paw, 'smile': smile, 'skier': skier,
}
