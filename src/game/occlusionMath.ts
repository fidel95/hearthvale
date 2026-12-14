// The arithmetic behind the soft corner shading (occlusion.ts explains the
// idea): a tree of boxes round a model's triangles, for finding what a ray
// hits, and the fan of rays each point fires. Plain numbers in typed arrays
// and no three.js, so it can run on a second thread (occlusionWorker.ts)
// without loading the whole 3D library there.

// How many rays each point fires.
const RAYS = 12
// How dark a point gets when everything around it is blocked (0: no
// darkening, 1: black). Never fully dark: some light always bounces in.
const STRENGTH = 0.5
// The foot of a wall: how much darker it is right at the ground, and how
// high up (as a share of the model's width) that fades away.
const FOOT = { dark: 0.28, height: 0.14 }
// How far the rays look, as a share of the model's width: nearby parts darken
// a point, faraway ones don't. A share (not a distance) because models come
// at all sizes until they're scaled to fit their tiles.
const REACH = 0.16
// Points closer together than this share of the reach (and facing about the
// same way) share one answer: the shade changes little over so short a
// distance, and round, bevelled shapes have thousands of points close together.
const CELL = 0.35
// Triangles per box at the ends of the tree's branches.
const LEAF = 4

// The fan of ray directions, the same for every point (so a flat wall gets
// the same answer all over, with no speckle): spread evenly over a
// hemisphere, more of them toward straight out (z, here) than to the sides,
// as light coming in at a slant counts for less.
const FAN: number[] = []
for (let i = 0; i < RAYS; i++) {
  const r = Math.sqrt((i + 0.5) / RAYS)
  const angle = i * 2.399963229728653 // the golden angle: no two rays line up
  FAN.push(r * Math.cos(angle), r * Math.sin(angle), Math.sqrt(1 - r * r))
}

// A tree of boxes round a model's triangles: a box round all of them, split
// into a box round each half, and so on. A ray only looks inside the boxes it
// passes through, which skips almost every triangle.
export class TriangleTree {
  // Per triangle: a corner (3 numbers) and the two edges from it (6).
  private tris: Float32Array
  // Per box: its lowest corner and highest corner (6 numbers).
  private boxes: Float32Array
  // Per box: [first, count, right]: an end box ("leaf") holds `count`
  // triangles from `first` in `order`; an inner box (count 0) has its two
  // halves at `first` and `right`.
  private nodes: Int32Array
  private order: Uint32Array
  private stack = new Int32Array(128)
  readonly count: number

  // positions: 9 numbers per triangle (three corners, x y z each).
  constructor(positions: Float32Array) {
    const count = Math.floor(positions.length / 9)
    this.count = count
    this.tris = new Float32Array(count * 9)
    const centers = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const p = i * 9
      for (let a = 0; a < 3; a++) {
        this.tris[p + a] = positions[p + a]
        this.tris[p + 3 + a] = positions[p + 3 + a] - positions[p + a]
        this.tris[p + 6 + a] = positions[p + 6 + a] - positions[p + a]
        centers[i * 3 + a] = (positions[p + a] + positions[p + 3 + a] + positions[p + 6 + a]) / 3
      }
    }
    this.order = new Uint32Array(count)
    for (let i = 0; i < count; i++) this.order[i] = i
    // A binary tree with at least one triangle per leaf has fewer than 2n boxes.
    const most = Math.max(1, count * 2)
    this.boxes = new Float32Array(most * 6)
    this.nodes = new Int32Array(most * 3)
    let used = 0
    const split = (start: number, end: number): number => {
      const node = used++
      // The box round these triangles, and round their middles.
      const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
      const mid = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
      for (let i = start; i < end; i++) {
        const t = this.order[i]
        for (let a = 0; a < 3; a++) {
          const v0 = positions[t * 9 + a]
          const v1 = positions[t * 9 + 3 + a]
          const v2 = positions[t * 9 + 6 + a]
          box[a] = Math.min(box[a], v0, v1, v2)
          box[a + 3] = Math.max(box[a + 3], v0, v1, v2)
          mid[a] = Math.min(mid[a], centers[t * 3 + a])
          mid[a + 3] = Math.max(mid[a + 3], centers[t * 3 + a])
        }
      }
      this.boxes.set(box, node * 6)
      // Split along the side where the middles spread out most.
      const spread = [mid[3] - mid[0], mid[4] - mid[1], mid[5] - mid[2]]
      const axis = spread[0] >= spread[1] && spread[0] >= spread[2] ? 0 : spread[1] >= spread[2] ? 1 : 2
      if (end - start <= LEAF || spread[axis] <= 0) {
        this.nodes.set([start, end - start, 0], node * 3)
        return node
      }
      this.order.subarray(start, end).sort((a, b) => centers[a * 3 + axis] - centers[b * 3 + axis])
      const half = (start + end) >> 1
      const left = split(start, half)
      const right = split(half, end)
      this.nodes.set([left, 0, right], node * 3)
      return node
    }
    if (count > 0) split(0, count)
  }

  // How far along a ray (from o, in direction d) the nearest triangle is,
  // looking no further than `far`; `far` if nothing's that close. With
  // `any`, it stops at the first triangle it finds within `far` (faster, for
  // when what matters is whether anything's there, not exactly how far).
  nearest(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number, any = false): number {
    if (this.count === 0) return far
    const { boxes, nodes, tris, order, stack } = this
    // 1 ÷ direction, for the box tests (a huge number, not infinity, for 0:
    // infinity times 0 isn't a number).
    const ix = 1 / (Math.abs(dx) > 1e-12 ? dx : 1e-12)
    const iy = 1 / (Math.abs(dy) > 1e-12 ? dy : 1e-12)
    const iz = 1 / (Math.abs(dz) > 1e-12 ? dz : 1e-12)
    let best = far
    let top = 0
    stack[top++] = 0
    while (top > 0) {
      const node = stack[--top]
      // Does the ray pass through this box, nearer than the best hit so far?
      // (Where it enters and leaves the box's slab along each axis.)
      const b = node * 6
      let t0 = (boxes[b] - ox) * ix
      let t1 = (boxes[b + 3] - ox) * ix
      let enter = Math.min(t0, t1)
      let leave = Math.max(t0, t1)
      t0 = (boxes[b + 1] - oy) * iy
      t1 = (boxes[b + 4] - oy) * iy
      enter = Math.max(enter, Math.min(t0, t1))
      leave = Math.min(leave, Math.max(t0, t1))
      t0 = (boxes[b + 2] - oz) * iz
      t1 = (boxes[b + 5] - oz) * iz
      enter = Math.max(enter, Math.min(t0, t1))
      leave = Math.min(leave, Math.max(t0, t1))
      if (leave < Math.max(enter, 0) || enter > best) continue
      const n = node * 3
      const count = nodes[n + 1]
      if (count === 0) {
        // Look in the half nearer the ray's start first (pushed last, so
        // taken first): a hit there rules out more of the other.
        const left = nodes[n]
        const right = nodes[n + 2]
        const leftFirst = (boxes[left * 6] + boxes[left * 6 + 3]) * dx + (boxes[left * 6 + 1] + boxes[left * 6 + 4]) * dy + (boxes[left * 6 + 2] + boxes[left * 6 + 5]) * dz <
          (boxes[right * 6] + boxes[right * 6 + 3]) * dx + (boxes[right * 6 + 1] + boxes[right * 6 + 4]) * dy + (boxes[right * 6 + 2] + boxes[right * 6 + 5]) * dz
        stack[top++] = leftFirst ? right : left
        stack[top++] = leftFirst ? left : right
        continue
      }
      // An end box: test its triangles (Möller and Trumbore's method: where
      // the ray meets the triangle's plane, as a share of its two edges).
      for (let i = nodes[n], last = nodes[n] + count; i < last; i++) {
        const t = order[i] * 9
        const e1x = tris[t + 3], e1y = tris[t + 4], e1z = tris[t + 5]
        const e2x = tris[t + 6], e2y = tris[t + 7], e2z = tris[t + 8]
        const px = dy * e2z - dz * e2y
        const py = dz * e2x - dx * e2z
        const pz = dx * e2y - dy * e2x
        const det = e1x * px + e1y * py + e1z * pz
        if (det > -1e-14 && det < 1e-14) continue // the ray runs along the triangle
        const inv = 1 / det
        const sx = ox - tris[t], sy = oy - tris[t + 1], sz = oz - tris[t + 2]
        const u = (sx * px + sy * py + sz * pz) * inv
        if (u < 0 || u > 1) continue
        const qx = sy * e1z - sz * e1y
        const qy = sz * e1x - sx * e1z
        const qz = sx * e1y - sy * e1x
        const v = (dx * qx + dy * qy + dz * qz) * inv
        if (v < 0 || u + v > 1) continue
        const along = (e2x * qx + e2y * qy + e2z * qz) * inv
        if (along > 0 && along < best) {
          best = along
          if (any) return best
        }
      }
    }
    return best
  }
}


// One model's worth of shading to work out.
export interface ShadeJob {
  triangles: Float32Array // 9 numbers per triangle (its three corners), in the model's coordinates
  points: Float32Array // 6 numbers per point: where it is (3) and which way it faces (3)
  spans: Float32Array // per point: the longest triangle edge it's a corner of
  ground: number // the height of the ground it stands on
  width: number // how wide the model is, for how far the rays look
}

// How light (1) or dark each point is.
//
// Two kinds of shade, multiplied together:
// - The foot of each wall, darker toward the ground. It depends only on a
//   point's height, so a wall made of two big triangles still shades
//   evenly along its length.
// - The rays: nearby parts of the model blocking light (round windows, under
//   eaves, inside a roof's parapet). The shade is only kept at the corners
//   of triangles, and blended across them, so on a big triangle whose
//   corners differ a lot it would smear into a diagonal blotch: points on
//   long triangles get less of it.
export function shadePoints(job: ShadeJob): Float32Array {
  const { points, spans, ground, width } = job
  const tree = new TriangleTree(job.triangles)
  const reach = width * REACH
  const cell = reach * CELL
  // Start each ray a hair off the surface, so it doesn't hit its own triangle.
  const lift = width * 1e-4
  const count = points.length / 6
  const shade = new Float32Array(count)
  const known = new Map<string, number>()
  for (let i = 0; i < count; i++) {
    const p = i * 6
    const x = points[p], y = points[p + 1], z = points[p + 2]
    const nx = points[p + 3], ny = points[p + 4], nz = points[p + 5]
    // Points close together, facing about the same way, share an answer.
    // The foot of a wall (a surface facing sideways), darker near the ground.
    const up = Math.min(1, Math.max(0, (y - ground) / (width * FOOT.height)))
    const foot = Math.abs(ny) < 0.7 ? 1 - FOOT.dark * (1 - up) * (1 - up) : 1
    // How much of the rays' shade it gets: all of it on small triangles,
    // fading to none on ones much longer than the rays reach.
    const keep = 1 - Math.min(1, Math.max(0, (spans[i] - reach) / (reach * 1.5)))
    const key = `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)},${Math.round(nx * 3)},${Math.round(ny * 3)},${Math.round(nz * 3)}`
    let blocked = known.get(key)
    if (blocked !== undefined) {
      shade[i] = foot * (1 - STRENGTH * blocked * keep)
      continue
    }
    // Two directions along the surface, square to the normal (n) and to each
    // other, for turning the fan to face out of the surface.
    let tx: number, ty: number, tz: number
    if (Math.abs(ny) < 0.99) {
      // up × n, made 1 long
      tx = nz
      ty = 0
      tz = -nx
    } else {
      // across × n
      tx = 0
      ty = -nz
      tz = ny
    }
    const tl = Math.hypot(tx, ty, tz) || 1
    tx /= tl
    ty /= tl
    tz /= tl
    const bx = ny * tz - nz * ty
    const by = nz * tx - nx * tz
    const bz = nx * ty - ny * tx
    const ox = x + nx * lift
    const oy = y + ny * lift
    const oz = z + nz * lift
    let hits = 0
    for (let r = 0; r < RAYS * 3; r += 3) {
      const dx = tx * FAN[r] + bx * FAN[r + 1] + nx * FAN[r + 2]
      const dy = ty * FAN[r] + by * FAN[r + 1] + ny * FAN[r + 2]
      const dz = tz * FAN[r] + bz * FAN[r + 1] + nz * FAN[r + 2]
      // Anything within reach blocks this ray. (The first thing found, not
      // the nearest: faster, and the fan already makes the shade fade with
      // distance, as fewer of its rays reach faraway parts.) The ground isn't
      // counted here: the foot of the wall is shaded already.
      if (tree.nearest(ox, oy, oz, dx, dy, dz, reach, true) < reach) hits++
    }
    blocked = hits / RAYS
    known.set(key, blocked)
    shade[i] = foot * (1 - STRENGTH * blocked * keep)
  }
  return shade
}
