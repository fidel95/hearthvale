// Civic buildings, farm, parks, landmarks and decorations.
import * as THREE from 'three'
import { Model, shade, WHITE, DARK, GOLD, STONE, WOOD, GREENS, GLASS } from './kit.js'

export const catalog2 = {}
const add = (id, fn) => (catalog2[id] = () => { const m = new Model(); fn(m); return m })

const TURF = '#93c96a', PATH = '#e2d9c2', WATER = '#4fb6e6', RED = '#c2453a', BLUE = '#3f6fb0'
const ground = (m, w, d, color = TURF) => m.box(w - 0.04, 0.025, d - 0.04, color)
const tree = (m, x, z, s = 1, color = GREENS[0]) => m.cyl(0.035 * s, 0.22 * s, WOOD, x, 0, z, 8).foliage(0.19 * s, color, x, 0.34 * s, z).foliage(0.13 * s, GREENS[1], x + 0.09 * s, 0.3 * s, z + 0.07 * s).foliage(0.11 * s, color, x - 0.09 * s, 0.4 * s, z - 0.03 * s)
const lamp = (m, x, z, h = 0.55) => m.cyl(0.035, 0.04, DARK, x, 0, z, 8).cyl(0.016, h, DARK, x, 0, z, 8).box(0.09, 0.1, 0.09, GLASS, x, h, z).cone(0.08, 0.07, DARK, x, h + 0.1, z, 4, Math.PI / 4)
const bench = (m, x, z, ry = 0) => {
  const c = Math.cos(ry), s = Math.sin(ry), at = (u, v) => [x + u * c + v * s, z - u * s + v * c]
  let [px, pz] = at(0, 0); m.box(0.44, 0.035, 0.15, '#c98a4a', px, 0.11, pz, ry)
  ;[px, pz] = at(0, -0.08); m.box(0.44, 0.13, 0.025, '#c98a4a', px, 0.17, pz, ry)
  for (const u of [-0.18, 0.18]) { ;[px, pz] = at(u, 0); m.box(0.03, 0.11, 0.14, DARK, px, 0, pz, ry) }
}
const rail = (m, x0, z0, x1, z1, color = WHITE, h = 0.16) => {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 0.26)), ry = Math.atan2(-(z1 - z0), x1 - x0)
  for (let i = 0; i <= n; i++) m.box(0.035, h, 0.035, color, x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n)
  for (const y of [h * 0.5, h * 0.82]) m.box(len, 0.02, 0.016, color, (x0 + x1) / 2, y, (z0 + z1) / 2, ry)
}
const flag = (m, x, z, h, color = RED) => m.cyl(0.012, h, '#cfd4d8', x, 0, z, 8).box(0.22, 0.13, 0.012, color, x + 0.12, h - 0.14, z).ball(0.022, GOLD, x, h, z)
const barrel = (m, x, z, y = 0) => m.cyl(0.075, 0.17, '#9a6436', x, y, z, 12).cyl(0.079, 0.018, DARK, x, y + 0.03, z, 12).cyl(0.079, 0.018, DARK, x, y + 0.12, z, 12)

// A walled block with rows of windows on every side.
function block(m, { w, d, h, x = 0, z = 0, y = 0.025, wall, floors = 1, arch = false, door, doorW = 0.2, skipFront = false, win = 0.17 }) {
  m.box(w + 0.07, 0.07, d + 0.07, STONE, x, y, z).box(w, h, d, wall, x, y + 0.07, z)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.06, h, 0.06, WHITE, x + (sx * w) / 2, y + 0.07, z + (sz * d) / 2)
  const F = h / floors
  for (let f = 1; f <= floors; f++) m.box(w + 0.04, 0.035, d + 0.04, WHITE, x, y + 0.04 + f * F, z)
  for (const side of ['front', 'right', 'left', 'back']) m.wall(side, w, d, x, z, (f) => {
    if (side === 'front' && skipFront) return
    const n = Math.max(1, Math.floor(f.length / 0.33))
    for (let fl = 0; fl < floors; fl++) for (let i = 0; i < n; i++) {
      const u = -f.length / 2 + (f.length * (i + 0.5)) / n
      if (side === 'front' && fl === 0 && door && i === Math.floor(n / 2)) m.door(f, u, y + 0.07, doorW, 0.32, door)
      else m.window(f, u, y + 0.07 + fl * F + F * 0.22, win, F * 0.55, { arch })
    }
  })
}
// Steps, columns and a gable over a front door.
function portico(m, x, z, w, h, roof = WHITE) {
  for (let i = 0; i < 3; i++) m.box(w + 0.16 - i * 0.05, 0.035, 0.3 - i * 0.07, STONE, x, 0.025 + i * 0.035, z + 0.13 - i * 0.035)
  for (let i = 0; i < 4; i++) m.cyl(0.033, h, WHITE, x - w / 2 + (w * i) / 3, 0.1, z + 0.18, 12)
  m.box(w + 0.12, 0.08, 0.28, WHITE, x, 0.1 + h, z + 0.11)
  m.prism([[-w / 2 - 0.06, 0], [w / 2 + 0.06, 0], [0, w * 0.24]], 0.26, roof, x, 0.18 + h, z + 0.11)
}

add('town-hall', (m) => {
  ground(m, 3, 3, PATH)
  block(m, { w: 2.2, d: 1.3, h: 1.0, z: -0.45, wall: '#efe4c8', floors: 2, arch: true, door: '#5a3a28' })
  m.hip(2.2, 1.3, 0.35, '#5b6b82', 0, 1.095, -0.45)
  portico(m, 0, 0.2, 0.95, 0.72)
  m.box(0.55, 0.7, 0.55, '#efe4c8', 0, 1.25, -0.45).box(0.66, 0.06, 0.66, WHITE, 0, 1.95, -0.45)
  for (const [x, z, ry] of [[0, -0.17, 0], [0.28, -0.45, Math.PI / 2]]) m.add(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 24).rotateX(Math.PI / 2), WHITE, x, 1.68, z, ry)
  m.box(0.014, 0.11, 0.01, DARK, 0, 1.68, -0.155).box(0.08, 0.014, 0.01, DARK, 0.035, 1.675, -0.155)
  m.cyl(0.24, 0.18, WHITE, 0, 2.01, -0.45, 8).dome(0.29, '#4f9c86', 0, 2.19, -0.45, 1.15).ball(0.05, GOLD, 0, 2.55, -0.45).cyl(0.01, 0.2, GOLD, 0, 2.55, -0.45, 6)
  flag(m, -1.15, 0.7, 0.95, BLUE); flag(m, 1.15, 0.7, 0.95)
  for (const x of [-0.75, 0.75]) { tree(m, x, 1.05, 0.95); m.flowers(x * 0.8, 0.55, 10, 0.55) }
  lamp(m, -0.4, 1.1); lamp(m, 0.4, 1.1)
})
add('library', (m) => {
  ground(m, 2, 2, PATH)
  block(m, { w: 1.45, d: 1.0, h: 0.75, z: -0.3, wall: '#d9a27a', arch: true, door: '#3f5f4a', win: 0.2 })
  m.gable(1.45, 1.0, 0.36, '#4f7d6a', 0, 0.845, -0.3, { wall: '#d9a27a' })
  portico(m, 0, 0.22, 0.6, 0.5)
  for (const [i, c] of [RED, BLUE, '#4f9c56', GOLD].entries()) m.box(0.3 - i * 0.02, 0.05, 0.2, c, -0.68, 0.025 + i * 0.05, 0.66, i * 0.2)
  bench(m, 0.65, 0.7); tree(m, -0.75, 0.3, 0.8); m.shrub(0.8, 0.35)
})
add('school', (m) => {
  ground(m, 3, 2, PATH)
  block(m, { w: 2.3, d: 0.9, h: 0.85, z: -0.4, wall: '#c96a52', floors: 2, door: '#2f5f8f' })
  m.hip(2.3, 0.9, 0.32, '#5a5f6e', 0, 0.945, -0.4)
  m.box(0.5, 1.15, 0.3, '#d8795f', 0, 0.025, 0.1).wall('front', 0.5, 0.3, 0, 0.1, (f) => { m.door(f, 0, 0.025, 0.28, 0.36, '#2f5f8f'); m.window(f, 0, 0.55, 0.26, 0.28, { arch: true }) })
  m.gable(0.5, 0.3, 0.2, '#5a5f6e', 0, 1.175, 0.1, { ridge: 'z', wall: WHITE, over: 0.04 }).cyl(0.07, 0.11, GOLD, 0, 1.42, 0.1, 12, 0.03)
  flag(m, -1.25, 0.6, 0.9)
  m.box(0.65, 0.008, 0.6, '#e8a35a', 0.95, 0.026, 0.5).cyl(0.014, 0.4, DARK, 1.2, 0, 0.4, 8).box(0.16, 0.11, 0.015, WHITE, 1.14, 0.38, 0.4).cyl(0.04, 0.012, RED, 1.1, 0.37, 0.43, 10)
  tree(m, -0.85, 0.55, 0.85); bench(m, -0.45, 0.65)
})
add('fire-station', (m) => {
  ground(m, 2, 2, '#b9b6ae')
  block(m, { w: 1.5, d: 1.1, h: 0.85, x: -0.12, z: -0.3, wall: RED, floors: 2, skipFront: true })
  m.parapet(1.5, 1.1, '#6b6f78', -0.12, 0.95, -0.3).roofKit(-0.4, 0.98, -0.45)
  m.wall('front', 1.5, 1.1, -0.12, -0.3, (f) => {
    for (const u of [-0.36, 0.3]) {
      f.box(0.56, 0.45, 0.03, WHITE, u, 0.025, 0.01); f.box(0.49, 0.41, 0.03, '#d8dde2', u, 0.025, 0.02)
      for (let k = 1; k < 5; k++) f.box(0.49, 0.012, 0.01, '#8a93a0', u, 0.025 + k * 0.08, 0.04)
      f.box(0.4, 0.07, 0.012, GLASS, u, 0.29, 0.04)
    }
    for (const u of [-0.45, -0.15, 0.15, 0.45]) m.window(f, u, 0.63, 0.18, 0.2)
    f.box(1.4, 0.05, 0.06, WHITE, 0, 0.5, 0.02)
  })
  m.box(0.34, 1.6, 0.34, '#a8382f', 0.72, 0.025, -0.65).box(0.42, 0.05, 0.42, WHITE, 0.72, 1.62, -0.65).cone(0.32, 0.3, '#5a5f6e', 0.72, 1.67, -0.65, 4, Math.PI / 4)
  for (const y of [0.75, 1.15]) m.box(0.14, 0.2, 0.01, GLASS, 0.72, y, -0.475)
  m.cyl(0.04, 0.13, RED, 0.75, 0.025, 0.6, 10).dome(0.045, GOLD, 0.75, 0.155, 0.6)
  flag(m, -0.82, 0.6, 0.7)
})
add('police-station', (m) => {
  ground(m, 2, 2, '#c4c1b8')
  block(m, { w: 1.5, d: 1.05, h: 0.9, z: -0.32, wall: '#7fa6cf', floors: 2, door: '#24344f', doorW: 0.3 })
  m.parapet(1.5, 1.05, '#59636f', 0, 0.995, -0.32).box(0.75, 0.2, 0.06, '#24344f', 0, 0.98, 0.21)
  m.prism([[-0.08, 0.02], [0.08, 0.02], [0.07, 0.15], [0, 0.11], [-0.07, 0.15]], 0.02, GOLD, 0, 1.0, 0.25)
  portico(m, 0, 0.21, 0.55, 0.42, '#24344f')
  for (const [x, c] of [[-0.3, '#2f7fe0'], [0.3, '#e0483a']]) m.box(0.12, 0.09, 0.12, c, x, 1.02, -0.32)
  lamp(m, -0.72, 0.62); lamp(m, 0.72, 0.62); m.shrub(-0.8, 0.3).shrub(0.8, 0.3)
  flag(m, 0.82, -0.75, 1.35, BLUE)
})
add('hospital', (m) => {
  ground(m, 3, 3, PATH)
  block(m, { w: 1.3, d: 1.2, h: 1.7, z: -0.55, wall: '#f4f1ea', floors: 4, door: '#4f8fb8', doorW: 0.34 })
  for (const x of [-1.0, 1.0]) { block(m, { w: 0.68, d: 1.5, h: 1.05, x, z: -0.3, wall: '#e4eef2', floors: 2 }); m.parapet(0.68, 1.5, '#aab6bd', x, 1.145, -0.3).roofKit(x - 0.1, 1.18, -0.6) }
  m.parapet(1.3, 1.2, '#aab6bd', 0, 1.795, -0.55)
  m.box(0.46, 0.46, 0.06, WHITE, 0, 1.78, 0.06).box(0.3, 0.1, 0.03, '#e03a36', 0, 1.96, 0.1).box(0.1, 0.3, 0.03, '#e03a36', 0, 1.86, 0.1)
  m.cyl(0.42, 0.03, '#6b7480', 0, 1.83, -0.75, 24).box(0.07, 0.01, 0.34, WHITE, -0.11, 1.862, -0.75).box(0.07, 0.01, 0.34, WHITE, 0.11, 1.862, -0.75).box(0.2, 0.01, 0.07, WHITE, 0, 1.862, -0.75)
  m.box(0.8, 0.05, 0.42, '#4f8fb8', 0, 0.55, 0.25); for (const x of [-0.36, 0.36]) m.cyl(0.025, 0.53, WHITE, x, 0.025, 0.43, 8)
  for (const x of [-1.15, -0.65, 0.65, 1.15]) tree(m, x, 0.95, 0.8)
  bench(m, -0.9, 1.3); bench(m, 0.9, 1.3); m.flowers(0, 1.2, 12, 0.8)
})
add('park', (m) => {
  ground(m, 2, 2)
  m.box(1.95, 0.008, 0.26, PATH, 0, 0.026, 0).box(0.26, 0.009, 1.95, PATH, 0, 0.026, 0).cyl(0.4, 0.012, PATH, 0, 0.026, 0, 28)
  m.cyl(0.24, 0.09, STONE, 0, 0.03, 0, 20).cyl(0.21, 0.03, '#6b4a30', 0, 0.1, 0, 20).foliage(0.08, GREENS[0], 0, 0.17, 0)
  for (let i = 0; i < 10; i++) m.ball(0.04, ['#ff5f8f', '#ffd23f', WHITE][i % 3], Math.cos(i * 0.628) * 0.14, 0.15, Math.sin(i * 0.628) * 0.14)
  tree(m, -0.6, -0.6, 1.3); tree(m, 0.62, -0.55, 1.1, '#e07b2f'); tree(m, -0.65, 0.6, 1.0); tree(m, 0.66, 0.66, 0.8)
  bench(m, -0.42, -0.22); bench(m, 0.42, 0.22, Math.PI); lamp(m, 0.22, -0.3); m.flowers(0.45, -0.3, 8, 0.3).flowers(-0.4, 0.3, 8, 0.3)
  m.box(0.34, 0.006, 0.28, RED, 0.45, 0.028, 0.45, 0.3).box(0.13, 0.008, 0.11, WHITE, 0.45, 0.029, 0.45, 0.3)
})
add('bus-stop', (m) => {
  m.box(0.9, 0.025, 0.7, PATH, 0, 0, 0)
  for (const x of [-0.36, 0.36]) m.cyl(0.018, 0.55, BLUE, x, 0, -0.2, 8).cyl(0.018, 0.55, BLUE, x, 0, 0.08, 8)
  m.box(0.72, 0.36, 0.015, GLASS, 0, 0.12, -0.2).box(0.86, 0.05, 0.44, BLUE, 0, 0.55, -0.06).box(0.9, 0.02, 0.48, WHITE, 0, 0.6, -0.06)
  bench(m, -0.06, -0.09)
  m.cyl(0.012, 0.6, DARK, 0.4, 0, 0.26, 8).add(new THREE.CylinderGeometry(0.09, 0.09, 0.025, 20).rotateX(Math.PI / 2), GOLD, 0.4, 0.66, 0.26)
})

// ---- Small decorations ----
add('flower-bed', (m) => {
  m.box(0.74, 0.09, 0.74, STONE).box(0.64, 0.03, 0.64, '#6b4a30', 0, 0.08)
  for (let i = 0; i < 25; i++) { const x = ((i % 5) - 2) * 0.12, z = (Math.floor(i / 5) - 2) * 0.12; m.ball(0.045, GREENS[1], x, 0.12, z).ball(0.038, ['#ff5f8f', '#ffd23f', WHITE, '#b06be0', '#ff8a3d'][(i + Math.floor(i / 5) * 2) % 5], x, 0.17, z) }
})
add('bench', (m) => { m.box(0.7, 0.012, 0.4, PATH); bench(m, 0, 0) })
add('lamp-post', (m) => { lamp(m, 0, 0, 0.75); m.box(0.2, 0.02, 0.02, DARK, 0, 0.6, 0).ball(0.04, '#ff5f8f', -0.11, 0.56, 0).ball(0.04, '#ff5f8f', 0.11, 0.56, 0) })
add('hedge', (m) => { m.box(0.92, 0.22, 0.26, '#4c9636'); for (let i = 0; i < 9; i++) m.foliage(0.11, GREENS[i % 3], -0.4 + i * 0.1, 0.22 + (i % 2) * 0.02, 0, 0.8) })
add('gazebo', (m) => {
  ground(m, 2, 2)
  m.cyl(0.72, 0.1, STONE, 0, 0, 0, 8).cyl(0.66, 0.03, '#d9b98a', 0, 0.1, 0, 8)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8, b = a + Math.PI / 4, x = Math.sin(a) * 0.6, z = Math.cos(a) * 0.6
    m.cyl(0.028, 0.68, WHITE, x, 0.12, z, 10)
    if (i !== 7) rail(m, x, z, Math.sin(b) * 0.6, Math.cos(b) * 0.6, WHITE, 0.26)
  }
  m.cyl(0.74, 0.07, WHITE, 0, 0.8, 0, 8).cone(0.82, 0.42, '#c2453a', 0, 0.87, 0, 8).cyl(0.14, 0.12, WHITE, 0, 1.23, 0, 8).cone(0.22, 0.2, '#c2453a', 0, 1.35, 0, 8).ball(0.045, GOLD, 0, 1.6, 0)
  bench(m, 0, -0.25); m.flowers(-0.7, 0.75, 8, 0.35).flowers(0.7, 0.75, 8, 0.35).shrub(0.8, -0.75).shrub(-0.8, -0.75)
})
const plinth = (m, w = 0.4, color = STONE) => m.box(w, 0.08, w, color).box(w * 0.72, 0.24, w * 0.72, WHITE, 0, 0.08).box(w * 0.85, 0.04, w * 0.85, color, 0, 0.32)
// A statue of a townsperson: round like them, one arm raised.
const figure = (m, color, y) => {
  for (const s of [-1, 1]) m.add(new THREE.CapsuleGeometry(0.035, 0.08, 4, 10), color, s * 0.045, y + 0.07, 0)
  m.add(new THREE.CapsuleGeometry(0.075, 0.07, 6, 14), color, 0, y + 0.22, 0).ball(0.11, color, 0, y + 0.45, 0).ball(0.1, color, 0, y + 0.49, -0.025)
  m.add(new THREE.CapsuleGeometry(0.028, 0.14, 4, 8), color, 0.125, y + 0.36, 0, 0, -0.55).ball(0.036, color, 0.175, y + 0.45, 0)
  m.add(new THREE.CapsuleGeometry(0.028, 0.11, 4, 8), color, -0.1, y + 0.21, 0, 0, -0.3)
}
add('statue', (m) => { plinth(m); figure(m, '#7fb0a0', 0.36); m.flowers(0, 0.27, 7, 0.4) })
add('founders-statue', (m) => { plinth(m, 0.5); figure(m, GOLD, 0.36); m.box(0.2, 0.07, 0.01, GOLD, 0, 0.16, 0.19).flowers(0, 0.33, 9, 0.55).flowers(0, -0.33, 9, 0.55) })
add('golden-obelisk', (m) => { plinth(m, 0.5); m.cyl(0.13, 1.25, GOLD, 0, 0.36, 0, 4, 0.075).cone(0.105, 0.2, '#ffe28a', 0, 1.61, 0, 4).flowers(0, 0.33, 9, 0.55) })
const arches = (m, color, deco) => {
  for (const x of [-0.75, 0.75]) m.box(0.16, 0.85, 0.16, color, x, 0, 0).box(0.22, 0.08, 0.22, STONE, x, 0, 0)
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI, x = -Math.cos(a) * 0.75, y = 0.83 + Math.sin(a) * 0.45; m.box(0.2, 0.16, 0.16, color, x, y - 0.08, 0); deco?.(x, y, i) }
}
add('blossom-arch', (m) => arches(m, WHITE, (x, y, i) => m.foliage(0.11, i % 2 ? '#ff9ec4' : '#ffc2da', x, y, 0.07).foliage(0.07, GREENS[1], x + 0.05, y + 0.05, -0.08)))
add('light-arch', (m) => arches(m, '#2f7040', (x, y, i) => m.foliage(0.09, '#397d47', x, y, 0).ball(0.035, [RED, GOLD, '#3f9fd0', '#ff5f8f'][i % 4], x, y - 0.02, 0.11)))
add('grand-arch', (m) => {
  for (const x of [-0.7, 0.7]) m.box(0.4, 1.0, 0.45, '#efe4c8', x).box(0.48, 0.09, 0.52, STONE, x).box(0.46, 0.05, 0.5, WHITE, x, 0.72)
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; m.box(0.2, 0.2, 0.4, WHITE, -Math.cos(a) * 0.45, 0.68 + Math.sin(a) * 0.32, 0) }
  m.box(1.9, 0.28, 0.46, '#efe4c8', 0, 1.1).box(2.0, 0.06, 0.54, WHITE, 0, 1.38).box(0.8, 0.14, 0.02, GOLD, 0, 1.17, 0.235)
  m.ball(0.11, GOLD, 0, 1.6, 0)
  flag(m, -0.8, 0, 1.75); flag(m, 0.8, 0, 1.75, BLUE)
})
add('anchor', (m) => {
  m.cyl(0.3, 0.07, STONE, 0, 0, 0, 20)
  m.box(0.07, 0.55, 0.06, '#4a5560', 0, 0.1).box(0.32, 0.06, 0.06, '#4a5560', 0, 0.5).add(new THREE.TorusGeometry(0.08, 0.025, 8, 18), '#4a5560', 0, 0.73, 0)
  m.add(new THREE.TorusGeometry(0.23, 0.035, 8, 20, Math.PI), '#4a5560', 0, 0.36, 0, 0, Math.PI)
  for (const x of [-0.23, 0.23]) m.cone(0.07, 0.12, '#4a5560', x, 0.33, 0, 4)
})
add('rowboat', (m) => {
  const hull = [[-0.75, 0.06], [-0.55, -0.24], [0.45, -0.26], [0.75, 0], [0.45, 0.26], [-0.55, 0.24]]
  const flat = (k, h, color, y) => m.add(new THREE.ExtrudeGeometry(new THREE.Shape(hull.map(([a, b]) => new THREE.Vector2(a * k, b * k))), { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2), color, 0, y + h, 0, Math.PI / 2)
  flat(0.92, 0.15, '#3f7d9c', 0.02); flat(1, 0.04, WHITE, 0.17); flat(0.78, 0.012, '#8a5a34', 0.21)
  for (const z of [-0.28, 0.15]) m.box(0.38, 0.025, 0.09, '#d9b98a', 0, 0.215, z)
  m.box(0.03, 0.02, 0.9, WOOD, 0.1, 0.235, 0, 0.25)
})
add('lobster-pots', (m) => {
  for (const [x, y, z] of [[-0.17, 0, 0], [0.17, 0, 0.05], [0, 0.22, 0.02]]) {
    for (const h of [0, 0.19]) m.box(0.3, 0.025, 0.24, WOOD, x, y + h, z)
    for (let i = 0; i < 4; i++) for (const s of [-0.11, 0.11]) m.box(0.022, 0.18, 0.022, '#c7904e', x - 0.13 + i * 0.087, y + 0.02, z + s)
    m.ball(0.06, RED, x, y + 0.08, z)
  }
  m.ball(0.06, GOLD, 0.3, 0.06, 0.25).ball(0.06, RED, -0.32, 0.06, 0.2)
})
add('net-rack', (m) => {
  for (const z of [-0.75, 0, 0.75]) m.box(0.05, 0.6, 0.05, WOOD, 0, 0, z)
  m.box(0.04, 0.04, 1.6, WOOD, 0, 0.58)
  for (let i = 0; i <= 15; i++) m.box(0.008, 0.45, 0.008, '#4f7a86', 0.02, 0.13, -0.75 + i * 0.1)
  for (let k = 0; k < 5; k++) m.box(0.008, 0.008, 1.5, '#4f7a86', 0.02, 0.15 + k * 0.1, 0)
  for (let i = 0; i < 6; i++) m.ball(0.045, i % 2 ? RED : GOLD, 0.04, 0.14, -0.6 + i * 0.24)
})
add('ice-cream-cart', (m) => {
  m.box(0.5, 0.25, 0.3, '#ffd9e6', 0, 0.12).box(0.54, 0.04, 0.34, WHITE, 0, 0.37)
  for (const x of [-0.17, 0.17]) m.add(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 18).rotateX(Math.PI / 2), DARK, x, 0.11, 0.18)
  m.cyl(0.014, 0.45, '#cfd4d8', 0, 0.4, 0, 8)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; m.add(new THREE.ConeGeometry(0.42, 0.18, 3, 1, false, a - 0.39, 0.79), i % 2 ? WHITE : '#ff6f91', 0, 0.9, 0) }
  for (const [x, c] of [[-0.12, '#ff9ec4'], [0.1, '#f6d79a']]) m.cone(0.045, 0.1, '#d99545', x, 0.41, 0.08, 10).ball(0.055, c, x, 0.53, 0.08)
})
add('pumpkin-patch', (m) => {
  m.box(1.85, 0.03, 0.85, '#8a5a34')
  for (let i = 0; i < 11; i++) {
    const x = -0.78 + i * 0.157, z = ((i * 0.618) % 1 - 0.5) * 0.55, r = 0.08 + (i % 3) * 0.03
    m.ball(r, i % 4 === 0 ? '#f7a93b' : '#ee7d1f', x, 0.03 + r * 0.72, z, 1, 0.75, 1).cyl(0.014, 0.05, '#4c7a2f', x, 0.03 + r * 1.4, z, 6).ball(0.05, GREENS[0], x + 0.08, 0.05, z + 0.1, 1.3, 0.3, 1)
  }
  m.box(0.04, 0.5, 0.04, WOOD, -0.05, 0, -0.3).box(0.36, 0.035, 0.035, WOOD, -0.05, 0.34, -0.3).ball(0.08, '#f6d79a', -0.05, 0.56, -0.3).cone(0.11, 0.1, WOOD, -0.05, 0.6, -0.3).box(0.16, 0.18, 0.08, BLUE, -0.05, 0.24, -0.3)
})
add('festive-fir', (m) => {
  m.cyl(0.11, 0.1, RED, 0, 0, 0, 12, 0.14)
  for (let i = 0; i < 4; i++) m.cone(0.4 - i * 0.07, 0.4, i % 2 ? '#397d47' : '#2f7040', 0, 0.18 + i * 0.25, 0, 14)
  for (let i = 0; i < 22; i++) { const t = i / 22, a = i * 2.4, r = 0.33 * (1 - t) + 0.05; m.ball(0.035, [RED, GOLD, '#3f9fd0', '#ff5f8f', WHITE][i % 5], Math.cos(a) * r, 0.27 + t * 1.0, Math.sin(a) * r) }
  m.prism(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.045 : 0.11; return [Math.cos(a) * r, Math.sin(a) * r] }), 0.04, GOLD, 0, 1.4, 0)
})
add('snowman', (m) => {
  m.ball(0.23, '#ffffff', 0, 0.19, 0).ball(0.17, '#ffffff', 0, 0.49, 0).ball(0.12, '#ffffff', 0, 0.72, 0)
  for (const x of [-0.045, 0.045]) m.ball(0.017, DARK, x, 0.75, 0.105)
  m.add(new THREE.ConeGeometry(0.028, 0.14, 8).rotateX(Math.PI / 2), '#ee7d1f', 0, 0.715, 0.17)
  for (const y of [0.45, 0.54]) m.ball(0.018, DARK, 0, y, 0.16)
  m.cyl(0.13, 0.035, RED, 0, 0.6, 0, 16).cyl(0.11, 0.02, DARK, 0, 0.82, 0, 16).cyl(0.075, 0.13, DARK, 0, 0.83, 0, 16)
  for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6), WOOD, s * 0.25, 0.55, 0, 0, -s * 1.1)
})
add('gift-pile', (m) => {
  const gift = (x, y, z, s, c, r, ry) => { m.box(s, s * 0.8, s, c, x, y, z, ry).box(s * 1.02, s * 0.81, s * 0.16, r, x, y, z, ry).box(s * 0.16, s * 0.81, s * 1.02, r, x, y, z, ry); for (const d of [-1, 1]) m.ball(s * 0.13, r, x + d * s * 0.11, y + s * 0.86, z, 1.3, 0.8, 0.9) }
  gift(-0.14, 0, -0.04, 0.32, RED, GOLD, 0.3); gift(0.2, 0, 0.08, 0.24, BLUE, WHITE, -0.2); gift(0.02, 0, 0.27, 0.16, '#4f9c56', RED, 0.5); gift(-0.12, 0.26, -0.04, 0.2, '#ffd23f', '#b06be0', -0.4)
})

// ---- Farm ----
// Animals keep out of the back left corner, where the shelter stands.
function pen(m, w, d, shed, roof, extra) {
  ground(m, w, d)
  const X = w / 2 - 0.05, Z = d / 2 - 0.05
  rail(m, -X, -Z, X, -Z); rail(m, -X, -Z, -X, Z); rail(m, X, -Z, X, Z); rail(m, -X, Z, -0.22, Z); rail(m, 0.22, Z, X, Z)
  const sx = -w / 2 + 0.45, sz = -d / 2 + 0.4
  m.box(0.62, 0.36, 0.5, shed, sx, 0.025, sz)
  for (const s of [-1, 1]) m.box(0.05, 0.36, 0.05, WHITE, sx + s * 0.31, 0.025, sz + 0.25)
  m.box(0.22, 0.24, 0.02, DARK, sx, 0.025, sz + 0.255).gable(0.62, 0.5, 0.22, roof, sx, 0.385, sz, { wall: shed, over: 0.05 })
  m.box(0.32, 0.09, 0.14, WOOD, w / 2 - 0.35, 0.025, -d / 2 + 0.22).box(0.27, 0.02, 0.09, WATER, w / 2 - 0.35, 0.1, -d / 2 + 0.22)
  extra?.()
}
const bale = (m, x, z, y = 0.11) => { m.add(new THREE.CylinderGeometry(0.11, 0.11, 0.2, 16).rotateZ(Math.PI / 2), '#e8b93d', x, y, z); for (const s of [-0.05, 0.05]) m.add(new THREE.TorusGeometry(0.112, 0.007, 6, 20).rotateY(Math.PI / 2), '#b98a22', x + s, y, z) }
add('chicken-coop', (m) => pen(m, 2, 2, RED, '#8c5a55', () => { m.cyl(0.42, 0.008, '#d9c493', 0.2, 0.025, 0.2, 20); bale(m, -0.72, 0.05) }))
add('pig-pen', (m) => pen(m, 2, 2, '#d9a35a', '#7a5138', () => { m.cyl(0.38, 0.008, '#8a6240', 0.2, 0.025, 0.25, 20).cyl(0.2, 0.01, '#6e4c30', 0.27, 0.027, 0.3, 16); barrel(m, 0.75, -0.55) }))
add('sheep-meadow', (m) => pen(m, 3, 2, '#c9b48a', '#4d6b52', () => { m.flowers(0.8, 0.5, 8, 0.5).flowers(-0.6, 0.55, 8, 0.4); bale(m, -0.5, -0.6); tree(m, 1.2, -0.7, 0.7) }))
add('cow-pasture', (m) => pen(m, 3, 3, RED, '#6b4a4a', () => { bale(m, -0.3, -1.05); bale(m, -0.08, -1.05); bale(m, -0.19, -1.05, 0.3); m.flowers(1.0, 0.9, 10, 0.6); tree(m, 1.15, -0.9, 0.9) }))
function orchard(m, fruit, leaf) {
  ground(m, 2, 2)
  for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.3]) {
    m.cyl(0.055, 0.28, WOOD, x, 0, z, 9, 0.035).foliage(0.27, leaf, x, 0.47, z, 0.9).foliage(0.17, GREENS[1], x + 0.14, 0.42, z + 0.09)
    for (let i = 0; i < 9; i++) { const a = i * 2.4; m.ball(0.045, fruit, x + Math.cos(a) * 0.25, 0.4 + (i % 4) * 0.075, z + Math.abs(Math.sin(a)) * 0.24) }
  }
  rail(m, -0.95, 0.92, 0.3, 0.92, '#c7904e')
  m.box(0.22, 0.13, 0.18, '#c7904e', 0.62, 0.025, 0.72); for (let i = 0; i < 5; i++) m.ball(0.042, fruit, 0.55 + (i % 3) * 0.07, 0.17, 0.69 + Math.floor(i / 3) * 0.07)
}
add('apple-orchard', (m) => orchard(m, '#e0382f', '#5aa83a'))
add('cherry-orchard', (m) => orchard(m, '#b8103f', '#4c9636'))
add('orange-grove', (m) => orchard(m, '#ff9a1f', '#3f8a3a'))
// A workshop with a gable roof, a shop window and its wares out front.
function craft(m, { w, d = 1.0, wall, roof, awning, door = '#6b3f2a' }) {
  ground(m, w + 0.55, 2, PATH)
  block(m, { w, d, h: 0.62, z: -0.3, wall, skipFront: true })
  m.gable(w, d, 0.44, roof, 0, 0.715, -0.3, { wall })
  m.wall('front', w, d, 0, -0.3, (f) => { m.door(f, -w / 2 + 0.25, 0.095, 0.2, 0.34, door); m.window(f, w * 0.17, 0.21, w * 0.4, 0.26); m.awning(f, w * 0.17, 0.57, w * 0.5, awning) })
  return m
}
add('bakehouse', (m) => { craft(m, { w: 1.3, wall: '#e9c28a', roof: '#a8503a', awning: '#c2453a' }); m.chimney(-0.35, 0.98, -0.5); m.dome(0.24, '#b5653f', 0.7, 0.025, 0.45).box(0.16, 0.13, 0.04, DARK, 0.7, 0.025, 0.67).cyl(0.05, 0.3, '#8a4a3a', 0.7, 0.22, 0.4, 8); for (let i = 0; i < 4; i++) m.ball(0.06, '#d99545', -0.1 + i * 0.13, 0.1, 0.55, 1.4, 0.7, 0.9); m.box(0.55, 0.05, 0.2, WOOD, 0.09, 0.025, 0.55) })
add('dairy', (m) => { craft(m, { w: 1.3, wall: '#f4f1e8', roof: '#3f6fb0', awning: '#3f6fb0' }); for (const [x, z] of [[0.6, 0.5], [0.75, 0.35], [0.78, 0.6]]) m.cyl(0.075, 0.2, '#c9d2da', x, 0.025, z, 14).cyl(0.045, 0.06, '#c9d2da', x, 0.225, z, 14).cyl(0.055, 0.02, '#8a93a0', x, 0.28, z, 14); m.cyl(0.13, 0.06, '#ffd23f', -0.55, 0.025, 0.55, 20).cyl(0.1, 0.06, '#f7c52a', -0.55, 0.085, 0.55, 20) })
add('winery', (m) => { craft(m, { w: 2.0, wall: '#d9b99a', roof: '#6b3a5a', awning: '#7a3a6a' }); for (const x of [0.55, 0.72, 0.89]) barrel(m, x, 0.55); barrel(m, 0.64, 0.55, 0.17); barrel(m, 0.8, 0.55, 0.17); for (let i = 0; i < 4; i++) { const x = -1.0 + i * 0.22; m.box(0.03, 0.25, 0.03, WOOD, x, 0, 0.7).foliage(0.11, GREENS[2], x, 0.24, 0.7).ball(0.035, '#7a3a8a', x, 0.17, 0.79).ball(0.03, '#7a3a8a', x + 0.03, 0.13, 0.79) } })
add('farmers-market', (m) => {
  ground(m, 3, 2, PATH)
  const stall = (x, z, c) => {
    for (const dx of [-0.34, 0.34]) for (const dz of [-0.2, 0.2]) m.cyl(0.018, 0.55, WOOD, x + dx, 0.025, z + dz, 8)
    for (let i = 0; i < 7; i++) m.gable(0.11, 0.52, 0.16, i % 2 ? WHITE : c, x - 0.33 + i * 0.11, 0.575, z, { over: 0.02, wall: i % 2 ? WHITE : c, trim: i % 2 ? WHITE : c })
    m.box(0.72, 0.2, 0.34, '#c7904e', x, 0.025, z + 0.06)
    for (let i = 0; i < 12; i++) m.ball(0.05, ['#e0483a', '#6cbb45', '#ffb52e', '#b06be0'][Math.floor(i / 3)], x - 0.28 + (i % 6) * 0.11, 0.26, z + (i < 6 ? -0.01 : 0.13))
  }
  stall(-0.9, -0.3, RED); stall(0.05, -0.3, '#4f9c56'); stall(0.98, -0.3, BLUE)
  for (const [x, z] of [[-1.15, 0.55], [-0.9, 0.62]]) m.box(0.2, 0.16, 0.2, '#c7904e', x, 0.025, z, 0.3).ball(0.08, '#6cbb45', x, 0.21, z)
  barrel(m, 1.2, 0.55); bench(m, 0.35, 0.65); lamp(m, -0.45, 0.75); lamp(m, 1.35, 0.15)
})
add('tractor-shed', (m) => {
  ground(m, 2, 2, '#d9c493')
  m.box(1.1, 0.62, 0.05, RED, -0.1, 0.025, -0.62)
  for (const x of [-0.65, 0.45]) m.box(0.05, 0.62, 0.8, RED, x, 0.025, -0.22).box(0.09, 0.62, 0.09, WHITE, x, 0.025, 0.18)
  m.box(1.2, 0.07, 0.08, WHITE, -0.1, 0.6, 0.18).gable(1.15, 0.85, 0.36, '#8c5a55', -0.1, 0.67, -0.22, { wall: RED })
  bale(m, 0.7, -0.55); bale(m, 0.7, -0.33); bale(m, 0.7, -0.44, 0.29); barrel(m, -0.83, 0.45); tree(m, 0.75, 0.6, 0.75)
})

// ---- More homes and waterside buildings ----
function cabin(m, { w, wall, roof, door = '#6b3f2a', deck = WOOD, floors = 1 }) {
  m.box(w + 0.3, 0.06, 1.35, deck, 0, 0, -0.1)
  block(m, { w, d: 0.85, h: 0.45 * floors, z: -0.3, y: 0.06, wall, floors, door })
  m.gable(w, 0.85, 0.5, roof, 0, 0.13 + 0.45 * floors, -0.3, { wall })
  rail(m, -w / 2 - 0.1, 0.52, -0.2, 0.52, WHITE, 0.22); rail(m, 0.2, 0.52, w / 2 + 0.1, 0.52, WHITE, 0.22)
}
add('mountain-lodge', (m) => { ground(m, 2, 2); cabin(m, { w: 1.4, wall: '#a86f42', roof: '#4a5a4a', floors: 2 }); for (let i = 1; i < 8; i++) m.box(1.42, 0.012, 0.87, '#8a5630', 0, 0.13 + i * 0.11, -0.3); m.box(0.2, 1.2, 0.2, '#a8a49a', 0.5, 0.1, -0.55).box(0.25, 0.06, 0.25, STONE, 0.5, 1.3, -0.55); tree(m, -0.82, 0.65, 0.8, '#3f8a44'); tree(m, 0.82, 0.65, 0.9, '#3f8a44') })
add('fishermans-cottage', (m) => { ground(m, 2, 2, '#e8d9a8'); cabin(m, { w: 1.1, wall: '#7fb6d9', roof: '#4d5666', door: RED }); m.chimney(0.3, 0.8, -0.45); barrel(m, 0.7, 0.3, 0.06); m.add(new THREE.TorusGeometry(0.09, 0.03, 8, 18), RED, -0.38, 0.4, 0.14); for (let i = 0; i < 5; i++) m.box(0.008, 0.3, 0.008, '#4f7a86', -0.85 + i * 0.06, 0.06, 0.2); m.box(0.3, 0.03, 0.03, WOOD, -0.73, 0.36, 0.2) })
add('beach-house', (m) => {
  ground(m, 2, 2, '#f0dfa6'); cabin(m, { w: 1.25, wall: '#fbe3c0', roof: '#3fa6a0', door: '#3fa6a0', deck: '#d9b98a' })
  m.cyl(0.015, 0.55, '#cfd4d8', 0.7, 0.025, 0.65, 8).cone(0.3, 0.14, '#ff6f91', 0.7, 0.52, 0.65, 10).box(0.24, 0.03, 0.12, WHITE, -0.65, 0.07, 0.72, 0.4)
  m.ball(0.075, RED, -0.3, 0.1, 0.75)
})
add('seafood-restaurant', (m) => {
  craft(m, { w: 2.0, wall: '#f4f1e8', roof: '#2f5f8f', awning: '#2f8fb5', door: '#2f5f8f' })
  m.ball(0.16, '#e0583a', 0, 1.2, 0.2, 1.3, 0.7, 0.8); for (const s of [-1, 1]) m.ball(0.08, '#e0583a', s * 0.27, 1.27, 0.2).box(0.14, 0.035, 0.035, '#e0583a', s * 0.19, 1.2, 0.2)
  for (const x of [-0.75, 0.75]) { m.cyl(0.14, 0.02, WHITE, x, 0.2, 0.6, 14).cyl(0.02, 0.18, DARK, x, 0.025, 0.6, 8).cyl(0.012, 0.42, DARK, x, 0.22, 0.6, 8).cone(0.27, 0.14, x < 0 ? '#2f8fb5' : RED, x, 0.6, 0.6, 8) }
})
add('fish-market', (m) => {
  craft(m, { w: 2.0, wall: '#9fc4dd', roof: '#a8503a', awning: '#2f5f8f' })
  for (const x of [-0.55, 0.05, 0.65]) { m.box(0.48, 0.16, 0.3, WOOD, x, 0.025, 0.55).box(0.44, 0.03, 0.26, '#e8f4fa', x, 0.185, 0.55); for (let i = 0; i < 4; i++) m.ball(0.045, i % 2 ? '#8aa8c4' : '#e8906a', x - 0.15 + i * 0.1, 0.24, 0.55, 0.7, 0.5, 1.9) }
  m.ball(0.14, '#8aa8c4', 0, 1.2, 0.2, 1.8, 0.8, 0.7).cone(0.11, 0.14, '#8aa8c4', -0.3, 1.13, 0.2, 3)
})

// ---- Play and gardens ----
add('playground', (m) => {
  ground(m, 2, 2, '#e8a37a')
  m.box(0.8, 0.006, 0.8, '#5ec2c2', 0.42, 0.026, 0.42)
  rail(m, -0.93, -0.93, 0.93, -0.93); rail(m, -0.93, -0.93, -0.93, 0.93); rail(m, 0.93, -0.93, 0.93, 0.93); rail(m, -0.93, 0.93, -0.2, 0.93); rail(m, 0.2, 0.93, 0.93, 0.93)
  for (const dx of [-0.17, 0.17]) for (const dz of [-0.17, 0.17]) m.box(0.045, 0.72, 0.045, BLUE, -0.45 + dx, 0.025, -0.4 + dz)
  m.box(0.42, 0.04, 0.42, GOLD, -0.45, 0.33, -0.4).cone(0.34, 0.22, RED, -0.45, 0.74, -0.4, 4, Math.PI / 4)
  m.add(new THREE.BoxGeometry(0.17, 0.025, 0.68), '#ff8a3d', -0.45, 0.2, 0.08, 0, 0, 0.49)
  for (const x of [0.15, 0.75]) for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8), RED, x, 0.34, -0.45 + s * 0.13, 0, 0, 0, s * 0.36)
  m.box(0.68, 0.035, 0.035, RED, 0.45, 0.66, -0.45)
  for (const x of [0.33, 0.57]) { for (const s of [-0.05, 0.05]) m.box(0.008, 0.45, 0.008, DARK, x + s, 0.22, -0.45); m.box(0.13, 0.025, 0.08, BLUE, x, 0.2, -0.45) }
  m.box(0.08, 0.13, 0.08, DARK, 0.42, 0.025, 0.42).add(new THREE.BoxGeometry(0.75, 0.035, 0.11), '#4f9c56', 0.42, 0.18, 0.42, 0.5, 0.18)
  for (const [x, z, c] of [[-0.6, 0.5, RED], [-0.4, 0.62, BLUE]]) m.ball(0.075, c, x, 0.1, z)
})
add('sports-field', (m) => {
  ground(m, 3, 2)
  for (let i = 0; i < 8; i++) m.box(0.3, 0.008, 1.3, i % 2 ? '#8ccc5e' : '#6fb446', -1.05 + i * 0.3, 0.025, 0.22)
  const line = (w, d, x, z) => m.box(w, 0.003, d, WHITE, x, 0.033, z)
  for (const s of [-1, 1]) {
    line(2.3, 0.025, 0, 0.22 + s * 0.6); line(0.025, 1.2, s * 1.15, 0.22); line(0.025, 0.6, s * 0.8, 0.22); for (const t of [-1, 1]) line(0.35, 0.025, s * 0.975, 0.22 + t * 0.3)
    for (const t of [-1, 1]) m.cyl(0.014, 0.22, WHITE, s * 1.16, 0.025, 0.22 + t * 0.2, 8)
    m.box(0.028, 0.028, 0.42, WHITE, s * 1.16, 0.23, 0.22)
    for (let k = 0; k <= 6; k++) m.box(0.006, 0.2, 0.006, '#dfe6ea', s * 1.28, 0.025, 0.02 + k * 0.067)
  }
  line(0.025, 1.2, 0, 0.22); m.add(new THREE.TorusGeometry(0.22, 0.012, 6, 28).rotateX(Math.PI / 2), WHITE, 0, 0.034, 0.22).ball(0.045, WHITE, 0.15, 0.07, 0.35)
  for (let i = 0; i < 3; i++) { m.box(1.8, 0.09 + i * 0.09, 0.11, STONE, 0, 0.025, -0.58 - i * 0.11); for (let k = 0; k < 10; k++) m.box(0.11, 0.05, 0.07, k % 2 ? BLUE : GOLD, -0.77 + k * 0.17, 0.115 + i * 0.09, -0.58 - i * 0.11) }
  lamp(m, -1.35, -0.8, 0.95); lamp(m, 1.35, -0.8, 0.95)
})
add('central-park', (m) => {
  ground(m, 4, 4)
  m.box(3.9, 0.008, 0.32, PATH, 0, 0.026, 0).box(0.32, 0.009, 3.9, PATH, 0, 0.026, 0).cyl(0.75, 0.012, PATH, 0, 0.026, 0, 36)
  m.cyl(0.42, 0.14, STONE, 0, 0.025, 0, 28).cyl(0.37, 0.012, WATER, 0, 0.165, 0, 28).cyl(0.06, 0.32, WHITE, 0, 0.16, 0, 12).cyl(0.2, 0.05, WHITE, 0, 0.46, 0, 20).cyl(0.17, 0.01, WATER, 0, 0.51, 0, 20).ball(0.05, '#bfe8fa', 0, 0.6, 0)
  m.cyl(0.68, 0.01, STONE, 1.1, 0.025, 1.05, 28).cyl(0.6, 0.008, WATER, 1.1, 0.033, 1.05, 28)
  for (const [x, z] of [[0.95, 0.95], [1.25, 1.15]]) m.ball(0.075, WHITE, x, 0.09, z, 1.3, 0.8, 1).ball(0.042, WHITE, x + 0.09, 0.16, z).ball(0.016, '#ee7d1f', x + 0.135, 0.155, z)
  m.cyl(0.42, 0.1, STONE, -1.15, 0.025, -1.15, 8); for (let i = 0; i < 8; i++) m.cyl(0.02, 0.42, WHITE, -1.15 + Math.sin(i * 0.785) * 0.35, 0.12, -1.15 + Math.cos(i * 0.785) * 0.35, 8)
  m.cone(0.52, 0.3, RED, -1.15, 0.54, -1.15, 8).ball(0.04, GOLD, -1.15, 0.87, -1.15)
  for (const [x, z, s, c] of [[1.55, -1.55, 1.4], [0.85, -1.5, 1.1, '#e07b2f'], [1.5, -0.75, 1.2], [-1.6, 1.55, 1.4], [-0.8, 1.6, 1.0, '#f2c230'], [-1.55, 0.7, 1.2], [-0.65, -1.7, 1.0], [-1.75, -0.6, 1.1, '#ff9ec4'], [0.7, -0.75, 0.8]]) tree(m, x, z, s, c)
  bench(m, -1.0, 0.28, Math.PI); bench(m, 1.2, -0.28); bench(m, 0.28, -1.2, -Math.PI / 2); for (const [x, z] of [[0.55, 0.55], [-0.55, 0.55], [0.55, -0.55], [-0.55, -0.55]]) lamp(m, x, z)
  m.flowers(-0.9, 0.9, 14, 0.7).flowers(0.95, -0.35, 10, 0.5).flowers(-1.1, -0.4, 10, 0.5)
})
add('botanical-garden', (m) => {
  ground(m, 3, 3)
  m.box(0.36, 0.008, 1.5, PATH, 0, 0.026, 0.72).box(2.8, 0.009, 0.3, PATH, 0, 0.026, 0.55)
  m.box(2.5, 0.1, 1.05, STONE, 0, 0.025, -0.55)
  for (const x of [-0.75, 0.75]) {
    m.box(0.85, 0.4, 0.7, GLASS, x, 0.12, -0.55).gable(0.85, 0.7, 0.28, '#9fdcd0', x, 0.55, -0.55, { wall: GLASS, over: 0.03 })
    for (let i = 0; i <= 5; i++) m.box(0.025, 0.42, 0.72, WHITE, x - 0.42 + i * 0.17, 0.12, -0.55)
  }
  m.cyl(0.5, 0.65, GLASS, 0, 0.12, -0.55, 12).cyl(0.54, 0.06, WHITE, 0, 0.77, -0.55, 12).dome(0.5, '#9fdcd0', 0, 0.83, -0.55, 0.95).ball(0.05, GOLD, 0, 1.34, -0.55)
  for (let i = 0; i < 12; i++) m.cyl(0.018, 0.65, WHITE, Math.sin(i * 0.524) * 0.5, 0.12, -0.55 + Math.cos(i * 0.524) * 0.5, 6)
  m.door({ box: (w, h, d, c, u, y, o) => m.box(w, h, d, c, u, y, -0.05 + o), ball: (r, c, u, y, o) => m.ball(r, c, u, y, -0.05 + o) }, 0, 0.12, 0.24, 0.36, '#2f6b4f')
  for (const x of [-0.85, 0.85]) for (let i = 0; i < 24; i++) m.ball(0.05, ['#ff5f8f', '#ffd23f', WHITE, '#b06be0', '#ff8a3d', RED][Math.floor(i / 4)], x - 0.35 + (i % 8) * 0.1, 0.08, 0.95 + Math.floor(i / 8) * 0.12).ball(0.055, GREENS[1], x - 0.35 + (i % 8) * 0.1, 0.045, 0.95 + Math.floor(i / 8) * 0.12)
  tree(m, -1.25, -0.05, 1.0, '#ff9ec4'); tree(m, 1.25, -0.05, 1.0, '#e07b2f'); bench(m, -0.5, 0.75); bench(m, 0.5, 0.75); lamp(m, -0.25, 1.3); lamp(m, 0.25, 1.3)
})
add('solar-farm', (m) => {
  ground(m, 3, 3, '#a9bd78')
  for (const x of [-0.85, 0.05, 0.95]) for (const z of [-0.95, -0.25, 0.45]) {
    for (const s of [-0.22, 0.22]) m.cyl(0.02, 0.2, '#8a93a0', x + s, 0.025, z, 8)
    m.add(new THREE.BoxGeometry(0.7, 0.025, 0.46), '#e8ecee', x, 0.27, z, 0, 0, 0.5)
    for (let i = 0; i < 4; i++) m.add(new THREE.BoxGeometry(0.155, 0.028, 0.42), '#1f4a82', x - 0.255 + i * 0.17, 0.275, z, 0, 0, 0.5)
  }
  m.box(0.45, 0.35, 0.35, '#d7d2c4', 0.9, 0.025, 1.1).parapet(0.45, 0.35, '#6b7480', 0.9, 0.375, 1.1).box(0.12, 0.2, 0.02, DARK, 0.9, 0.025, 1.28)
  rail(m, -1.45, 1.45, -0.25, 1.45, '#8a93a0'); rail(m, 0.25, 1.45, 1.45, 1.45, '#8a93a0'); rail(m, -1.45, -1.45, -1.45, 1.45, '#8a93a0')
})

// ---- Landmarks with moving parts (liveParts.ts): positions must match ----
add('fountain', (m) => {
  ground(m, 2, 2)
  m.cyl(0.92, 0.012, PATH, 0, 0.025, 0, 36)
  m.add(new THREE.CylinderGeometry(0.66, 0.68, 0.22, 36, 1, true), STONE, 0, 0.14, 0).add(new THREE.TorusGeometry(0.61, 0.055, 8, 36).rotateX(Math.PI / 2), WHITE, 0, 0.25, 0)
  m.cyl(0.57, 0.215, WATER, 0, 0.025, 0, 36)
  m.cyl(0.09, 0.3, WHITE, 0, 0.2, 0, 14).cyl(0.14, 0.07, WHITE, 0, 0.47, 0, 24, 0.34).cyl(0.31, 0.012, WATER, 0, 0.538, 0, 24)
  m.cyl(0.05, 0.24, WHITE, 0, 0.54, 0, 12).cyl(0.06, 0.05, WHITE, 0, 0.74, 0, 20, 0.17).cyl(0.15, 0.008, WATER, 0, 0.789, 0, 20).ball(0.04, GOLD, 0, 0.88, 0)
  for (const [x, z] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) m.shrub(x, z, 0.12).flowers(x * 0.85, z * 1.05, 6, 0.25)
})
add('clock-tower', (m) => {
  ground(m, 2, 2, PATH)
  m.box(1.2, 0.12, 1.2, STONE, 0, 0.025).box(0.95, 0.5, 0.95, '#d9d3c4', 0, 0.145).box(1.02, 0.07, 1.02, WHITE, 0, 0.645)
  m.wall('front', 0.95, 0.95, 0, 0, (f) => m.door(f, 0, 0.145, 0.24, 0.36, '#5a3a28'))
  m.box(0.64, 1.0, 0.64, '#c96a52', 0, 0.71)
  for (const x of [-0.32, 0.32]) for (const z of [-0.32, 0.32]) m.box(0.11, 1.0, 0.11, '#efe4c8', x, 0.71, z)
  for (const side of ['front', 'right', 'left', 'back']) m.wall(side, 0.64, 0.64, 0, 0, (f) => { m.window(f, 0, 0.85, 0.2, 0.3, { arch: true }); m.window(f, 0, 1.27, 0.2, 0.3, { arch: true }) })
  m.box(0.74, 0.07, 0.74, WHITE, 0, 1.69).box(0.78, 0.36, 0.78, '#efe4c8', 0, 1.73).box(0.88, 0.07, 0.88, WHITE, 0, 2.09)
  for (const ry of [0, 1, 2, 3].map((i) => (i * Math.PI) / 2)) {
    const x = Math.sin(ry) * 0.392, z = Math.cos(ry) * 0.392
    m.add(new THREE.CylinderGeometry(0.155, 0.155, 0.025, 28).rotateX(Math.PI / 2), GOLD, x, 1.91, z, ry).add(new THREE.CylinderGeometry(0.135, 0.135, 0.035, 28).rotateX(Math.PI / 2), WHITE, x, 1.91, z, ry)
  }
  for (const x of [-0.26, 0.26]) for (const z of [-0.26, 0.26]) m.box(0.08, 0.3, 0.08, '#efe4c8', x, 2.16, z)
  m.cyl(0.11, 0.14, GOLD, 0, 2.2, 0, 14, 0.06).box(0.68, 0.06, 0.68, WHITE, 0, 2.46).cone(0.56, 0.55, '#4f9c86', 0, 2.52, 0, 4, Math.PI / 4).ball(0.06, GOLD, 0, 3.1, 0)
  m.cyl(0.01, 0.16, GOLD, 0, 3.12, 0, 6)
  for (const x of [-0.78, 0.78]) { lamp(m, x, 0.72); m.shrub(x, -0.7, 0.13).flowers(x, 0.35, 8, 0.3) }
})
add('lighthouse', (m) => {
  ground(m, 2, 2)
  m.cyl(0.55, 0.12, '#a8a49a', 0.25, 0.025, 0.1, 12, 0.48)
  for (let i = 0; i < 6; i++) m.cyl(0.36 - i * 0.025, 0.36, i % 2 ? '#d8432f' : WHITE, 0.25, 0.145 + i * 0.36, 0.1, 24, 0.335 - i * 0.025)
  for (const y of [0.6, 1.3, 1.95]) m.box(0.09, 0.14, 0.02, GLASS, 0.25, y, 0.1 + 0.335 - (y - 0.15) * 0.069)
  m.box(0.16, 0.28, 0.04, '#5a3a28', 0.25, 0.14, 0.455)
  m.cyl(0.32, 0.06, DARK, 0.25, 2.3, 0.1, 24)
  for (let i = 0; i < 14; i++) m.box(0.015, 0.12, 0.015, DARK, 0.25 + Math.sin(i * 0.449) * 0.29, 2.36, 0.1 + Math.cos(i * 0.449) * 0.29)
  m.cyl(0.19, 0.34, GLASS, 0.25, 2.39, 0.1, 12).cyl(0.23, 0.05, WHITE, 0.25, 2.73, 0.1, 12).cone(0.27, 0.24, '#d8432f', 0.25, 2.78, 0.1, 12).ball(0.04, GOLD, 0.25, 3.05, 0.1)
  block(m, { w: 0.55, d: 0.65, h: 0.34, x: -0.55, z: -0.25, wall: '#f4f1e8', door: '#3f6fb0' })
  m.gable(0.55, 0.65, 0.26, '#d8432f', -0.55, 0.435, -0.25, { ridge: 'z', wall: '#f4f1e8', over: 0.05 })
  m.leaf(0.13, '#bdb9ae', 0.8, 0.09, 0.6).leaf(0.1, '#a8a49a', 0.6, 0.07, 0.75); rail(m, -0.9, 0.75, 0.1, 0.75)
})
