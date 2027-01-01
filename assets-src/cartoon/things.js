// Trains, boats, the jet, and the countryside's trees, rocks and flowers.
// Each replaces a kit model: same file name, same size, same node and
// material names where the game looks for them.
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Model, shade, WHITE, DARK, GOLD, STONE, WOOD } from './kit.js'

export const things = {}
const PANE = '#496f92', RED = '#c75040', BLUE = '#4e71a1', GREEN = '#72ad5d', METAL = '#d6d3cf'

// Stretch parts to exactly the box [min, max] of the model being replaced.
function stretch(geos, min, max) {
  const box = new THREE.Box3()
  for (const g of geos) { g.computeBoundingBox(); box.union(g.boundingBox) }
  const s = box.getSize(new THREE.Vector3())
  for (const g of geos) {
    g.translate(-box.min.x, -box.min.y, -box.min.z)
    g.scale((max[0] - min[0]) / s.x, (max[1] - min[1]) / s.y, (max[2] - min[2]) / s.z)
    g.translate(min[0], min[1], min[2])
  }
}
// A vehicle: one vertex-colored mesh.
function solid(name, min, max, draw) {
  things[name] = () => ({
    build() {
      const m = new Model()
      draw(m)
      const group = m.build()
      stretch(group.children.map((c) => c.geometry), min, max)
      group.children[0].name = name.split('/')[1]
      return group
    },
  })
}
// Scenery: a named node with one mesh per material name, as the game tints
// leaves and repaints rocks by those names.
function plant(name, min, max, parts) {
  things[name] = () => ({
    build() {
      const node = new THREE.Group()
      node.name = name.split('/')[1]
      const all = []
      for (const [material, color, draw] of parts) {
        const m = new Model()
        draw(m)
        for (const g of m.paint) g.deleteAttribute('color')
        const geo = mergeVertices(mergeGeometries(m.paint))
        all.push(geo)
        node.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: material, color, roughness: 0.65 })))
      }
      stretch(all, min, max)
      const group = new THREE.Group()
      group.add(node)
      return group
    },
  })
}
const X = 0xffffff

// ---- Trains (rails at y = 0, facing +z) ----
const cyl = (m, r, len, color, x, y, z, seg = 24) => m.add(new THREE.CylinderGeometry(r, r, len, seg), color, x, y, z, 0, 0, Math.PI / 2)
const axle = (m, w, z, r = 0.24) => { for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(r, r, 0.12, 18), DARK, s * (w / 2 - 0.08), r, z, 0, Math.PI / 2).add(new THREE.CylinderGeometry(r * 0.4, r * 0.4, 0.14, 12), METAL, s * (w / 2 - 0.07), r, z, 0, Math.PI / 2) }
const chassis = (m, w, len) => { m.box(w - 0.2, 0.18, len - 0.1, DARK, 0, 0.34, 0); for (const z of [-len / 2 + 0.35, -len / 2 + 0.85, len / 2 - 0.85, len / 2 - 0.35]) axle(m, w, z) }
function loco(body, trimColor) {
  return (m) => {
    chassis(m, 1.3, 2.6)
    cyl(m, 0.45, 1.45, body, 0, 0.96, 0.45)
    for (const z of [-0.1, 0.45, 1.0]) m.add(new THREE.TorusGeometry(0.455, 0.03, 8, 28), trimColor, 0, 0.96, z)
    cyl(m, 0.38, 0.08, DARK, 0, 0.96, 1.2)
    m.ball(0.1, '#faefbd', 0, 0.96, 1.25)
    m.cyl(0.11, 0.36, DARK, 0, 1.35, 0.9, 16, 0.17).cyl(0.18, 0.06, trimColor, 0, 1.69, 0.9, 16).dome(0.17, trimColor, 0, 1.38, 0.35).dome(0.13, trimColor, 0, 1.38, -0.02)
    m.box(1.15, 1.0, 0.85, body, 0, 0.5, -0.75).box(1.3, 0.1, 1.05, DARK, 0, 1.5, -0.75).box(1.17, 0.08, 0.87, trimColor, 0, 0.82, -0.75)
    for (const s of [-1, 1]) m.box(0.02, 0.36, 0.45, PANE, s * 0.585, 1.02, -0.75)
    m.prism([[-0.55, 0.12], [0.55, 0.12], [0.3, 0.42], [-0.3, 0.42]], 0.2, trimColor, 0, 0, 1.32)
  }
}
const T = (name, hw, h, back, front, draw) => solid(`trains/${name}`, [-hw, 0, back], [hw, h, front], draw)
T('train-locomotive-a', 0.715, 1.659, -1.3, 1.3, loco(RED, GOLD))
T('train-locomotive-b', 0.658, 1.659, -1.3, 1.3, loco('#357755', GOLD))
T('train-locomotive-c', 0.715, 1.66, -1.4, 1.4, loco(BLUE, METAL))
const coach = (body) => (m) => {
  chassis(m, 1.2, 2.55)
  m.box(1.15, 0.95, 2.4, body, 0, 0.5, 0).box(1.17, 0.1, 2.42, GOLD, 0, 0.78, 0).box(1.2, 0.08, 2.5, WHITE, 0, 1.45, 0)
  m.add(new THREE.CylinderGeometry(0.58, 0.58, 2.4, 24, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, 0.35, 1), '#958e85', 0, 1.51, 0)
  for (let z = -0.95; z <= 0.96; z += 0.38) for (const s of [-1, 1]) m.box(0.02, 0.36, 0.27, WHITE, s * 0.578, 0.95, z).box(0.025, 0.3, 0.21, PANE, s * 0.585, 0.98, z)
  for (const z of [-1.21, 1.21]) m.box(0.4, 0.62, 0.02, DARK, 0, 0.55, z)
}
T('train-locomotive-passenger-a', 0.597, 1.649, -1.15, 1.45, coach(RED))
T('train-locomotive-passenger-b', 0.62, 1.649, -1.15, 1.45, coach(BLUE))
const container = (color) => (m) => {
  chassis(m, 1.0, 2.7)
  m.box(0.95, 0.85, 2.5, color, 0, 0.51, 0)
  for (let z = -1.1; z <= 1.11; z += 0.22) m.box(0.99, 0.75, 0.06, shade(color, 0.82), 0, 0.56, z)
}
T('train-carriage-container-red', 0.5, 1.36, -1.35, 1.35, container(RED))
T('train-carriage-container-blue', 0.5, 1.36, -1.35, 1.35, container(BLUE))
T('train-carriage-lumber', 0.55, 1.16, -1.35, 1.35, (m) => {
  chassis(m, 1.1, 2.7)
  for (const [x, y] of [[-0.3, 0.66], [0, 0.66], [0.3, 0.66], [-0.15, 0.93], [0.15, 0.93]]) { m.add(new THREE.CylinderGeometry(0.15, 0.15, 2.4, 14).rotateX(Math.PI / 2), WOOD, x, y, 0); for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 14).rotateX(Math.PI / 2), '#dbbc8e', x, y, s * 1.205) }
  for (const z of [-0.9, 0.9]) for (const s of [-1, 1]) m.box(0.08, 0.55, 0.08, DARK, s * 0.5, 0.5, z)
})
T('train-carriage-coal', 0.6, 1.646, -1.35, 1.35, (m) => {
  chassis(m, 1.2, 2.7)
  m.box(1.15, 0.7, 2.45, '#357755', 0, 0.5, 0).box(1.2, 0.08, 2.5, GOLD, 0, 1.2, 0)
  for (let i = 0; i < 16; i++) m.leaf(0.25, i % 3 ? '#57524b' : '#635d56', ((i % 3) - 1) * 0.3, 1.27 + (i % 4 === 0 ? 0.14 : 0), -0.95 + Math.floor(i / 3) * 0.38)
})
T('train-carriage-tank', 0.693, 1.753, -1.35, 1.35, (m) => {
  chassis(m, 1.3, 2.7)
  cyl(m, 0.6, 2.3, '#eeedeb', 0, 1.08, 0)
  for (const z of [-1.15, 1.15]) m.ball(0.6, '#eeedeb', 0, 1.08, z, 1, 1, 0.35)
  for (const z of [-0.6, 0.6]) m.add(new THREE.TorusGeometry(0.61, 0.045, 8, 28), '#c75040', 0, 1.08, z)
  m.cyl(0.18, 0.12, DARK, 0, 1.63, 0, 16)
})

// ---- Boats (bow toward +z) ----
function hull(m, color, len, w, h = 0.75) {
  const half = w / 2, b = -len / 2, f = len / 2
  const outline = (k) => new THREE.Shape([[b, -half * 0.85], [f - len * 0.3, -half], [f, 0], [f - len * 0.3, half], [b, half * 0.85]].map(([z, x]) => new THREE.Vector2(z * k, x * k)))
  const layer = (k, y, t, c) => m.add(new THREE.ExtrudeGeometry(outline(k), { depth: t, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.05, bevelOffset: -0.06 }).rotateX(Math.PI / 2), c, 0, y + t, 0, -Math.PI / 2)
  layer(0.88, 0.05, h * 0.3, '#a13e36'); layer(1, h * 0.35, h * 0.55, color); layer(1.0, h * 0.9, 0.07, WHITE); layer(0.86, h * 0.97, 0.03, '#d6b88d')
}
const B = (name, hw, h, back, front, draw) => solid(`watercraft/${name}`, [-hw, 0, back], [hw, h, front], draw)
B('boat-fishing-small', 0.892, 2.6, -1.935, 1.935, (m) => { hull(m, '#467b95', 3.8, 1.75); m.box(0.95, 0.75, 1.1, WHITE, 0, 0.75, -0.6).box(0.97, 0.26, 1.12, PANE, 0, 1.1, -0.6).box(1.15, 0.1, 1.3, RED, 0, 1.5, -0.6).cyl(0.04, 1.0, WOOD, 0, 1.6, -0.6, 8).cyl(0.03, 0.9, WOOD, 0, 0.75, 0.6, 8); for (const x of [-0.3, 0.3]) m.cyl(0.18, 0.3, '#c29053', x, 0.76, 0.75, 14) })
const sail = (color, stripe, tall) => (m) => {
  hull(m, color, 3.6, 1.75)
  m.cyl(0.05, tall - 0.6, WOOD, 0, 0.75, 0.15, 10).box(0.6, 0.4, 0.9, WHITE, 0, 0.75, -0.7).box(0.62, 0.14, 0.92, PANE, 0, 0.93, -0.7)
  m.add(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 1.3], [-1.55, 1.3], [0, tall]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.04, bevelEnabled: false }), WHITE, 0, 0, 0.1, -Math.PI / 2)
  m.add(new THREE.ExtrudeGeometry(new THREE.Shape([[0.08, 1.15], [1.55, 1.15], [0.08, tall - 0.5]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.04, bevelEnabled: false }), stripe, 0, 0, 0.2, -Math.PI / 2)
  m.box(0.03, 0.02, 0.35, RED, 0, tall + 0.1, 0.33)
}
B('boat-sail-a', 0.892, 4.739, -1.785, 1.985, sail('#f4f1e8', RED, 4.6))
B('boat-sail-b', 0.892, 4.481, -1.785, 2.285, sail('#4187a3', GOLD, 4.3))
B('boat-speed-a', 0.893, 1.5, -1.685, 1.685, (m) => { hull(m, RED, 3.3, 1.75, 0.65); m.add(new THREE.BoxGeometry(1.0, 0.05, 0.6), PANE, 0, 0.9, 0.3, 0, 0, -0.6); m.box(0.9, 0.22, 0.7, WHITE, 0, 0.65, -0.45).box(0.4, 0.5, 0.25, DARK, 0, 0.55, -1.6) })
B('boat-tug-b', 0.892, 2.237, -1.435, 1.435, (m) => { hull(m, '#374f67', 2.8, 1.75, 0.8); m.box(1.1, 0.6, 1.2, '#e0ae52', 0, 0.8, -0.15).box(0.8, 0.45, 0.8, WHITE, 0, 1.4, 0).box(0.82, 0.2, 0.82, PANE, 0, 1.55, 0).box(0.95, 0.08, 0.95, RED, 0, 1.85, 0).cyl(0.18, 0.55, RED, 0, 1.4, -0.65, 16).cyl(0.2, 0.1, DARK, 0, 1.95, -0.65, 16); for (const s of [-1, 1]) for (const z of [-0.6, 0.3]) m.add(new THREE.TorusGeometry(0.14, 0.05, 8, 16), DARK, s * 0.9, 0.55, z, Math.PI / 2) })
for (const [n, c] of [['a', RED], ['b', BLUE], ['c', GREEN]]) B(`cargo-container-${n}`, 0.69, 1.104, -1.38, 1.38, (m) => { m.box(1.3, 1.05, 2.7, c); for (let z = -1.15; z <= 1.16; z += 0.23) m.box(1.38, 0.9, 0.07, shade(c, 0.8), 0, 0.08, z); for (const z of [-1.34, 1.34]) m.box(1.38, 1.104, 0.08, shade(c, 0.9), 0, 0, z) })
B('ship-cargo-c', 1.959, 2.587, -5.274, 5.274, (m) => {
  hull(m, '#384557', 10.4, 3.9, 0.9)
  const cs = [RED, BLUE, GREEN, GOLD]
  for (let i = 0; i < 5; i++) for (const x of [-0.95, 0, 0.95]) for (let y = 0; y < (i % 2 && x === 0 ? 2 : 1); y++) m.box(0.85, 0.48, 1.05, cs[(i + y + Math.round(x + 1)) % 4], x, 0.95 + y * 0.5, -1.7 + i * 1.15)
  m.box(2.6, 1.0, 1.2, WHITE, 0, 0.9, -3.7).box(2.62, 0.22, 1.22, PANE, 0, 1.55, -3.7).box(2.9, 0.1, 1.4, RED, 0, 1.9, -3.7).cyl(0.3, 0.55, RED, 0, 2.0, -4.0, 18).cyl(0.33, 0.1, DARK, 0, 2.45, -4.0, 18)
})

solid('aircraft/jet', [-4.34, -0.072, -4.291], [4.34, 2.4, 4.291], (m) => {
  m.add(new THREE.CapsuleGeometry(0.6, 6.6, 8, 24).rotateX(Math.PI / 2), WHITE, 0, 0.85, 0.3)
  m.add(new THREE.CylinderGeometry(0.615, 0.615, 5.8, 24, 1, true).rotateX(Math.PI / 2).scale(1, 0.18, 1), BLUE, 0, 0.75, 0.2)
  m.box(1.0, 0.25, 0.5, PANE, 0, 1.22, 3.5)
  for (let z = -2.4; z <= 2.6; z += 0.5) for (const s of [-1, 1]) m.ball(0.1, PANE, s * 0.58, 1.05, z, 0.4, 1, 0.9)
  for (const s of [-1, 1]) {
    const wing = [[0, 1.3], [s * 4.3, -0.9], [s * 4.3, -1.6], [0, -0.7]]
    m.add(new THREE.ExtrudeGeometry(new THREE.Shape(wing.map(([x, z]) => new THREE.Vector2(x, z))), { depth: 0.14, bevelEnabled: false }).rotateX(Math.PI / 2), METAL, 0, 0.75, 0)
    m.add(new THREE.ExtrudeGeometry(new THREE.Shape([[0, -2.9], [s * 1.7, -3.9], [s * 1.7, -4.25], [0, -3.8]].map(([x, z]) => new THREE.Vector2(x, z))), { depth: 0.1, bevelEnabled: false }).rotateX(Math.PI / 2), METAL, 0, 1.05, 0)
    m.add(new THREE.CylinderGeometry(0.32, 0.27, 1.1, 20).rotateX(Math.PI / 2), BLUE, s * 1.7, 0.35, 0.35).add(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 20).rotateX(Math.PI / 2), DARK, s * 1.7, 0.35, 0.92)
    m.cyl(0.05, 0.5, DARK, s * 0.6, 0, -0.2, 8).add(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 14), DARK, s * 0.6, 0.09, -0.2, 0, Math.PI / 2)
  }
  m.cyl(0.05, 0.4, DARK, 0, 0, 2.7, 8).add(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 14), DARK, 0, 0.07, 2.7, 0, Math.PI / 2)
  m.add(new THREE.ExtrudeGeometry(new THREE.Shape([[-2.6, 1.2], [-3.9, 2.4], [-4.25, 2.4], [-3.9, 1.2]].map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.14, bevelEnabled: false }), RED, 0.07, 0, 0, -Math.PI / 2)
})

// ---- The countryside ----
const trunk = (h, r) => (m) => m.cyl(r * 1.4, h, X, 0, 0, 0, 9, r * 0.8)
const crown = (blobs) => (m) => { for (const [x, y, z, r, sy = 0.95] of blobs) m.add(new THREE.SphereGeometry(r, 9, 7).scale(1, sy, 1), X, x, y, z) }
const cones = (list) => (m) => { for (const [y, r, h] of list) m.cone(r, h, X, 0, y, 0, 11) }
const nat = (name, x, top, z, parts) => plant(`nature/${name}`, [-x, -0.05, -z], [x, top, z], parts)
const roundCrown = [[0, 1.05, 0, 0.3], [-0.2, 0.9, 0.08, 0.2], [0.2, 0.95, 0.04, 0.19], [0.02, 1.32, -0.05, 0.2], [0.05, 0.92, 0.2, 0.17], [-0.05, 0.98, -0.2, 0.18]]
nat('tree_default', 0.377, 1.658, 0.327, [['woodBark', '#8a5a34', trunk(0.85, 0.07)], ['leafsGreen', '#81be69', crown(roundCrown)]])
nat('tree_default_fall', 0.377, 1.658, 0.327, [['woodBirch', '#efe9dc', trunk(0.85, 0.06)], ['leafsFall', '#d49b4c', crown(roundCrown)]])
const oak = [[0, 0.72, 0, 0.3], [-0.18, 0.6, 0.12, 0.2], [0.18, 0.62, 0.1, 0.2], [0, 0.92, -0.05, 0.22], [0.1, 0.65, -0.2, 0.19], [-0.14, 0.7, -0.14, 0.17]]
nat('tree_oak', 0.32, 1.176, 0.37, [['leafsGreen', '#81be69', crown(oak)], ['woodBark', '#8a5a34', trunk(0.55, 0.075)]])
nat('tree_oak_fall', 0.32, 1.176, 0.37, [['leafsFall', '#cb7e44', crown(oak)], ['woodBirch', '#8a5a34', trunk(0.55, 0.075)]])
nat('tree_fat', 0.378, 1.1, 0.327, [['leafsGreen', '#81be69', crown([[0, 0.66, 0, 0.36, 0.9], [-0.2, 0.55, 0.08, 0.2], [0.2, 0.57, 0.08, 0.2], [0, 0.9, 0, 0.2]])], ['woodBark', '#8a5a34', trunk(0.4, 0.075)]])
nat('tree_detailed', 0.424, 1.282, 0.38, [['leafsGreen', '#81be69', crown([[-0.2, 0.75, 0, 0.23], [0.2, 0.83, 0.08, 0.22], [0, 1.05, -0.06, 0.24], [0.04, 0.72, 0.16, 0.18], [-0.04, 0.72, -0.18, 0.18]])], ['woodBark', '#8a5a34', trunk(0.65, 0.07)], ['_defaultMat', '#6b4a30', (m) => m.cyl(0.09, 0.03, X, 0, 0, 0, 9)]])
nat('tree_cone', 0.265, 1.38, 0.265, [['woodBark', '#8a5a34', trunk(0.3, 0.05)], ['leafsGreen', '#81be69', cones([[0.2, 0.27, 0.5], [0.48, 0.22, 0.5], [0.8, 0.17, 0.5]])]])
nat('tree_palmTall', 0.517, 1.306, 0.517, [['leafsGreen', '#81be69', (m) => { for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; for (let k = 1; k <= 4; k++) m.add(new THREE.SphereGeometry(0.13 - k * 0.012, 8, 5).scale(1.3, 0.35, 0.85), X, Math.cos(a) * k * 0.11, 1.22 - k * k * 0.017, Math.sin(a) * k * 0.11, -a) } }], ['woodBark', '#a9784a', (m) => { for (let i = 0; i < 7; i++) m.cyl(0.07 - i * 0.004, 0.19, X, 0, i * 0.17, 0, 9, 0.055 - i * 0.003) }]])
nat('plant_bushLarge', 0.187, 0.193, 0.168, [['grass', '#81be69', crown([[0, 0.05, 0, 0.12], [-0.09, 0.03, 0.04, 0.09], [0.1, 0.03, 0.03, 0.08], [0.01, 0.05, -0.08, 0.08]])]])
nat('plant_bushDetailed', 0.301, 0.31, 0.301, [['grass', '#81be69', crown([[0, 0.12, 0, 0.18], [-0.16, 0.07, 0.07, 0.13], [0.16, 0.07, 0.05, 0.12], [0.03, 0.08, -0.15, 0.13], [-0.03, 0.08, 0.15, 0.11]])]])
nat('grass_large', 0.204, 0.204, 0.204, [['grass', '#81be69', (m) => { for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.04 + (i % 3) * 0.05; m.cone(0.028, 0.14 + (i % 3) * 0.04, X, Math.cos(a) * r, -0.05, Math.sin(a) * r, 5) } }]])
for (const [name, top, mat, color] of [['flower_redA', 0.242, 'colorRed', '#d45c76'], ['flower_yellowA', 0.142, 'colorYellow', '#f2cb4c'], ['flower_purpleA', 0.192, 'colorPurple', '#a282c9']])
  plant(`nature/${name}`, [-0.105, -0.05, -0.091], [0.055, top, 0.091], [['grass', '#81be69', (m) => { for (const [x, z] of [[-0.06, 0.04], [0.01, -0.04], [0.02, 0.05]]) m.cyl(0.008, top - 0.02, X, x, -0.05, z, 6).ball(0.022, X, x + 0.012, -0.02, z, 1.4, 0.5, 0.8) }], [mat, color, (m) => { for (const [x, z] of [[-0.06, 0.04], [0.01, -0.04], [0.02, 0.05]]) for (let i = 0; i < 5; i++) m.ball(0.022, X, x + Math.cos(i * 1.256) * 0.022, top - 0.045, z + Math.sin(i * 1.256) * 0.022, 1, 0.6, 1) }]])
const shrooms = [[-0.06, 0.02, 0.07], [0.05, -0.04, 0.055], [0.07, 0.07, 0.04]]
plant('nature/mushroom_redGroup', [-0.136, -0.05, -0.112], [0.133, 0.2, 0.142], [['_defaultMat', '#f3ecd9', (m) => { for (const [x, z, r] of shrooms) m.cyl(r * 0.4, r * 2, X, x, -0.05, z, 8, r * 0.3) }], ['colorRed', '#cd584d', (m) => { for (const [x, z, r] of shrooms) m.dome(r, X, x, -0.05 + r * 1.8, z, 0.85) }]])
const rock = (list) => (m) => { for (const [x, y, z, r, sy = 0.75] of list) m.leaf(r, X, x, y, z, sy) }
nat('rock_largeA', 0.392, 0.21, 0.508, [['dirt', '#a8a49a', rock([[0, 0.04, 0, 0.32, 0.6], [0.1, 0.02, 0.28, 0.22, 0.65], [-0.15, 0.01, -0.3, 0.2, 0.6]])], ['grass', '#81be69', crown([[-0.04, 0.19, 0, 0.1, 0.3], [0.12, 0.13, 0.26, 0.07, 0.3]])]])
nat('stump_old', 0.178, 0.217, 0.185, [['woodBark', '#8a5a34', (m) => { m.cyl(0.14, 0.24, X, 0, -0.05, 0, 11, 0.11).cyl(0.085, 0.02, X, 0, 0.19, 0, 11); for (let i = 0; i < 4; i++) m.ball(0.06, X, Math.cos(i * 1.57) * 0.12, -0.03, Math.sin(i * 1.57) * 0.12, 1.2, 0.6, 1.2) }]])
nat('log_stackLarge', 0.325, 0.296, 0.355, [['woodBark', '#8a5a34', (m) => { for (const [x, y] of [[-0.18, 0.04], [0, 0.04], [0.18, 0.04], [-0.09, 0.19], [0.09, 0.19]]) m.add(new THREE.CylinderGeometry(0.09, 0.09, 0.66, 12).rotateX(Math.PI / 2), X, x, y, 0) }], ['woodInner', '#dbbc8e', (m) => { for (const [x, y] of [[-0.18, 0.04], [0, 0.04], [0.18, 0.04], [-0.09, 0.19], [0.09, 0.19]]) for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.066, 0.066, 0.02, 12).rotateX(Math.PI / 2), X, x, y, s * 0.335) }], ['woodDark', '#6b4a30', (m) => { for (const z of [-0.2, 0.2]) m.box(0.62, 0.02, 0.05, X, 0, -0.05, z) }]])
const wood = (h) => (m) => m.cyl(0.09, h, X, 0, 0, 0, 9, 0.055)
plant('forest/tree', [-0.464, 0, -0.441], [0.464, 1.684, 0.441], [['bark', '#8a5a34', wood(0.5)], ['pine', '#5c9846', cones([[0.3, 0.46, 0.6], [0.62, 0.37, 0.58], [0.95, 0.28, 0.55], [1.25, 0.19, 0.44]])]])
plant('forest/tree-high', [-0.464, 0, -0.441], [0.464, 2.284, 0.441], [['bark', '#8a5a34', wood(0.7)], ['pine', '#497f3a', cones([[0.45, 0.46, 0.7], [0.85, 0.39, 0.66], [1.22, 0.31, 0.62], [1.57, 0.24, 0.55], [1.9, 0.16, 0.4]])]])
plant('forest/rocks-low', [-0.5, 0, -0.5], [0.5, 0.523, 0.5], [['rock', '#aaa69c', rock([[-0.08, 0.2, -0.05, 0.34, 0.8], [0.27, 0.12, 0.2, 0.22], [-0.28, 0.08, 0.27, 0.16], [0.2, 0.07, -0.3, 0.14]])]])
plant('forest/stones', [-0.455, 0, -0.402], [0.449, 0.454, 0.45], [['rock', '#aaa69c', rock([[-0.12, 0.15, -0.05, 0.25, 0.85], [0.2, 0.1, 0.12, 0.18], [0.02, 0.06, 0.28, 0.12]])]])

// ---- The building site ----
const YELLOW = '#e8b33b'
const site = (name, min, max, draw) => solid(`construction/${name}`, min, max, draw)
const wheel = (m, r, x, z, w = 0.5) => m.add(new THREE.CylinderGeometry(r, r, w, 20), DARK, x, r, z, 0, Math.PI / 2).add(new THREE.CylinderGeometry(r * 0.45, r * 0.45, w + 0.04, 14), METAL, x, r, z, 0, Math.PI / 2)
const cab = (m, w, y, z, color = YELLOW) => m.box(w, 1.4, 1.5, color, 0, y, z).box(w + 0.04, 0.6, 1.2, PANE, 0, y + 0.6, z + 0.05).box(w * 0.8, 0.6, 0.04, PANE, 0, y + 0.6, z + 0.76).box(w + 0.15, 0.18, 1.7, WHITE, 0, y + 1.4, z)
site('barrel', [-0.5, 0, -0.5], [0.5, 1.2, 0.5], (m) => { m.cyl(0.46, 1.2, '#4e71a1'); for (const y of [0.08, 0.55, 1.05]) m.cyl(0.5, 0.09, METAL, 0, y, 0, 20) })
site('boxes', [-0.584, 0, -0.998], [0.584, 1.038, 0.998], (m) => { for (const [x, y, z, s] of [[0, 0, -0.5, 0.9], [0, 0, 0.5, 0.95], [0.05, 0.9, -0.2, 0.7]]) m.box(s, s * 0.9, s, '#c38f54', x, y, z).box(s + 0.02, s * 0.12, s + 0.02, '#8a5a34', x, y + s * 0.39, z) })
site('planks', [-0.75, 0, -2.325], [0.75, 0.6, 2.325], (m) => { for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) m.box(0.34, 0.16, 4.6 - ((x + y) % 2) * 0.2, (x + y) % 2 ? '#dbbc8e' : '#cca06c', -0.55 + x * 0.37, y * 0.19, 0); for (const z of [-1.4, 1.4]) m.box(1.5, 0.6, 0.12, DARK, 0, 0, z) })
site('toilet', [-0.63, 0, -0.63], [0.63, 2.396, 0.63], (m) => m.box(1.2, 2.15, 1.2, '#4e89b1').box(1.26, 0.2, 1.26, WHITE, 0, 2.15, 0).box(0.75, 1.7, 0.05, '#97bcd6', 0, 0.12, 0.61).ball(0.07, DARK, 0.25, 1.05, 0.65))
site('office', [-1.5, 0, -3.5], [1.5, 2.6, 3.5], (m) => { m.box(2.9, 2.35, 6.9, '#72ad5d').box(3.0, 0.22, 7.0, WHITE, 0, 2.35, 0); for (const z of [-2.2, -0.6, 2.2]) for (const s of [-1, 1]) m.box(0.06, 0.9, 1.0, WHITE, s * 1.46, 0.9, z).box(0.1, 0.75, 0.85, PANE, s * 1.46, 0.97, z); m.box(0.08, 1.7, 0.9, '#8a5a34', 1.47, 0.05, 0.9) })
site('mixer', [-1.565, 0, -3.591], [1.565, 3.815, 3.591], (m) => {
  m.box(2.4, 0.4, 6.8, DARK, 0, 0.75, 0); for (const z of [-2.4, -1.2, 2.4]) for (const s of [-1, 1]) wheel(m, 0.65, s * 1.2, z)
  cab(m, 2.6, 1.1, 2.4, '#72ad5d')
  m.add(new THREE.CylinderGeometry(0.75, 1.3, 1.8, 24), WHITE, 0, 2.15, 0.15, 0, 0, 0).add(new THREE.CylinderGeometry(1.3, 0.6, 2.0, 24).rotateX(Math.PI / 2), RED, 0, 2.3, -1.0, 0.25).add(new THREE.CylinderGeometry(0.75, 1.3, 1.4, 24).rotateX(Math.PI / 2), WHITE, 0, 2.15, 0.6, 0.25).add(new THREE.ConeGeometry(0.55, 0.9, 16), METAL, 0, 2.3, -2.7, -2.2)
})
site('dump-truck', [-2.995, -0.708, -4.968], [3.021, 4.486, 5.511], (m) => {
  m.box(3.6, 0.7, 9.2, DARK, 0, 1.0, 0.2); for (const z of [-3.2, -1.2, 3.6]) for (const s of [-1, 1]) wheel(m, 1.2, s * 2.3, z, 1.1)
  cab(m, 4.6, 1.6, 3.8)
  m.box(5.0, 0.4, 5.6, YELLOW, 0, 2.1, -1.9); for (const s of [-1, 1]) m.box(0.4, 1.9, 5.6, YELLOW, s * 2.4, 2.4, -1.9); for (const z of [-4.6, 0.8]) m.box(5.0, 1.9, 0.4, '#d69d2a', 0, 2.4, z)
  for (let i = 0; i < 12; i++) m.leaf(1.0, i % 2 ? '#8a6a48' : '#76593c', ((i % 3) - 1) * 1.3, 2.9 + (i % 4 === 1 ? 0.7 : 0), -3.9 + Math.floor(i / 3) * 1.3)
})
site('bulldozer', [-14.163, 1.833, -9.765], [17.407, 21.961, 10.239], (m) => {
  // (Blade toward +x, as the old model had it.)
  for (const s of [-1, 1]) { m.box(20, 5.5, 4, DARK, -2, 0, s * 7); for (let x = -10; x <= 6; x += 4) m.add(new THREE.CylinderGeometry(2.1, 2.1, 0.6, 18).rotateX(Math.PI / 2), METAL, x, 2.75, s * 9) }
  m.box(18, 5, 10, YELLOW, -2, 4, 0).box(8, 7, 9, YELLOW, -6, 9, 0).box(8.2, 3.6, 7.6, PANE, -6, 11, 0).box(9.5, 1, 10.5, WHITE, -6, 16, 0).cyl(0.9, 6, DARK, 3, 9, 2, 14)
  for (const s of [-1, 1]) m.box(10, 1.4, 1.2, DARK, 8, 4, s * 9.3)
  m.box(2.5, 9, 20, '#d69d2a', 14.5, 0, 0).box(3, 1, 20.4, METAL, 14.7, 0, 0)
})
site('crane', [-12.236, 0, -20.803], [12.236, 54.076, 20.803], (m) => {
  // (A tower crane, its jib along z.)
  m.box(12, 2.5, 12, '#a39d95'); const H = 46
  for (const x of [-2, 2]) for (const z of [-2, 2]) m.box(0.8, H, 0.8, YELLOW, x, 2, z)
  for (let y = 3; y < H; y += 5) for (const s of [-1, 1]) { m.box(4.8, 0.5, 0.5, YELLOW, 0, y, s * 2).box(0.5, 0.5, 4.8, YELLOW, s * 2, y, 0); m.add(new THREE.BoxGeometry(0.4, 6.4, 0.4), '#d69d2a', 0, y + 2.6, s * 2, 0, 0, 0.67) }
  cab(m, 4, H, 2.8)
  for (const x of [-1.2, 1.2]) m.box(0.6, 0.6, 32, YELLOW, x, H + 2, 5); m.box(0.6, 0.6, 32, YELLOW, 0, H + 4.2, 5)
  for (let z = -9; z <= 20; z += 3) for (const x of [-1.2, 1.2]) m.add(new THREE.BoxGeometry(0.3, 3, 0.3), YELLOW, x / 2, H + 3.3, z, 0, 0, x > 0 ? 0.55 : -0.55)
  m.box(5, 4, 5, '#a39d95', 0, H - 1, -11).box(1.6, 1, 1.6, DARK, 0, H + 1, 17).cyl(0.12, 14, DARK, 0, H - 13, 17, 8).box(1.6, 0.6, 0.6, RED, 0, H - 13.6, 17)
})

// ---- A chicken (0.2 tall in game: modelled 190 tall, facing -x, as before) ----
solid('farm/chicken', [-87.197, 1.292, -51.715], [80.109, 190.312, 51.715], (m) => {
  m.ball(55, WHITE, 12, 70, 0, 1.15, 0.95, 0.9).ball(40, WHITE, -32, 125, 0).ball(26, '#f1f1ee', 62, 100, 0, 0.8, 1.2, 0.7)
  for (const s of [-1, 1]) m.ball(30, '#ecebe6', 18, 75, s * 45, 1.2, 0.8, 0.35).ball(8, DARK, -55, 138, s * 30).cyl(5, 28, '#d59e43', 8, 4, s * 20, 10).box(30, 6, 14, '#d59e43', -2, 0, s * 20)
  m.add(new THREE.ConeGeometry(13, 32, 12), '#d59e43', -77, 122, 0, 0, 0, Math.PI / 2)
  for (const [x, y] of [[-45, 166], [-31, 172], [-17, 164]]) m.ball(12, '#cd554d', x, y, 0, 1, 1.2, 0.6)
  m.ball(9, '#cd554d', -65, 103, 0, 0.8, 1.4, 0.8)
})

// ---- Yard machines (their fronts toward +z) ----
const poly = (name, min, max, draw) => solid(`polyfork/${name}`, min, max, draw)
const treads = (m, x, len, h) => { for (const s of [-1, 1]) { m.box(0.35, h, len, DARK, s * x, 0, 0); for (let z = -len / 2 + h / 2; z <= len / 2; z += h) m.add(new THREE.CylinderGeometry(h * 0.32, h * 0.32, 0.38, 14), METAL, s * x, h / 2, z, 0, Math.PI / 2) } }
const bucket = (m, w, y, z, color = DARK) => m.add(new THREE.CylinderGeometry(0.55, 0.55, w, 16, 1, false, 0, Math.PI), color, 0, y, z, 0, Math.PI / 2)
const load = (m, w, y, z0, z1) => { let i = 0; for (let z = z0; z <= z1; z += 0.5) for (const x of [-w / 3, 0, w / 3]) m.leaf(0.45, i++ % 2 ? '#8a6a48' : '#76593c', x, y + (x ? 0 : 0.2), z) }
const arm = (m, x, y0, z0, y1, z1, t = 0.3, color = YELLOW) => m.add(new THREE.BoxGeometry(t, t, Math.hypot(y1 - y0, z1 - z0)), color, x, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, -Math.atan2(y1 - y0, z1 - z0))
poly('articulated-dump-truck', [-1.54, 0, -4.84], [1.54, 5.68, 4.94], (m) => {
  m.box(1.8, 0.5, 8.4, DARK, 0, 1.0, 0); for (const z of [-3.4, -1.3, 3.0]) for (const s of [-1, 1]) wheel(m, 1.05, s * 1.3, z, 0.8)
  cab(m, 2.4, 1.6, 2.6); m.box(2.2, 0.9, 1.3, YELLOW, 0, 1.6, 4.1)
  m.box(2.9, 0.3, 5, YELLOW, 0, 1.9, -1.9); for (const s of [-1, 1]) m.box(0.25, 1.5, 5, YELLOW, s * 1.35, 2.1, -1.9); for (const z of [-4.3, 0.5]) m.box(2.9, 1.5, 0.25, '#d69d2a', 0, 2.1, z); load(m, 2.4, 3.2, -3.6, -0.2)
})
poly('rigid-site-dumper', [-1, 0, -1.96], [1, 2.92, 1.96], (m) => {
  m.box(1.3, 0.45, 3.4, DARK, 0, 0.55, 0); for (const z of [-1.2, 1.2]) for (const s of [-1, 1]) wheel(m, 0.65, s * 0.75, z)
  m.box(1.8, 1.0, 1.7, YELLOW, 0, 1.1, 1.0); load(m, 1.5, 2.1, 0.4, 1.6); m.box(0.9, 0.5, 0.9, DARK, 0, 1.1, -1.0)
  for (const s of [-1, 1]) m.box(0.1, 1.8, 0.1, DARK, s * 0.6, 1.1, -1.5); m.box(1.5, 0.15, 1.1, YELLOW, 0, 2.85, -1.2)
})
poly('concrete-mixer-truck', [-1.37, 0, -4.16], [1.37, 4.53, 4.44], (m) => {
  m.box(2, 0.4, 8, DARK, 0, 0.8, 0); for (const z of [-2.9, -1.5, 3.0]) for (const s of [-1, 1]) wheel(m, 0.75, s * 1.1, z, 0.55)
  cab(m, 2.4, 1.2, 3.2, '#d25b55')
  m.add(new THREE.CylinderGeometry(1.3, 0.7, 2.4, 24).rotateX(Math.PI / 2), WHITE, 0, 2.6, -1.4, 0, 0, 0.22).add(new THREE.CylinderGeometry(0.75, 1.3, 1.8, 24).rotateX(Math.PI / 2), '#d25b55', 0, 3.05, 0.6, 0, 0, 0.22).add(new THREE.ConeGeometry(0.6, 1, 16), METAL, 0, 2.7, -3.4, 0, 0, -2.2)
})
poly('flatbed-delivery-lorry', [-1.5, 0, -3.75], [1.5, 3.07, 3.75], (m) => {
  m.box(2, 0.35, 7, DARK, 0, 0.7, 0); for (const z of [-2.4, 2.5]) for (const s of [-1, 1]) wheel(m, 0.7, s * 1.2, z, 0.55)
  cab(m, 2.6, 1.05, 2.7, '#618fbe'); m.box(2.8, 0.25, 4.9, '#8a5a34', 0, 1.1, -1.2)
  for (const [z, c] of [[-2.8, '#c38f54'], [-1.4, '#d0a772'], [0.1, '#c38f54']]) m.box(1.6, 0.8, 1.1, c, 0, 1.35, z).box(1.62, 0.12, 1.12, '#8a5a34', 0, 1.7, z)
})
poly('backhoe-loader', [-1.21, 0, -4.5], [1.21, 3.13, 3.28], (m) => {
  m.box(1.5, 0.6, 3.6, YELLOW, 0, 0.8, 0); for (const s of [-1, 1]) { wheel(m, 0.95, s * 0.95, -0.9, 0.5); wheel(m, 0.55, s * 0.9, 1.4, 0.4) }
  cab(m, 1.5, 1.4, -0.5); m.box(1.2, 0.7, 1.4, YELLOW, 0, 1.3, 1.1)
  for (const s of [-1, 1]) arm(m, s * 0.95, 1.5, 0.4, 0.7, 2.6, 0.2); bucket(m, 2.2, 0.6, 2.75, '#d69d2a')
  arm(m, 0, 1.2, -1.8, 2.9, -3.0); arm(m, 0, 2.9, -3.0, 0.8, -4.1); bucket(m, 0.8, 0.6, -4.0)
})
poly('wheeled-loader', [-1.4, 0, -3.56], [1.4, 3.23, 3.56], (m) => {
  m.box(1.6, 0.8, 4.2, YELLOW, 0, 0.9, -0.5); for (const z of [-1.7, 0.9]) for (const s of [-1, 1]) wheel(m, 0.9, s * 1.05, z, 0.6)
  cab(m, 1.6, 1.7, -0.6); for (const s of [-1, 1]) arm(m, s * 0.7, 1.9, 0.6, 0.8, 2.6, 0.25); bucket(m, 2.7, 0.6, 2.85, '#d69d2a')
})
poly('mini-excavator', [-0.5, 0, -0.3], [0.5, 2.3, 2.16], (m) => {
  treads(m, 0.33, 1.1, 0.3); m.box(0.9, 0.4, 0.8, YELLOW, 0, 0.3, -0.05).box(0.45, 0.6, 0.45, PANE, -0.18, 0.7, -0.05).box(0.55, 0.08, 0.55, WHITE, -0.18, 1.3, -0.05)
  arm(m, 0.25, 0.6, 0.3, 2.2, 1.1, 0.16); arm(m, 0.25, 2.2, 1.1, 0.6, 1.9, 0.14); m.add(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 14, 1, false, 0, Math.PI), DARK, 0.25, 0.45, 1.93, 0, Math.PI / 2)
})
poly('tandem-road-roller', [-1.22, 0, -1.95], [1.22, 3.09, 1.92], (m) => {
  for (const z of [-1.1, 1.1]) m.add(new THREE.CylinderGeometry(0.8, 0.8, 2.3, 24), METAL, 0, 0.8, z, 0, Math.PI / 2).add(new THREE.CylinderGeometry(0.3, 0.3, 2.42, 16), YELLOW, 0, 0.8, z, 0, Math.PI / 2)
  m.box(1.9, 0.6, 2.2, YELLOW, 0, 1.45, 0); for (const x of [-0.7, 0.7]) for (const z of [-0.5, 0.5]) m.box(0.1, 1.0, 0.1, DARK, x, 2.0, z); m.box(1.8, 0.16, 1.4, WHITE, 0, 2.95, 0); m.box(0.6, 0.5, 0.4, DARK, 0, 2.05, -0.2)
})
poly('material-pallet', [-0.6, 0, -0.5], [0.6, 1.09, 0.5], (m) => {
  m.box(1.2, 0.14, 1.0, '#8a5a34'); for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) m.box(0.34, 0.2, 0.9, (x + y) % 2 ? '#cb6f57' : '#bd5841', -0.37 + x * 0.37, 0.16 + y * 0.23, 0)
})
poly('scaffold-bay', [-2, 0, -0.71], [2, 3.1, 0.71], (m) => {
  for (const x of [-1.95, 0, 1.95]) for (const z of [-0.65, 0.65]) m.cyl(0.06, 3.1, METAL, x, 0, z, 10)
  for (const y of [1.2, 2.4]) { m.box(4, 0.12, 1.42, '#d0a772', 0, y, 0); m.box(4, 0.07, 0.07, '#d25b55', 0, y + 0.55, 0.65) }
  for (const x of [-0.95, 0.95]) m.add(new THREE.BoxGeometry(2.2, 0.07, 0.07), METAL, x, 0.6, 0.65, 0, 0.5)
})
poly('site-lighting-tower', [-1, 0, -1.75], [1, 9, 1.75], (m) => {
  m.box(1.5, 1.0, 2.6, YELLOW, 0, 0.6, 0); for (const s of [-1, 1]) wheel(m, 0.55, s * 0.82, 0, 0.3); m.cyl(0.14, 7, METAL, 0, 1.6, 0, 12).box(1.9, 0.15, 0.15, DARK, 0, 8.5, 0)
  for (const x of [-0.7, -0.23, 0.23, 0.7]) m.box(0.4, 0.35, 0.3, WHITE, x, 8.65, 0.05); m.box(0.2, 0.2, 1.6, DARK, 0, 0.7, -1.6)
})
poly('spoil-heap', [-1.74, 0, -1.43], [1.63, 1.75, 1.77], (m) => {
  for (const [x, y, z, r, c] of [[0, 0.5, 0, 1.2, '#8a6a48'], [-0.8, 0.2, 0.4, 0.8, '#76593c'], [0.8, 0.2, -0.3, 0.75, '#9a7750'], [0.4, 0.1, 0.9, 0.6, '#76593c'], [-0.1, 1.2, -0.1, 0.55, '#9a7750']]) m.leaf(r, c, x, y, z, 0.75)
})
