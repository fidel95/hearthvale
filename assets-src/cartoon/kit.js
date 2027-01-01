// Shared parts for Hearthvale's glossy cartoon buildings. Everything is built
// in game units (one tile = 1), centered on its lot, with its front facing +z.
// Each model ends up as two meshes: painted surfaces (vertex colors) and
// window glass (which the game lights up at night).
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// Colors follow the Diorama design system (warm cream, sandy stone, fresh greens).
export const WHITE = '#fdfbf3', DARK = '#57514d', GOLD = '#f1c04a', STONE = '#d3c4ab', WOOD = '#a5662f'
export const GREENS = ['#7fbb55', '#93c96a', '#66a447']
const GLASS = '#9cc8e8' // one of the game's window colors: it glows in the evening

// ---- Soft edges ----
// Real toys have no razor-sharp corners. A slightly rounded edge catches a thin
// line of light, and that soft line is most of what makes things look like
// little painted wooden blocks (the Diorama look).
//
// A properly rounded box takes hundreds of triangles. This one shaves the edges
// flat at 45° and takes 44 (a plain box takes 12). It still looks round because
// of one trick: every point keeps the "normal" (the direction the surface says
// it faces, which is what light is worked out from) of the flat side it's on.
// Across a shaved strip the normal slides from one side's to the next, so the
// strip is shaded like a curve.
function chamferBox(w, h, d, r) {
  const half = [w / 2, h / 2, d / 2]
  const SIGNS = [-1, 1]
  // The 8 corners, each named by which side of the middle it's on.
  const corners = []
  for (const x of SIGNS) for (const y of SIGNS) for (const z of SIGNS) corners.push([x, y, z])
  // Each corner becomes three points, one on each side meeting there. Corner c's
  // point on the side facing along axis a (0 = x, 1 = y, 2 = z) is c * 3 + a.
  const positions = [], normals = [], index = []
  for (const sign of corners)
    for (let a = 0; a < 3; a++)
      for (let k = 0; k < 3; k++) {
        positions.push(sign[k] * (k === a ? half[k] : half[k] - r))
        normals.push(k === a ? sign[k] : 0)
      }
  // Add a triangle, turned to face outward (the order of its three points is how
  // the graphics card tells the front from the back).
  const p = new THREE.Vector3(), q = new THREE.Vector3(), t = new THREE.Vector3(), middle = new THREE.Vector3()
  const triangle = (i, j, k) => {
    p.fromArray(positions, i * 3)
    q.fromArray(positions, j * 3)
    t.fromArray(positions, k * 3)
    middle.copy(p).add(q).add(t) // from the box's center out to the triangle
    const outward = q.sub(p).cross(t.sub(p)).dot(middle) > 0
    index.push(i, outward ? j : k, outward ? k : j)
  }
  const quad = (i, j, k, l) => { triangle(i, j, k); triangle(i, k, l) }
  const corner = (axis, s, u, su, v, sv) => corners.findIndex((c) => c[axis] === s && c[u] === su && c[v] === sv)
  for (let a = 0; a < 3; a++) {
    const [u, v] = [0, 1, 2].filter((k) => k !== a)
    // The two flat sides that face along this axis...
    for (const s of SIGNS) {
      const at = (su, sv) => corner(a, s, u, su, v, sv) * 3 + a
      quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1))
    }
    // ...and the four shaved strips along the edges that run along it.
    for (const su of SIGNS) for (const sv of SIGNS) {
      const at = (s) => corner(a, s, u, su, v, sv) * 3
      quad(at(-1) + u, at(1) + u, at(1) + v, at(-1) + v)
    }
  }
  // A little triangle closes each corner.
  for (let c = 0; c < 8; c++) triangle(c * 3, c * 3 + 1, c * 3 + 2)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setIndex(index)
  return geo
}

// Anything thinner than this stays sharp: nobody could see it rounded.
const ROUND_FROM = 0.045
function boxGeo(w, h, d) {
  const thinnest = Math.min(w, h, d)
  return thinnest < ROUND_FROM ? new THREE.BoxGeometry(w, h, d) : chamferBox(w, h, d, Math.min(0.035, thinnest * 0.3))
}

// ---- Leaves ----
// A "random" number from 0 to 1 that comes out the same every time for the same
// seed, so saving the models twice gives the same files.
const noise = (seed) => {
  const v = Math.sin(seed * 12.9898) * 43758.5453
  return v - Math.floor(v)
}

// One leaf: a small pointed diamond, two triangles. at: its middle; along: which
// way it points; side: which way it's wide; normal: how light should treat it.
function leafShape(into, at, along, side, normal, length, width) {
  const point = (a, b) => at.clone().addScaledVector(along, a).addScaledVector(side, b)
  const tail = point(-length / 2, 0), head = point(length / 2, 0), right = point(0, width / 2), left = point(0, -width / 2)
  for (const v of [tail, head, right, tail, left, head]) {
    into.positions.push(v.x, v.y, v.z)
    into.normals.push(normal.x, normal.y, normal.z)
  }
}
const leafGeo = ({ positions, normals }) => {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return geo
}
const emptyLeaves = () => ({ positions: [], normals: [] })

// Three shades of one leaf color: sunny on top, its own in the middle, deeper below.
const leafShades = (color) => [
  '#' + new THREE.Color(color).lerp(new THREE.Color('#f6f59a'), 0.22).getHexString(),
  color,
  shade(color, 0.68),
]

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
  box(w, h, d, color, x = 0, y = 0, z = 0, ry = 0) { return this.add(boxGeo(w, h, d), color, x, y + h / 2, z, ry) }
  cyl(r, h, color, x = 0, y = 0, z = 0, seg = 16, top = r) { return this.add(new THREE.CylinderGeometry(top, r, h, seg), color, x, y + h / 2, z) }
  cone(r, h, color, x = 0, y = 0, z = 0, seg = 16, ry = 0) { return this.add(new THREE.ConeGeometry(r, h, seg), color, x, y + h / 2, z, ry) }
  ball(r, color, x, y, z, sx = 1, sy = 1, sz = 1) { return this.add(new THREE.SphereGeometry(r, 12, 8).scale(sx, sy, sz), color, x, y, z) }
  dome(r, color, x, y, z, sy = 1) { return this.add(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, sy, 1), color, x, y, z) }
  leaf(r, color, x, y, z, sy = 1) { return this.add(new THREE.SphereGeometry(r, 16, 12).scale(1, sy, 1), color, x, y, z) }
  // A tuft of greenery: a darker ball in the middle covered in little leaves,
  // lighter on top where the sun falls. It takes the same numbers as leaf(), so
  // either can draw a bush; this one looks soft and fluffy instead of smooth.
  // leafSize, cover (how much of the ball the leaves hide) and core (how finely
  // the middle ball is drawn) make lighter ones for the countryside (wild.js).
  foliage(r, color, x, y, z, sy = 1, { leafSize, cover = 0.7, core = [12, 8] } = {}) {
    const [light, mid, dark] = leafShades(color)
    this.add(new THREE.SphereGeometry(r * 0.86, ...core).scale(1, sy, 1), dark, x, y, z)
    const length = leafSize ?? Math.min(0.11, Math.max(0.055, r * 0.36)), width = length * 0.66
    // Enough leaves to hide that much of the ball's surface.
    const count = Math.round((4 * Math.PI * r * r * sy * cover) / (length * width * 0.5))
    const batches = [emptyLeaves(), emptyLeaves(), emptyLeaves()]
    const seed = x * 71 + y * 137 + z * 211 + r * 317
    for (let i = 0; i < count; i++) {
      const rand = (k) => noise(seed + i * 7.13 + k * 3.71)
      // Spread evenly over the ball: each leaf turns the "golden angle" from the last.
      const up = 1 - (2 * (i + 0.5)) / count, flat = Math.sqrt(1 - up * up), turn = i * 2.39996 + rand(1)
      const out = new THREE.Vector3(Math.cos(turn) * flat, up, Math.sin(turn) * flat)
      const at = new THREE.Vector3(x, y, z).add(out.clone().multiply(new THREE.Vector3(1, sy, 1)).multiplyScalar(r * (0.9 + rand(2) * 0.18)))
      // Tip each leaf a little its own way, so they catch the light differently.
      const normal = out.clone().add(new THREE.Vector3(rand(3) - 0.5, rand(4) * 0.5, rand(5) - 0.5)).normalize()
      const along = new THREE.Vector3(rand(6) - 0.5, rand(7) - 0.5, rand(8) - 0.5).projectOnPlane(normal).normalize()
      const side = normal.clone().cross(along)
      const which = rand(9) < 0.2 ? Math.floor(rand(10) * 3) : out.y > 0.4 ? 0 : out.y > -0.2 ? 1 : 2
      leafShape(batches[which], at, along, side, normal, length * (0.8 + rand(11) * 0.4), width)
    }
    for (const [i, c] of [light, mid, dark].entries()) if (batches[i].positions.length) this.add(leafGeo(batches[i]), c)
    return this
  }
  // A pine's tier: a dark cone with leaves hanging down over it. Like cone(), it
  // stands ON y.
  needles(r, h, color, x, y, z, turnBy = 0, { leafSize = 0.1, cover = 0.85, sides = 11 } = {}) {
    const [light, mid, dark] = leafShades(color)
    this.cone(r * 0.82, h * 0.94, dark, x, y, z, sides, turnBy)
    const length = leafSize, width = leafSize * 0.6
    const count = Math.round((Math.PI * r * Math.hypot(r, h) * cover) / (length * width * 0.5))
    const batches = [emptyLeaves(), emptyLeaves()]
    const seed = x * 71 + y * 137 + z * 211 + r * 317
    for (let i = 0; i < count; i++) {
      const rand = (k) => noise(seed + i * 5.31 + k * 2.93)
      // More leaves near the bottom, where the cone is wider.
      const down = Math.sqrt((i + 0.5) / count), turn = i * 2.39996 + turnBy
      const out = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn))
      const at = new THREE.Vector3(x, y + h * (1 - down), z).addScaledVector(out, r * down * (0.94 + rand(1) * 0.14))
      const normal = out.clone().multiplyScalar(h).add(new THREE.Vector3(0, r, 0)).normalize()
      const along = out.clone().multiplyScalar(r).add(new THREE.Vector3(0, -h, 0)).normalize() // downhill
      leafShape(batches[rand(2) < 0.5 ? 0 : 1], at, along, normal.clone().cross(along), normal, length * (0.8 + rand(3) * 0.4), width)
    }
    for (const [i, c] of [light, mid].entries()) if (batches[i].positions.length) this.add(leafGeo(batches[i]), c)
    return this
  }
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
      const geo = boxGeo(size, thick, col[1])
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
  shrub(x, z, r = 0.11, y = 0) { return this.foliage(r, GREENS[0], x, y + r * 0.8, z, 0.85).foliage(r * 0.7, GREENS[1], x + r * 0.55, y + r * 0.55, z + r * 0.3) }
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
    make(this.paint, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide }))
    make(this.glass, new THREE.MeshStandardMaterial({ color: GLASS, roughness: 0.15, metalness: 0.1 }))
    return group
  }
}

export function shade(color, k) {
  return '#' + new THREE.Color(color).multiplyScalar(k).getHexString()
}
export { GLASS }
