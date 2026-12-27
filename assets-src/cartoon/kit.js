// Shared parts for Hearthvale's glossy cartoon buildings. Everything is built
// in game units (one tile = 1), centered on its lot, with its front facing +z.
// Each model ends up as two meshes: painted surfaces (vertex colors) and
// window glass (which the game lights up at night).
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

export const WHITE = '#fdfbf3', DARK = '#3d3a3c', GOLD = '#f1c04a', STONE = '#c9c2b2', WOOD = '#8a5a34'
export const GREENS = ['#5aa83a', '#6cbb45', '#4c9636']
const GLASS = '#9cc8e8' // one of the game's window colors: it glows in the evening

export class Model {
  paint = []
  glass = []
  // Put a shape at (x, y, z), turned by ry (and rz, rx first).
  add(geo, color, x = 0, y = 0, z = 0, ry = 0, rz = 0, rx = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.clearGroups()
    g.deleteAttribute('uv')
    if (rx) g.rotateX(rx)
    if (rz) g.rotateZ(rz)
    if (ry) g.rotateY(ry)
    g.translate(x, y, z)
    if (color === GLASS) this.glass.push(g)
    else {
      const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(a, 3))
      this.paint.push(g)
    }
    return this
  }
  // Boxes and cylinders stand ON y, so heights read from the ground up.
  box(w, h, d, color, x = 0, y = 0, z = 0, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, ry) }
  cyl(r, h, color, x = 0, y = 0, z = 0, seg = 16, top = r) { return this.add(new THREE.CylinderGeometry(top, r, h, seg), color, x, y + h / 2, z) }
  cone(r, h, color, x = 0, y = 0, z = 0, seg = 16, ry = 0) { return this.add(new THREE.ConeGeometry(r, h, seg), color, x, y + h / 2, z, ry) }
  ball(r, color, x, y, z, sx = 1, sy = 1, sz = 1) { return this.add(new THREE.SphereGeometry(r, 12, 8).scale(sx, sy, sz), color, x, y, z) }
  dome(r, color, x, y, z, sy = 1) { return this.add(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, sy, 1), color, x, y, z) }
  leaf(r, color, x, y, z, sy = 1) { return this.add(new THREE.SphereGeometry(r, 16, 12).scale(1, sy, 1), color, x, y, z) }
  // A flat outline (points in x, y) pushed out to a depth, centered on z.
  prism(points, depth, color, x = 0, y = 0, z = 0, ry = 0) {
    const s = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)))
    return this.add(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), color, x, y, z, ry)
  }
  // Decorate one wall: fn works with u along the wall and the wall at z = 0.
  wall(side, w, d, cx, cz, fn) {
    const [ry, off] = { front: [0, d / 2], right: [Math.PI / 2, w / 2], back: [Math.PI, d / 2], left: [-Math.PI / 2, w / 2] }[side]
    const cos = Math.cos(ry), sin = Math.sin(ry)
    const at = (u, out) => [cx + u * cos + (off + out) * sin, cz - u * sin + (off + out) * cos]
    fn({
      length: side === 'front' || side === 'back' ? w : d,
      box: (bw, bh, bd, color, u, y, out = 0) => { const [x, z] = at(u, out); this.box(bw, bh, bd, color, x, y, z, ry) },
      shape: (points, depth, color, u, y, out = 0) => { const [x, z] = at(u, out); this.prism(points, depth, color, x, y, z, ry) },
      ball: (r, color, u, y, out = 0) => { const [x, z] = at(u, out); this.ball(r, color, x, y, z) },
    })
  }
  // A window sitting on a wall (inside wall()): white frame, glass, glazing bars.
  window(f, u, y, ww = 0.22, wh = 0.24, { arch = false, frame = WHITE, shutters = null, flowers = false } = {}) {
    if (arch) {
      const pts = (w, h) => [[-w / 2, 0], [w / 2, 0], ...Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [Math.cos(a) * w / 2, h - w / 2 + Math.sin(a) * w / 2] })]
      f.shape(pts(ww + 0.06, wh + 0.03), 0.03, frame, u, y - 0.01, 0.005)
      f.shape(pts(ww, wh), 0.03, GLASS, u, y, 0.015)
    } else {
      f.box(ww + 0.05, wh + 0.05, 0.03, frame, u, y - 0.025, 0.005)
      f.box(ww, wh, 0.03, GLASS, u, y, 0.015)
      f.box(ww + 0.08, 0.025, 0.06, frame, u, y - 0.04, 0.02)
    }
    f.box(0.012, wh - (arch ? ww / 2 : 0), 0.01, frame, u, y, 0.033)
    f.box(ww, 0.012, 0.01, frame, u, y + wh * 0.5, 0.033)
    if (shutters) for (const s of [-1, 1]) f.box(0.065, wh + 0.02, 0.025, shutters, u + s * (ww / 2 + 0.065), y - 0.01, 0.012)
    if (flowers) {
      f.box(ww + 0.08, 0.05, 0.07, WOOD, u, y - 0.09, 0.035)
      for (let i = 0; i < 5; i++) f.ball(0.028, ['#ff5f8f', '#ffd23f', '#ffffff', '#5aa83a', '#ff8a3d'][i], u - ww / 2 + (i * ww) / 4, y - 0.035, 0.045)
    }
  }
  door(f, u, y, w = 0.2, h = 0.34, color = '#7a4326') {
    f.box(w + 0.06, h + 0.03, 0.03, WHITE, u, y, 0.005)
    f.box(w, h, 0.03, color, u, y, 0.015)
    f.ball(0.016, GOLD, u + w * 0.3, y + h * 0.48, 0.04)
    f.box(w + 0.14, 0.03, 0.12, STONE, u, y - 0.03, 0.06)
  }
  // A striped awning sloping out from a wall.
  awning(f, u, y, w, a, b = WHITE, out = 0.2) {
    const n = Math.max(3, Math.round(w / 0.1))
    for (let i = 0; i < n; i++) {
      const sw = w / n, su = u - w / 2 + sw * (i + 0.5), color = i % 2 ? b : a
      f.box(sw, 0.035, out * 0.6, color, su, y, out * 0.3)
      f.box(sw, 0.035, out * 0.5, color, su, y - 0.035, out * 0.75)
      f.box(sw, 0.05, 0.012, color, su, y - 0.075, out)
    }
  }
  // Pitched roof on a w × d house, ridge along x ('x') or z ('z').
  gable(w, d, rise, color, x, y, z, { ridge = 'x', wall = WHITE, over = 0.09, trim = WHITE } = {}) {
    const span = ridge === 'x' ? d : w, len = ridge === 'x' ? w : d, ry = ridge === 'x' ? Math.PI / 2 : 0
    const h = span / 2
    this.prism([[-h, 0], [h, 0], [0, rise]], len - 0.01, wall, x, y, z, ry)
    const slope = Math.atan2(rise, h), L = Math.hypot(h, rise) + over
    const place = (u, v, along) => (ridge === 'x' ? [x + along, y + v, z - u] : [x + u, y + v, z + along])
    const slab = (s, size, thick, col, along, down, lift) => {
      const u = s * (Math.cos(slope) * (L / 2 + down) - 0), v = rise - Math.sin(slope) * (L / 2 + down) + lift
      const geo = new THREE.BoxGeometry(size, thick, col[1])
      this.add(geo, col[0], ...place(u, v, along), ry, -s * slope)
    }
    for (const s of [-1, 1]) {
      slab(s, L, 0.05, [color, len + over * 2], 0, 0, 0.035)
      // rows of shingles, and white boards along both gable edges
      for (let i = 1; i < 4; i++) slab(s, 0.025, 0.056, [shade(color, 0.82), len + over * 2 + 0.004], 0, -L / 2 + (i * L) / 4, 0.04)
      for (const e of [-1, 1]) slab(s, L, 0.075, [trim, 0.05], e * (len / 2 + over), 0, 0.035)
    }
    const [rx, ryy, rz] = place(0, rise + 0.075, 0)
    this.box(ridge === 'x' ? len + over * 2 + 0.05 : 0.08, 0.05, ridge === 'x' ? 0.08 : len + over * 2 + 0.05, trim, rx, ryy - 0.02, rz)
    return this
  }
  // Hip roof: four slopes up to a short ridge.
  hip(w, d, rise, color, x, y, z, over = 0.09) {
    const W = w / 2 + over, D = d / 2 + over, r = Math.max(0, W - D)
    const p = [[-W, 0, D], [W, 0, D], [W, 0, -D], [-W, 0, -D], [-r, rise, 0], [r, rise, 0]]
    const tris = [0, 1, 5, 0, 5, 4, 1, 2, 5, 2, 3, 4, 2, 4, 5, 3, 0, 4]
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(tris.flatMap((i) => p[i]), 3))
    geo.computeVertexNormals()
    this.add(geo, color, x, y, z)
    this.box(W * 2 + 0.02, 0.04, D * 2 + 0.02, WHITE, x, y - 0.035, z)
    if (r > 0) this.box(r * 2 + 0.06, 0.045, 0.07, shade(color, 0.8), x, y + rise - 0.02, z)
    return this
  }
  // Flat roof with a raised lip.
  parapet(w, d, color, x, y, z, lip = WHITE) {
    this.box(w, 0.03, d, color, x, y, z)
    for (const s of [-1, 1]) {
      this.box(w + 0.06, 0.1, 0.06, lip, x, y - 0.02, z + (s * d) / 2)
      this.box(0.06, 0.1, d + 0.06, lip, x + (s * w) / 2, y - 0.02, z)
    }
    return this
  }
  roofKit(x, y, z) { // air conditioner and vent
    this.box(0.2, 0.1, 0.16, '#dfe3e6', x, y, z).cyl(0.05, 0.02, DARK, x, y + 0.1, z, 12)
    return this.cyl(0.035, 0.16, '#9aa3a8', x + 0.22, y, z - 0.08, 10)
  }
  chimney(x, y, z, color = '#b5553f') { return this.box(0.14, 0.36, 0.14, color, x, y, z).box(0.18, 0.05, 0.18, WHITE, x, y + 0.36, z) }
  shrub(x, z, r = 0.11, y = 0) { return this.leaf(r, GREENS[0], x, y + r * 0.8, z, 0.85).leaf(r * 0.7, GREENS[1], x + r * 0.55, y + r * 0.55, z + r * 0.3) }
  flowers(x, z, n = 6, spread = 0.2) {
    for (let i = 0; i < n; i++) {
      const fx = x + ((i * 0.618) % 1 - 0.5) * spread, fz = z + ((i * 0.381) % 1 - 0.5) * spread * 0.6
      this.ball(0.026, ['#ff5f8f', '#ffd23f', '#ffffff', '#b06be0'][i % 4], fx, 0.07, fz)
      this.ball(0.035, GREENS[1], fx, 0.035, fz)
    }
    return this
  }
  picket(x0, z, x1, color = WHITE) {
    const n = Math.round((x1 - x0) / 0.09)
    for (let i = 0; i <= n; i++) this.box(0.035, 0.15, 0.025, color, x0 + (i * (x1 - x0)) / n, 0, z)
    return this.box(x1 - x0, 0.025, 0.018, color, (x0 + x1) / 2, 0.08, z)
  }
  build() {
    const group = new THREE.Group()
    const make = (parts, material) => {
      if (!parts.length) return
      group.add(new THREE.Mesh(mergeVertices(mergeGeometries(parts)), material))
    }
    make(this.paint, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }))
    make(this.glass, new THREE.MeshStandardMaterial({ color: GLASS, roughness: 0.15, metalness: 0.1 }))
    return group
  }
}

export function shade(color, k) {
  return '#' + new THREE.Color(color).multiplyScalar(k).getHexString()
}
export { GLASS }
