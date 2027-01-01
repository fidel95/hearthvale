// Chunky cartoon cars. Same names and sizes as the kit's cars they replace,
// facing +z, standing on y = 0.
import * as THREE from 'three'
import { Model, WHITE, DARK, GOLD, shade } from './kit.js'

const PANE = '#496f92', TYRE = '#524d47', HUB = '#e3e1df', BUMPER = '#d6d3cf'
export const cars = {}

// A side outline (z along the car, y up), smoothed through its points and
// pushed out to `width` with fat rounded edges, like a toy.
function slab(m, pts, width, color, bevel = 0.28, sharp = 0.22) {
  const v = pts.map(([z, y]) => new THREE.Vector2(z, y)), s = new THREE.Shape()
  // Round every corner off.
  v.forEach((p, i) => {
    const prev = v[(i + v.length - 1) % v.length], next = v[(i + 1) % v.length]
    const from = p.clone().lerp(prev, Math.min(0.48, sharp / p.distanceTo(prev)))
    const to = p.clone().lerp(next, Math.min(0.48, sharp / p.distanceTo(next)))
    if (i) s.lineTo(from.x, from.y)
    else s.moveTo(from.x, from.y)
    s.quadraticCurveTo(p.x, p.y, to.x, to.y)
  })
  const r = Math.min(bevel, width / 2 - 0.02)
  const ys = pts.map((p) => p[1]), inset = Math.min(r * 0.7, (Math.max(...ys) - Math.min(...ys)) * 0.22)
  const g = new THREE.ExtrudeGeometry(s, { depth: width - r * 2, bevelEnabled: true, bevelSize: inset, bevelThickness: r, bevelOffset: -inset, bevelSegments: 4, curveSegments: 4 })
  g.translate(0, 0, -(width - r * 2) / 2)
  m.add(g, color, 0, 0, 0, -Math.PI / 2)
}
function wheels(m, w, zs, r = 0.37) {
  for (const z of zs) for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.1)
    // A fat round tyre, a shiny hubcap, and a mudguard arched over it.
    m.add(new THREE.TorusGeometry(r - 0.12, 0.12, 8, 18), TYRE, x, r, z, Math.PI / 2)
    m.add(new THREE.CylinderGeometry(r - 0.13, r - 0.13, 0.18, 14), HUB, x, r, z, 0, Math.PI / 2)
    m.ball(0.08, '#ffffff', x + s * 0.09, r, z, 0.6, 1, 1)
    m.add(new THREE.TorusGeometry(r + 0.04, 0.075, 6, 12, Math.PI), DARK, x - s * 0.01, r, z, Math.PI / 2)
  }
}
function trim(m, w, front, back, y = 0.45) {
  for (const z of [front - 0.08, back + 0.08]) m.add(new THREE.CapsuleGeometry(0.1, w - 0.36, 3, 8).rotateZ(Math.PI / 2), BUMPER, 0, y - 0.12, z)
  for (const s of [-1, 1]) {
    // Big round headlamps in chrome rings.
    m.ball(0.16, BUMPER, s * w * 0.29, y + 0.17, front - 0.09, 1, 1, 0.6).ball(0.12, '#fbf3cc', s * w * 0.29, y + 0.17, front - 0.02, 1, 1, 0.55).ball(0.035, '#ffffff', s * w * 0.29 - 0.03, y + 0.21, front + 0.045)
    m.ball(0.1, '#df665d', s * w * 0.31, y + 0.18, back + 0.07, 1, 1, 0.55)
  }
}
// A car: a round body, a bubble of a cabin with windows all round, and a roof.
function car({ w = 1.5, len = 2.55, h = 1.3, color, cab = [-0.75, 0.4], nose = 0.82, roof = color, extra }) {
  const m = new Model(), f = len / 2, b = -len / 2
  const [c0, c1] = cab, mid = (c0 + c1) / 2
  slab(m, [[b, 0.24], [f, 0.24], [f, nose - 0.08], [f - 0.55, nose + 0.08], [b + 0.3, nose + 0.1], [b, nose - 0.08]], w, color, 0.32, 0.34)
  slab(m, [[c0 - 0.2, nose - 0.1], [c1 + 0.38, nose - 0.1], [c1, h - 0.02], [c0, h - 0.02]], w - 0.18, PANE, 0.26, 0.36)
  slab(m, [[c0 - 0.06, h - 0.16], [c1 + 0.1, h - 0.16], [c1 - 0.12, h + 0.03], [c0 + 0.1, h + 0.03]], w - 0.2, roof, 0.22, 0.1)
  // The pillar between the front and back windows.
  for (const s of [-1, 1]) m.add(new THREE.CapsuleGeometry(0.04, h - nose - 0.14, 4, 8), color, s * (w / 2 - 0.1), (nose + h) / 2 - 0.05, mid)
  trim(m, w, f, b)
  wheels(m, w, [f - 0.52, b + 0.5])
  extra?.(m, { w, len, h, f, b, nose })
  return m
}
const add = (name, o) => (cars[name] = () => car(o))
add('sedan', { color: '#cd584d' })
add('sedan-sports', { w: 1.3, color: '#f1b13c', h: 1.05, nose: 0.68, cab: [-0.55, 0.25], extra: (m, c) => { m.box(1.15, 0.06, 0.22, DARK, 0, 0.86, c.b + 0.14); for (const s of [-0.4, 0.4]) m.box(0.06, 0.18, 0.08, DARK, s, 0.7, c.b + 0.14); m.box(0.22, 0.02, 0.6, WHITE, 0, c.nose + 0.01, 0.85) } })
add('hatchback-sports', { w: 1.3, len: 2.7, h: 1.08, color: '#5a8cb5', nose: 0.68, cab: [-1.05, 0.25] })
add('suv', { len: 2.65, color: '#73b15e', cab: [-1.1, 0.4] })
add('suv-luxury', { len: 2.8, color: '#6f5d9d', cab: [-1.15, 0.45], roof: WHITE })
add('taxi', { len: 2.7, color: '#f2cb4c', extra: (m, c) => { m.box(0.5, 0.18, 0.26, WHITE, 0, c.h, -0.2).box(0.52, 0.06, 0.28, DARK, 0, c.h + 0.05, -0.2); for (let i = 0; i < 10; i++) for (const s of [-1, 1]) m.box(0.02, 0.08, 0.1, i % 2 ? DARK : WHITE, s * (c.w / 2), 0.56, -0.5 + i * 0.1) } })
add('police', { len: 3.05, color: '#f7f7f6', roof: '#3d5481', extra: (m, c) => { m.box(0.3, 0.12, 0.2, '#cd584d', -0.18, c.h, -0.2).box(0.3, 0.12, 0.2, '#5583ba', 0.18, c.h, -0.2); for (const s of [-1, 1]) m.box(0.02, 0.22, 1.4, '#3d5481', s * (c.w / 2), 0.46, 0) } })
add('van', { len: 2.7, h: 1.35, color: '#8abece', cab: [-1.15, 0.7], nose: 0.7 })

// Trucks: a cab at the front, and whatever it carries behind.
function truck({ w = 1.5, len = 3.2, color, h = 1.3, zs, load }) {
  const m = new Model(), f = len / 2, b = -len / 2
  m.box(w - 0.3, 0.16, len - 0.1, DARK, 0, 0.27, 0)
  slab(m, [[f - 1.05, 0.3], [f, 0.3], [f, 0.9], [f - 0.3, 1.34], [f - 1.05, 1.34]], w, color, 0.3, 0.32)
  m.add(new THREE.SphereGeometry(1, 16, 10).scale(w * 0.36, 0.2, 0.14), PANE, 0, 1.05, f - 0.14, 0, 0, -0.55)
  for (const s of [-1, 1]) m.ball(0.23, PANE, s * (w / 2 - 0.035), 1.03, f - 0.6, 0.3, 0.8, 1.15)
  trim(m, w, f, b)
  wheels(m, w, zs ?? [f - 0.55, b + 0.5])
  load?.(m, { w, len, h, f, b, front: f - 1.1 })
  return m
}
const lorry = (name, o) => (cars[name] = () => truck(o))
const cargo = (m, c, color, h) => slab(m, [[c.b + 0.05, 0.42], [c.front, 0.42], [c.front, h], [c.b + 0.05, h]], c.w, color, 0.2, 0.2)
lorry('truck', { len: 2.95, color: '#ca704e', load: (m, c) => { const mid = (c.b + c.front) / 2, l = c.front - c.b; m.box(c.w, 0.1, l, '#c29053', 0, 0.45, mid); for (const s of [-1, 1]) m.box(0.08, 0.32, l, '#c29053', s * (c.w / 2 - 0.04), 0.5, mid); m.box(c.w, 0.32, 0.08, '#c29053', 0, 0.5, c.b + 0.04) } })
lorry('delivery', { color: '#467b95', load: (m, c) => { cargo(m, c, '#f6f3ea', 1.65); for (const s of [-1, 1]) m.box(0.02, 0.2, 1.7, '#cd584d', s * (c.w / 2), 0.85, (c.b + c.front) / 2) } })
lorry('delivery-flat', { color: '#467b95', load: (m, c) => { m.box(c.w, 0.12, c.front - c.b, '#8d939d', 0, 0.45, (c.b + c.front) / 2); for (const [z, col] of [[-1.15, '#c29053'], [-0.5, '#b47f43'], [0.1, '#cea16a']]) m.box(0.9, 0.62, 0.55, col, 0, 0.57, z) } })
lorry('ambulance', { color: WHITE, load: (m, c) => { cargo(m, c, WHITE, 1.66); const mid = (c.b + c.front) / 2; for (const s of [-1, 1]) m.box(0.02, 0.14, 0.5, '#cd584d', s * (c.w / 2), 1.0, mid).box(0.02, 0.5, 0.14, '#cd584d', s * (c.w / 2), 0.82, mid).box(0.02, 0.1, 1.9, '#cd584d', s * (c.w / 2), 0.56, mid); m.box(0.3, 0.14, 0.2, '#cd584d', -0.2, 1.66, c.front - 0.15).box(0.3, 0.14, 0.2, '#5583ba', 0.2, 1.66, c.front - 0.15) } })
lorry('firetruck', { len: 3.4, color: '#c6443e', load: (m, c) => { cargo(m, c, '#c6443e', 1.22); const mid = (c.b + c.front) / 2, l = c.front - c.b; for (const s of [-1, 1]) { m.box(0.02, 0.09, l - 0.1, WHITE, s * (c.w / 2), 0.68, mid); for (let z = c.b + 0.35; z < c.front - 0.2; z += 0.55) m.box(0.02, 0.34, 0.42, '#d6d3cf', s * (c.w / 2), 0.8, z); m.box(0.07, 0.07, l + 0.5, '#d6d3cf', s * 0.28, 1.45, mid + 0.25) } for (let z = c.b + 0.1; z < c.front + 0.4; z += 0.24) m.box(0.56, 0.05, 0.06, '#d6d3cf', 0, 1.47, z); for (const z of [c.b + 0.3, c.front - 0.2]) m.box(0.5, 0.26, 0.14, DARK, 0, 1.2, z); m.box(0.5, 0.14, 0.2, GOLD, 0, 1.28, c.f - 0.55) } })
lorry('garbage-truck', { w: 1.6, len: 3.45, color: '#5ca14a', load: (m, c) => { slab(m, [[c.b + 0.35, 0.42], [c.front, 0.42], [c.front, 1.55], [c.b + 0.55, 1.6], [c.b + 0.05, 1.1], [c.b + 0.05, 0.75]], c.w, '#8bc372', 0.14); for (const s of [-1, 1]) for (let z = c.b + 0.7; z < c.front - 0.2; z += 0.4) m.box(0.03, 0.9, 0.07, shade('#8bc372', 0.75), s * (c.w / 2), 0.55, z) } })

// Each car is stretched to exactly the box of the one it replaces, so it
// drives, parks and queues as before. [half width, height, back, front]
const SIZES = {
  sedan: [0.75, 1.3, -1.3, 1.25], 'sedan-sports': [0.65, 1.1, -1.3, 1.25], 'hatchback-sports': [0.65, 1.1, -1.45, 1.4],
  suv: [0.75, 1.3, -1.35, 1.35], 'suv-luxury': [0.75, 1.3, -1.4, 1.45], taxi: [0.75, 1.5, -1.4, 1.35], police: [0.75, 1.3, -1.55, 1.55],
  van: [0.75, 1.35, -1.4, 1.35], truck: [0.75, 1.3, -1.5, 1.45], delivery: [0.75, 1.65, -1.65, 1.6], 'delivery-flat': [0.75, 1.35, -1.65, 1.6],
  ambulance: [0.75, 1.8, -1.65, 1.6], firetruck: [0.75, 1.7, -1.7, 1.7], 'garbage-truck': [0.8, 1.6, -1.7, 1.75],
}
for (const [name, make] of Object.entries(cars)) {
  cars[name] = () => ({
    build() {
      const group = make().build(), mesh = group.children[0]
      mesh.material.roughness = 0.22
      mesh.name = 'body'
      mesh.geometry.computeBoundingBox()
      const { min, max } = mesh.geometry.boundingBox, [hw, h, back, front] = SIZES[name]
      mesh.geometry.translate(-(min.x + max.x) / 2, -min.y, -min.z)
      mesh.geometry.scale((hw * 2) / (max.x - min.x), h / (max.y - min.y), (front - back) / (max.z - min.z))
      mesh.geometry.translate(0, 0, back)
      return group
    },
  })
}
