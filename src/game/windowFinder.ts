import * as THREE from 'three'

// Finding a bought-in model's windows, to dress them (yards.ts adds
// shutters, sills and flower boxes round them).
//
// The Kenney models don't say where their windows are, but their windows
// are painted from one swatch of the palette picture (windowGlow.ts: column
// 11 of 16, row 1 of 4). So every triangle whose texture spot (its "UV")
// falls in that swatch is window glass. Neighbouring glass triangles on the
// same wall are joined into rectangles: one per window.
//
// Everything is measured in the model's own lot coordinates (the model
// already fitted to its lot: models.ts), so the dressing can be drawn
// straight into the yard.

export type WallFace = '+x' | '-x' | '+z' | '-z'

// One window: which wall it's on, where that wall is (its x for an x wall,
// its z for a z wall), and the glass's extent along the wall (a, from a0 to
// a1: x on a z wall, z on an x wall) and up it (y0 to y1).
export interface WindowRect {
  face: WallFace
  plane: number
  a0: number
  a1: number
  y0: number
  y1: number
}

// The window swatch: [column, row] in a 16 × 4 palette.
const SWATCH: [number, number] = [11, 1]

// Is this texture spot in the given swatch? (Rows counted from the top, as
// the models' UVs do; or from the bottom, if the model was saved flipped.)
function inSwatch(u: number, v: number, flipped: boolean, swatch: [number, number]): boolean {
  const column = Math.floor(u * 16)
  const row = Math.floor((flipped ? 1 - v : v) * 4)
  return column === swatch[0] && row === swatch[1]
}

export function findWindows(model: THREE.Object3D): WindowRect[] {
  // Tiny slivers (a glint of glass on a door) aren't windows.
  return findPainted(model, SWATCH).filter((w) => w.a1 - w.a0 > 0.05 && w.y1 - w.y0 > 0.05)
}

// Every rectangle on the walls painted from this swatch (windows, or the
// doors: doors.ts), joined up as above.
export function findPainted(model: THREE.Object3D, swatch: [number, number]): WindowRect[] {
  return findPaintedWay(model, swatch).rects
}

// The same, saying too whether the model was saved flipped (doors.ts needs
// it, to paint its own door from the same swatch).
export function findPaintedWay(model: THREE.Object3D, swatch: [number, number]): { rects: WindowRect[]; flipped: boolean } {
  model.updateMatrixWorld(true)
  for (const flipped of [false, true]) {
    const found = collect(model, flipped, swatch)
    if (found.length) return { rects: found, flipped }
  }
  return { rects: [], flipped: false }
}

function collect(model: THREE.Object3D, flipped: boolean, swatch: [number, number]): WindowRect[] {
  // Each glass triangle, as a little rectangle on its wall.
  const pieces: WindowRect[] = []
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const n = new THREE.Vector3()
  model.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const geometry = obj.geometry as THREE.BufferGeometry
    const pos = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    if (!pos || !uv) return
    const index = geometry.getIndex()
    const count = index ? index.count : pos.count
    for (let t = 0; t + 2 < count; t += 3) {
      const ia = index ? index.getX(t) : t
      const ib = index ? index.getX(t + 1) : t + 1
      const ic = index ? index.getX(t + 2) : t + 2
      // The middle of its texture spot.
      const u = (uv.getX(ia) + uv.getX(ib) + uv.getX(ic)) / 3
      const v = (uv.getY(ia) + uv.getY(ib) + uv.getY(ic)) / 3
      if (!inSwatch(u, v, flipped, swatch)) continue
      a.fromBufferAttribute(pos, ia).applyMatrix4(obj.matrixWorld)
      b.fromBufferAttribute(pos, ib).applyMatrix4(obj.matrixWorld)
      c.fromBufferAttribute(pos, ic).applyMatrix4(obj.matrixWorld)
      n.subVectors(b, a).cross(c.clone().sub(a)).normalize()
      // Only glass on walls (facing sideways), not skylights.
      if (Math.abs(n.y) > 0.3) continue
      const alongX = Math.abs(n.z) > Math.abs(n.x) // a wall facing ±z runs along x
      const face: WallFace = alongX ? (n.z > 0 ? '+z' : '-z') : n.x > 0 ? '+x' : '-x'
      const along = (p: THREE.Vector3) => (alongX ? p.x : p.z)
      const across = (p: THREE.Vector3) => (alongX ? p.z : p.x)
      // The wall's place: the glass's outermost point (it may be set a little in).
      const plane = face[0] === '+' ? Math.max(across(a), across(b), across(c)) : Math.min(across(a), across(b), across(c))
      pieces.push({
        face,
        plane,
        a0: Math.min(along(a), along(b), along(c)),
        a1: Math.max(along(a), along(b), along(c)),
        y0: Math.min(a.y, b.y, c.y),
        y1: Math.max(a.y, b.y, c.y),
      })
    }
  })
  return join(pieces)
}

// Join pieces on the same wall that touch or overlap into whole windows.
const NEAR = 0.012
function join(pieces: WindowRect[]): WindowRect[] {
  const windows: WindowRect[] = []
  for (const p of pieces) {
    let into = windows.find(
      (w) =>
        w.face === p.face &&
        Math.abs(w.plane - p.plane) < 0.03 &&
        p.a0 <= w.a1 + NEAR && p.a1 >= w.a0 - NEAR &&
        p.y0 <= w.y1 + NEAR && p.y1 >= w.y0 - NEAR,
    )
    if (!into) {
      windows.push({ ...p })
      continue
    }
    into.a0 = Math.min(into.a0, p.a0)
    into.a1 = Math.max(into.a1, p.a1)
    into.y0 = Math.min(into.y0, p.y0)
    into.y1 = Math.max(into.y1, p.y1)
    into.plane = into.face[0] === '+' ? Math.max(into.plane, p.plane) : Math.min(into.plane, p.plane)
    // Joining may make it touch another window already found: join those too.
    for (;;) {
      const other = windows.find(
        (w) => w !== into && w.face === into!.face && Math.abs(w.plane - into!.plane) < 0.03 &&
          w.a0 <= into!.a1 + NEAR && w.a1 >= into!.a0 - NEAR && w.y0 <= into!.y1 + NEAR && w.y1 >= into!.y0 - NEAR,
      )
      if (!other) break
      into.a0 = Math.min(into.a0, other.a0)
      into.a1 = Math.max(into.a1, other.a1)
      into.y0 = Math.min(into.y0, other.y0)
      into.y1 = Math.max(into.y1, other.y1)
      windows.splice(windows.indexOf(other), 1)
    }
  }
  return windows
}
