// The highway's semi trucks, the farm tractor and the small road props, in
// the same round glossy toy style as the cars (cars.js). Same names, sizes
// and part names as the models they replace.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Model, WHITE, DARK, GOLD, shade } from './kit.js'

export const heavy = {}
const TYRE = '#2b2b30', HUB = '#d9dee3', CHROME = '#c9ced4', PANE = '#3d6f9e'
const shiny = (group, rough = 0.22) => { for (const c of group.children) if (c.material) c.material.roughness = rough; return group }
const round = (m, w, h, d, color, x, y, z, r = 0.25) => m.add(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * r), color, x, y + h / 2, z)
// A wheel with its axle along z (the semis face +x).
function tyre(m, x, y, z, r, w) {
  m.add(new THREE.CylinderGeometry(r, r, w, 16), TYRE, x, y, z, 0, 0, Math.PI / 2)
  m.add(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.006, 12), HUB, x, y, z, 0, 0, Math.PI / 2)
}
const axles = (m, xs) => { for (const x of xs) for (const s of [-1, 1]) tyre(m, x, 0.068, s * 0.076, 0.038, 0.034) }
function semi(name, min, max, draw) {
  heavy[`hearthvale/semi.${name}`] = () => ({
    build() {
      const m = new Model()
      draw(m)
      const group = m.build(), geos = group.children.map((c) => c.geometry), box = new THREE.Box3()
      for (const g of geos) { g.computeBoundingBox(); box.union(g.boundingBox) }
      const size = box.getSize(new THREE.Vector3())
      for (const g of geos) {
        g.translate(-box.min.x, -box.min.y, -box.min.z)
        g.scale((max[0] - min[0]) / size.x, (max[1] - min[1]) / size.y, (max[2] - min[2]) / size.z)
        g.translate(...min)
      }
      group.children[0].name = 'model'
      return shiny(group)
    },
  })
}
const tractorBox = [[-0.16, 0.03, -0.111], [0.284, 0.34, 0.111]]
;['#e0483a', '#3f8fe0', '#4fa35a', '#ffb52e'].forEach((color, i) => semi(`tractor-${i}`, ...tractorBox, (m) => {
  round(m, 0.42, 0.035, 0.12, DARK, 0.05, 0.08, 0)
  axles(m, [-0.1, -0.015, 0.2])
  round(m, 0.14, 0.1, 0.17, color, 0.2, 0.09, 0, 0.45)
  round(m, 0.13, 0.17, 0.2, color, 0.095, 0.09, 0, 0.35)
  round(m, 0.11, 0.2, 0.2, color, -0.005, 0.09, 0, 0.3)
  m.ball(0.075, PANE, 0.14, 0.215, 0, 0.45, 0.55, 1.15)
  for (const s of [-1, 1]) {
    m.ball(0.04, PANE, 0.095, 0.215, s * 0.095, 1.1, 0.8, 0.25).ball(0.018, '#fff6c8', 0.266, 0.14, s * 0.055, 0.7, 1, 1)
    m.cyl(0.012, 0.23, CHROME, 0.045, 0.1, s * 0.097, 8).add(new THREE.CapsuleGeometry(0.024, 0.05, 3, 8).rotateZ(Math.PI / 2), CHROME, 0.06, 0.085, s * 0.095)
    m.add(new THREE.TorusGeometry(0.046, 0.013, 6, 12, Math.PI), DARK, 0.2, 0.068, s * 0.082)
  }
  m.add(new THREE.CapsuleGeometry(0.018, 0.15, 3, 8).rotateX(Math.PI / 2), CHROME, 0.268, 0.075, 0)
}))
function trailer(name, max, draw, min = [-0.135, 0.03, -0.096]) {
  semi(`trailer-${name}`, min, max, (m) => {
    round(m, 0.68, 0.03, 0.12, DARK, 0.22, 0.09, 0)
    axles(m, [-0.045, 0.045])
    for (const s of [-1, 1]) m.cyl(0.008, 0.07, DARK, 0.36, 0.03, s * 0.05, 6).ball(0.012, '#ff4a3d', -0.13, 0.09, s * 0.07)
    draw(m)
  })
}
const box = (color, h, ribs) => (m) => {
  round(m, 0.68, h - 0.12, 0.19, color, 0.22, 0.12, 0, 0.2)
  if (ribs) for (let k = 0; k < 9; k++) for (const s of [-1, 1]) round(m, 0.016, h - 0.16, 0.012, shade(color, 0.8), -0.07 + k * 0.072, 0.14, s * 0.093)
  else for (const s of [-1, 1]) round(m, 0.6, 0.03, 0.006, '#e0483a', 0.22, 0.17, s * 0.095)
}
trailer('box', [0.56, 0.297, 0.096], box('#f6f3ea', 0.297))
trailer('container-red', [0.56, 0.275, 0.096], box('#d8432f', 0.275, true))
trailer('container-blue', [0.56, 0.275, 0.096], box('#3f6fb0', 0.275, true))
trailer('logs', [0.56, 0.275, 0.096], (m) => {
  for (const [z, y] of [[-0.05, 0.15], [0.05, 0.15], [0, 0.22]]) { m.add(new THREE.CylinderGeometry(0.042, 0.042, 0.66, 12).rotateZ(Math.PI / 2), '#8a5a34', 0.22, y, z); for (const x of [-0.112, 0.552]) m.ball(0.034, '#e3bd86', x, y, z, 0.3, 1, 1) }
  for (const x of [-0.06, 0.5]) for (const s of [-1, 1]) round(m, 0.02, 0.15, 0.018, DARK, x, 0.12, s * 0.09)
})
trailer('pipes', [0.56, 0.295, 0.096], (m) => {
  for (const [z, y] of [[-0.055, 0.15], [0.055, 0.15], [0, 0.245]]) { m.add(new THREE.CylinderGeometry(0.045, 0.045, 0.64, 14).rotateZ(Math.PI / 2), '#4f9c56', 0.22, y, z); for (const x of [-0.1, 0.54]) m.ball(0.032, DARK, x, y, z, 0.25, 1, 1) }
})
trailer('tanker', [0.56, 0.287, 0.096], (m) => {
  m.add(new THREE.CapsuleGeometry(0.092, 0.5, 6, 16).rotateZ(Math.PI / 2), '#eef1f4', 0.21, 0.195, 0)
  for (const x of [0.05, 0.37]) m.add(new THREE.TorusGeometry(0.093, 0.009, 6, 20), '#e0483a', x, 0.195, 0, Math.PI / 2)
  m.cyl(0.03, 0.02, CHROME, 0.21, 0.27, 0, 12)
}, [-0.158, 0.03, -0.096])

// ---- The farm tractor (faces +z; its wheels turn, so each is its own mesh) ----
heavy['cars/tractor-shovel'] = () => ({
  build() {
    const root = new THREE.Group(), tractor = new THREE.Group()
    tractor.name = 'tractor-shovel'
    root.add(tractor)
    const part = (name, m, x = 0, y = 0, z = 0) => {
      const mesh = shiny(m.build()).children[0]
      mesh.name = name
      mesh.position.set(x, y, z)
      tractor.add(mesh)
    }
    for (const [name, x, y, z, r, w] of [['wheel-back-left', 0.659, 0.4376, -0.686, 0.4376, 0.342], ['wheel-back-right', -0.659, 0.4376, -0.686, 0.4376, 0.342], ['wheel-front-left', 0.538, 0.2693, 0.412, 0.2693, 0.247], ['wheel-front-right', -0.538, 0.2693, 0.412, 0.2693, 0.247]]) {
      const m = new Model(), turn = (g, color) => m.add(g.rotateZ(Math.PI / 2), color)
      turn(new THREE.CylinderGeometry(r, r, w * 0.72, 24), TYRE)
      for (const s of [-1, 1]) m.add(new THREE.TorusGeometry(r - w * 0.14, w * 0.14, 8, 24).rotateY(Math.PI / 2), TYRE, s * w * 0.36)
      turn(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w, 18), GOLD)
      turn(new THREE.CylinderGeometry(r * 0.16, r * 0.16, w * 1.01, 10), DARK)
      part(name, m, x, y, z)
    }
    const G = '#4fa83f', body = new Model()
    round(body, 0.7, 0.26, 2.0, DARK, 0, 0.3, -0.1)
    round(body, 0.7, 0.52, 1.0, G, 0, 0.48, 0.2, 0.42)
    round(body, 1.0, 0.3, 0.9, G, 0, 0.6, -0.66, 0.35)
    round(body, 0.86, 0.62, 0.74, PANE, 0, 0.82, -0.62, 0.3)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) body.cyl(0.035, 0.6, G, sx * 0.4, 0.82, -0.62 + sz * 0.34, 8)
    round(body, 1.02, 0.14, 0.92, '#ffd23f', 0, 1.4, -0.62, 0.45)
    body.cyl(0.05, 0.55, CHROME, 0.22, 0.95, 0.36, 10).cyl(0.07, 0.06, DARK, 0.22, 1.45, 0.36, 10)
    for (const s of [-1, 1]) {
      body.ball(0.085, '#fff6c8', s * 0.2, 0.82, 0.69, 1, 1, 0.5)
      body.add(new THREE.TorusGeometry(0.5, 0.07, 8, 20, Math.PI), G, s * 0.66, 0.44, -0.686, Math.PI / 2)
    }
    part('body', body)
    const shovel = new Model()
    shovel.add(new THREE.CylinderGeometry(0.3, 0.3, 1.31, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2), '#ffd23f', 0, 0, 0.04)
    for (const s of [-1, 1]) shovel.box(0.08, 0.08, 0.4, DARK, s * 0.4, -0.04, -0.2)
    part('shovel', shovel, 0, 0.32, 0.9)
    return root
  },
})
const prop = (name, draw) => (heavy[`cars/${name}`] = () => ({ build: () => { const m = new Model(); draw(m); const g = shiny(m.build(), 0.3); g.children[0].name = name; return g } }))
prop('cone', (m) => { round(m, 0.476, 0.08, 0.476, '#ff7a2e', 0, 0, 0, 0.4); m.cyl(0.17, 0.515, '#ff7a2e', 0, 0.07, 0, 20, 0.04).cyl(0.128, 0.13, WHITE, 0, 0.21, 0, 20, 0.098).ball(0.04, '#ff7a2e', 0, 0.555, 0) })
prop('box', (m) => { round(m, 0.714, 0.715, 0.714, '#d29a55', 0, 0, 0, 0.14); round(m, 0.72, 0.72, 0.14, '#9a6a38', 0, -0.002, 0, 0.14) })
