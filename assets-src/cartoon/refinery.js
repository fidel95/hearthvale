// The offshore Oil Refinery and its moving parts, in the round glossy toy
// style. The spots and sizes match what the game moves around it
// (quarryModels.ts, buildOilRefinery) and the army's helicopter (ArmyView).
// Same coordinates as the game: y up, a part's y is where its bottom sits.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Model, shade } from './kit.js'

export const refinery = {}
const YELLOW = '#f1bf3c', RED = '#cd584d', WHITE = '#faf7ed', STEEL = '#d4d1cd', DARK = '#4a515b'
const DECK = '#9098a3', ORANGE = '#df915d', BLUE = '#618fbe', GREEN = '#7aba5a', PANE = '#496f92', LAMP = '#99d48b'
// The helicopter's two colors (the army repaints them olive).
export const HELI_BODY = YELLOW, HELI_TRIM = RED

const Y = new THREE.Vector3(0, 1, 0)
const box = (m, w, h, d, color, x, y, z, r = 0.3) => m.add(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * r), color, x, y + h / 2, z)
// A fat round-ended rod from a to b.
function rod(m, a, b, r, color, seg = 8) {
  const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va)
  const g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1, false)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize()))
  const c = va.addScaledVector(d, 0.5)
  m.add(g, color, c.x, c.y, c.z)
  for (const p of [a, b]) m.ball(r, color, ...p)
}
const ring = (m, R, r, color, x, y, z) => m.add(new THREE.TorusGeometry(R, r, 8, 24).rotateX(Math.PI / 2), color, x, y, z)
const tube = (m, rBottom, h, color, x, y, z, rTop = rBottom) => m.cyl(rBottom, h, color, x, y, z, 24, rTop)

const DECK_Y = 0.62, TOP = DECK_Y + 0.07, PROC = TOP + 0.05, HW = 1.82, LEG = HW - 0.14
const QX = 1.05, QZ = -0.45, HX = 1.2, HZ = 1.1, HELI_Y = TOP + 0.74
const DX = 0.22, DZ = -1.05, DH = 1.55, PX = 0.22, PZ = -0.05, CRX = -0.18, CRZ = 1.38

function platform(m) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * LEG, z = sz * LEG
    tube(m, 0.2, DECK_Y + 0.25, DARK, x, -0.25, z, 0.17)
    ring(m, 0.2, 0.07, YELLOW, x, 0.06, z)
    ring(m, 0.18, 0.04, RED, x, 0.17, z)
  }
  for (const s of [-1, 1]) {
    rod(m, [-LEG, 0.14, s * LEG], [LEG, 0.14, s * LEG], 0.06, RED)
    rod(m, [s * LEG, 0.14, -LEG], [s * LEG, 0.14, LEG], 0.06, RED)
  }
  box(m, 3.72, 0.13, 3.72, YELLOW, 0, DECK_Y - 0.07, 0, 0.45)
  box(m, 3.5, 0.05, 3.5, DECK, 0, DECK_Y + 0.02, 0, 0.45)
  // A chunky white rail all round.
  const e = HW - 0.07
  for (const s of [-1, 1]) {
    rod(m, [-e, TOP + 0.11, s * e], [e, TOP + 0.11, s * e], 0.018, WHITE, 6)
    rod(m, [s * e, TOP + 0.11, -e], [s * e, TOP + 0.11, e], 0.018, WHITE, 6)
    for (let k = -4; k <= 4; k++) for (const [x, z] of [[k * e / 4, s * e], [s * e, k * e / 4]]) tube(m, 0.018, 0.11, WHITE, x, TOP, z)
  }
}

function tanks(m) {
  box(m, 1.76, 0.07, 3.1, shade(DECK, 0.82), -0.88, TOP, -0.16, 0.4)
  for (const [x, z, r, h, color] of [[-1.15, 0.85, 0.38, 0.5, WHITE], [-1.15, 0, 0.34, 0.44, WHITE], [-0.48, 0.78, 0.26, 0.4, YELLOW]]) {
    tube(m, r, h, color, x, PROC, z)
    m.dome(r, color, x, PROC + h, z, 0.45)
    ring(m, r, 0.035, RED, x, PROC + h, z)
    ring(m, r, 0.025, RED, x, PROC + h * 0.4, z)
    m.ball(0.06, RED, x, PROC + h + r * 0.45, z)
  }
  for (const z of [0.1, 0.58]) {
    for (const lx of [-0.11, 0.11]) for (const lz of [-0.11, 0.11]) tube(m, 0.028, 0.2, DARK, -0.48 + lx, PROC, z + lz)
    m.add(new THREE.SphereGeometry(0.22, 24, 16), WHITE, -0.48, PROC + 0.3, z)
    ring(m, 0.22, 0.028, BLUE, -0.48, PROC + 0.3, z)
  }
  for (const [x, z, r, h, color] of [[-1.12, -0.82, 0.21, 1.42, STEEL], [-0.55, -0.82, 0.17, 1.18, WHITE]]) {
    tube(m, r, h, color, x, PROC, z)
    m.dome(r, color, x, PROC + h, z, 0.8)
    for (let y = 0.34; y < h; y += 0.42) ring(m, r + 0.02, 0.05, RED, x, PROC + y, z)
  }
  // Two fat pipes from the columns round to the tanks.
  for (const [y, color] of [[PROC + 0.34, YELLOW], [PROC + 0.47, BLUE]]) {
    rod(m, [-0.8, y, -0.82], [-0.8, y, 0.7], 0.045, color, 10)
    rod(m, [-0.8, y, -0.82], [0.4, y, -0.82], 0.045, color, 10)
    for (const z of [-0.45, 0.35]) tube(m, 0.025, y - PROC, DARK, -0.8, PROC, z)
  }
}

function derrick(m) {
  box(m, 0.8, 0.1, 0.8, DARK, DX, TOP, DZ, 0.4)
  const at = (sx, sz, y) => { const half = 0.3 - 0.2 * (y / DH); return [DX + sx * half, TOP + 0.08 + y, DZ + sz * half] }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(m, at(sx, sz, 0), at(sx, sz, DH), 0.042, RED)
  const sides = [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]
  const levels = [0.34, 0.72, 1.1, DH - 0.04]
  for (const y of levels) for (const [a, b] of sides) rod(m, at(...a, y), at(...b, y), 0.022, WHITE, 6)
  levels.slice(0, -1).forEach((y, i) => { for (const [a, b] of sides) rod(m, at(...a, y), at(...b, levels[i + 1]), 0.018, WHITE, 6) })
  box(m, 0.32, 0.13, 0.32, YELLOW, DX, TOP + 0.08 + DH, DZ, 0.45)
  m.ball(0.065, RED, DX, TOP + 0.27 + DH, DZ)
  // The driller's cabin, and drill pipes stacked beside it.
  box(m, 0.3, 0.24, 0.26, ORANGE, DX + 0.56, TOP, DZ + 0.06)
  box(m, 0.34, 0.06, 0.3, WHITE, DX + 0.56, TOP + 0.23, DZ + 0.06, 0.45)
  box(m, 0.2, 0.08, 0.03, PANE, DX + 0.56, TOP + 0.11, DZ + 0.185)
  for (const [k, y] of [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1]]) rod(m, [DX + 0.52, TOP + 0.05 + y * 0.07, DZ - 0.38 + k * 0.085], [DX + 1.1, TOP + 0.05 + y * 0.07, DZ - 0.38 + k * 0.085], 0.038, STEEL, 10)
}

function flare(m) {
  // A fat striped boom out over the sea, with the stack the flame burns on.
  const from = [-1.55, PROC, -1.55], tip = [-2.05, PROC + 1.12, -2.05]
  const at = (t) => from.map((v, i) => v + (tip[i] - v) * t)
  for (let i = 0; i < 6; i++) rod(m, at(i / 6), at((i + 1) / 6), 0.06, i % 2 ? WHITE : RED, 10)
  tube(m, 0.075, 0.22, DARK, -2.05, PROC + 1.12, -2.05)
  ring(m, 0.075, 0.028, YELLOW, -2.05, PROC + 1.34, -2.05)
}

function buildings(m) {
  // Control room with a band of windows, and the radar's mast.
  box(m, 0.9, 0.34, 0.74, WHITE, QX, TOP, QZ)
  box(m, 0.95, 0.07, 0.79, ORANGE, QX, TOP + 0.32, QZ, 0.45)
  box(m, 0.72, 0.24, 0.56, WHITE, QX, TOP + 0.37, QZ)
  box(m, 0.8, 0.08, 0.64, BLUE, QX, TOP + 0.59, QZ, 0.45)
  box(m, 0.62, 0.11, 0.04, PANE, QX, TOP + 0.43, QZ + 0.27)
  box(m, 0.04, 0.11, 0.44, PANE, QX + 0.35, TOP + 0.43, QZ)
  for (let i = 0; i < 3; i++) box(m, 0.14, 0.13, 0.04, PANE, QX - 0.28 + i * 0.21, TOP + 0.1, QZ + 0.36)
  box(m, 0.14, 0.23, 0.04, BLUE, QX + 0.33, TOP, QZ + 0.36)
  tube(m, 0.035, 0.26, STEEL, QX, TOP + 0.66, QZ)
  // Crew quarters, three round-cornered floors.
  const ax = 1.12, az = 1.02, f = 0.233
  for (let k = 0; k < 3; k++) {
    const y = TOP + k * f
    box(m, 0.86, f, 0.9, WHITE, ax, y, az)
    box(m, 0.9, 0.035, 0.94, ORANGE, ax, y + f - 0.03, az, 0.45)
    for (let i = 0; i < 4; i++) {
      box(m, 0.11, 0.11, 0.035, PANE, ax - 0.3 + i * 0.2, y + 0.06, az + 0.445)
      box(m, 0.035, 0.11, 0.11, PANE, ax + 0.425, y + 0.06, az - 0.3 + i * 0.2)
    }
  }
  // The helideck on the roof.
  tube(m, 0.55, 0.06, DARK, HX, HELI_Y - 0.04, HZ)
  tube(m, 0.53, 0.025, shade(DECK, 0.9), HX, HELI_Y + 0.015, HZ)
  ring(m, 0.55, 0.035, WHITE, HX, HELI_Y + 0.02, HZ)
  ring(m, 0.37, 0.022, YELLOW, HX, HELI_Y + 0.04, HZ)
  for (const dx of [-0.12, 0.12]) box(m, 0.065, 0.015, 0.3, WHITE, HX + dx, HELI_Y + 0.035, HZ)
  box(m, 0.22, 0.015, 0.065, WHITE, HX, HELI_Y + 0.036, HZ)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; m.ball(0.032, LAMP, HX + Math.cos(a) * 0.49, HELI_Y + 0.055, HZ + Math.sin(a) * 0.49) }
}

function equipment(m) {
  // Pumpjack base and A-frame, and the wellhead (the beam moves).
  box(m, 0.34, 0.06, 0.74, DARK, PX, TOP, PZ, 0.4)
  for (const s of [-0.1, 0.1]) rod(m, [PX + s, TOP + 0.05, PZ], [PX, TOP + 0.43, PZ], 0.032, DARK)
  tube(m, 0.065, 0.13, RED, PX, TOP + 0.05, PZ + 0.27, 0.05)
  box(m, 0.18, 0.13, 0.16, BLUE, PX, TOP + 0.05, PZ - 0.27)
  tube(m, 0.17, 0.32, YELLOW, CRX, TOP, CRZ, 0.13)
  ring(m, 0.16, 0.035, DARK, CRX, TOP + 0.03, CRZ)
  // Containers, a generator and lifeboats.
  for (const [x, z, y, color] of [[-1.05, 1.34, 0, RED], [-1.05, 1.12, 0, BLUE], [-1.05, 1.23, 0.16, GREEN], [-0.62, 1.44, 0, ORANGE]]) {
    box(m, 0.36, 0.16, 0.2, color, x, TOP + y, z, 0.2)
    for (let k = 0; k < 4; k++) box(m, 0.025, 0.11, 0.215, shade(color, 0.8), x - 0.12 + k * 0.08, TOP + y + 0.025, z)
  }
  box(m, 0.52, 0.28, 0.38, ORANGE, 0.42, TOP, 0.82)
  for (let k = 0; k < 3; k++) box(m, 0.38, 0.03, 0.02, DARK, 0.42, TOP + 0.06 + k * 0.07, 1.012)
  tube(m, 0.055, 0.16, STEEL, 0.3, TOP + 0.26, 0.82)
  for (const z of [0.35, 1.0]) {
    m.add(new THREE.CapsuleGeometry(0.095, 0.25, 6, 16).rotateX(Math.PI / 2), ORANGE, -1.78, TOP + 0.13, z)
    box(m, 0.13, 0.08, 0.17, WHITE, -1.78, TOP + 0.19, z, 0.45)
    for (const dz of [-0.14, 0.14]) rod(m, [-1.64, TOP, z + dz], [-1.72, TOP + 0.3, z + dz], 0.022, DARK, 6)
  }
}

// A model made of these, named for the file it's saved as.
function make(name, ...draw) {
  refinery[`hearthvale/${name}`] = () => ({
    build() {
      const m = new Model()
      for (const d of draw) d(m)
      const group = m.build()
      for (const mesh of group.children) if (mesh.material) mesh.material.roughness = 0.24
      group.children[0].name = 'model'
      return group
    },
  })
}
make('oil-refinery', platform, tanks, derrick, flare, buildings, equipment)

// The crane's cab and boom; its hook hangs from the boom's tip.
make('oil-refinery.crane', (m) => {
  const tip = [0, 0.1 + Math.sin(0.65) * 1.05, 0.08 + Math.cos(0.65) * 1.05]
  tube(m, 0.15, 0.05, DARK, 0, 0, 0)
  box(m, 0.28, 0.2, 0.3, YELLOW, 0, 0.035, -0.02, 0.4)
  box(m, 0.03, 0.1, 0.16, PANE, -0.14, 0.095, 0.03)
  box(m, 0.13, 0.1, 0.03, PANE, -0.05, 0.095, 0.13)
  box(m, 0.26, 0.13, 0.13, RED, 0, 0.04, -0.21, 0.4)
  const heel = [0, 0.11, 0.1]
  const at = (t) => heel.map((v, i) => v + (tip[i] - v) * t)
  for (let i = 0; i < 6; i++) rod(m, at(i / 6), at((i + 1) / 6), 0.045 - i * 0.003, i % 2 ? WHITE : YELLOW, 10)
  rod(m, [0, 0.23, -0.1], [0, 0.45, -0.06], 0.025, DARK)
  rod(m, [0, 0.45, -0.06], tip, 0.009, DARK, 5)
  m.ball(0.05, DARK, ...tip)
})
// The walking beam about its pivot: horsehead at +z, weight at -z.
make('oil-refinery.pumpjack', (m) => {
  box(m, 0.09, 0.09, 0.56, YELLOW, 0, -0.045, 0, 0.45)
  rod(m, [-0.07, 0, 0], [0.07, 0, 0], 0.035, DARK)
  m.add(new THREE.CapsuleGeometry(0.062, 0.14, 6, 16), RED, 0, -0.07, 0.29, 0, 0, -0.18)
  box(m, 0.16, 0.15, 0.15, DARK, 0, -0.1, -0.27, 0.4)
})
make('oil-refinery.radar', (m) => {
  tube(m, 0.045, 0.05, STEEL, 0, -0.05, 0)
  m.add(new THREE.CapsuleGeometry(0.035, 0.26, 6, 12).rotateZ(Math.PI / 2), WHITE, 0, 0.015, 0)
  for (const x of [-0.165, 0.165]) m.ball(0.035, RED, x, 0.015, 0)
})
// Bow at +z, keel at y = 0.
make('oil-refinery.tanker', (m) => {
  const hull = (y, h, scale, color) => {
    const s = new THREE.Shape()
    s.moveTo(-0.2, -0.62)
    s.lineTo(0.2, -0.62)
    s.quadraticCurveTo(0.24, -0.62, 0.24, -0.5)
    s.lineTo(0.24, 0.5)
    s.quadraticCurveTo(0.22, 0.82, 0, 0.9)
    s.quadraticCurveTo(-0.22, 0.82, -0.24, 0.5)
    s.lineTo(-0.24, -0.5)
    s.quadraticCurveTo(-0.24, -0.62, -0.2, -0.62)
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelOffset: -0.02, bevelSegments: 3 })
    m.add(g.rotateX(Math.PI / 2).translate(0, h, 0).scale(scale, 1, scale), color, 0, y, 0)
  }
  hull(0.025, 0.05, 1, DARK)
  hull(0.07, 0.09, 1.03, RED)
  hull(0.16, 0.03, 0.93, DECK)
  for (const z of [-0.12, 0.2, 0.52]) { tube(m, 0.14, 0.05, YELLOW, 0, 0.19, z); m.dome(0.14, YELLOW, 0, 0.24, z, 0.6) }
  rod(m, [0, 0.33, -0.2], [0, 0.33, 0.62], 0.022, STEEL)
  box(m, 0.38, 0.2, 0.3, WHITE, 0, 0.18, -0.46)
  box(m, 0.32, 0.13, 0.24, WHITE, 0, 0.37, -0.48)
  box(m, 0.4, 0.06, 0.04, PANE, 0, 0.27, -0.31)
  box(m, 0.28, 0.06, 0.04, PANE, 0, 0.41, -0.36)
  tube(m, 0.06, 0.17, YELLOW, 0, 0.49, -0.54, 0.05)
  ring(m, 0.052, 0.018, DARK, 0, 0.66, -0.54)
})
// Nose at +z, skids at y = 0; the rotors are the game's.
make('oil-refinery.helicopter', (m) => {
  for (const s of [-1, 1]) {
    rod(m, [s * 0.1, 0.018, -0.14], [s * 0.1, 0.018, 0.17], 0.018, DARK)
    for (const z of [-0.07, 0.08]) rod(m, [s * 0.1, 0.02, z], [s * 0.05, 0.09, z], 0.012, DARK, 6)
  }
  m.add(new THREE.SphereGeometry(0.13, 28, 18).scale(0.95, 0.82, 1.2), HELI_BODY, 0, 0.145, 0.01)
  // A big bubble window on the nose.
  m.add(new THREE.SphereGeometry(0.096, 24, 16).scale(1, 0.85, 0.95), PANE, 0, 0.16, 0.09)
  m.ball(0.018, WHITE, -0.035, 0.2, 0.17)
  ring(m, 0.122, 0.016, HELI_TRIM, 0, 0.125, -0.005)
  rod(m, [0, 0.16, -0.1], [0, 0.17, -0.39], 0.032, HELI_BODY, 10)
  box(m, 0.028, 0.12, 0.075, HELI_TRIM, 0, 0.14, -0.39, 0.45)
  box(m, 0.15, 0.018, 0.05, HELI_TRIM, 0, 0.16, -0.31, 0.45)
  tube(m, 0.03, 0.035, DARK, 0, 0.235, 0.02)
})
