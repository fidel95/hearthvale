import type { Face } from '../game/designs'

// Small pieces of math the Studio uses to put parts in place. They're plain
// functions of numbers (no three.js, no page), so they're easy to test.
//
// Directions, as everywhere in the game: x to the right, z toward the front,
// y up. A part's `turn` is in degrees, counter-clockwise seen from above
// (three.js's rotation.y): turned 90°, its front (+z) faces +x.

export const rad = (degrees: number) => (degrees * Math.PI) / 180
export const deg = (radians: number) => (radians * 180) / Math.PI

// Rounded to a few decimals, so files don't fill up with 0.30000000000000004.
export function round(n: number, places = 4): number {
  const f = 10 ** places
  return Math.round(n * f) / f
}

// To the nearest multiple of step (0: as it is).
export function snap(value: number, step: number): number {
  return step > 0 ? round(Math.round(value / step) * step) : round(value)
}

// A turn between 0 and 360.
export function normTurn(turn: number): number {
  return round((((turn % 360) + 360) % 360) % 360, 2)
}

// (x, z) turned `turn` degrees about the vertical, the way three.js turns
// things: a quarter turn takes +z (the front) to +x.
export function turnXZ(x: number, z: number, turn: number): [number, number] {
  const a = rad(turn)
  return [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)]
}

// Which face of a part a surface belongs to, from the direction the surface
// points (its normal, in the world) and how the part is turned: its top, or
// one of its sides in its own terms ('+z' is its front, whichever way it's turned).
export function faceOf(nx: number, ny: number, nz: number, turn: number): Face {
  if (ny > 0.5) return 'top'
  // Into the part's own directions: turned back the other way.
  const [lx, lz] = turnXZ(nx, nz, -turn)
  if (Math.abs(lx) > Math.abs(lz)) return lx > 0 ? '+x' : '-x'
  return lz > 0 ? '+z' : '-z'
}

// The turn that faces something on a wall (a window) out of the wall: its
// front (+z) along the wall's normal.
export function wallTurn(nx: number, nz: number): number {
  return normTurn(round(deg(Math.atan2(nx, nz)), 2))
}

// Is this surface a floor or top (something can stand on it), or a wall?
export const isTop = (ny: number) => ny > 0.5
export const isWall = (ny: number) => Math.abs(ny) < 0.35

// Arrow keys move things in the directions they look like on screen. The
// camera's yaw is the direction it looks from (degrees, 0 = from the front,
// +z; 45 = the game's view, from the front right corner). The move goes
// along whichever ground axis is closest to "away from me" and "to my right".
export function arrowMove(key: 'up' | 'down' | 'left' | 'right', yaw: number): [dx: number, dz: number] {
  // Closest quarter turn (the game's view, exactly between two, rounds up).
  const q = Math.round(normTurn(yaw) / 90) % 4
  // Where "away from me" points on the ground, for each quarter.
  const forward: [number, number] = ([[0, -1], [-1, 0], [0, 1], [1, 0]] as [number, number][])[q]
  // (0 - n rather than -n: -0 is a real number in JavaScript, and it would
  // print as "-0".)
  const right: [number, number] = [0 - forward[1], forward[0]]
  if (key === 'up') return forward
  if (key === 'down') return [0 - forward[0], 0 - forward[1]]
  if (key === 'right') return right
  return [0 - right[0], 0 - right[1]]
}

// A box: the space something takes up.
export interface Extent {
  min: [number, number, number]
  max: [number, number, number]
}

export const emptyExtent = (): Extent => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] })

// The space a part takes up in the design, from the space it takes up in its
// own coordinates (extent), where it stands and how it's turned.
export function placedExtent(extent: Extent, at: { x: number; y: number; z: number; turn: number }, into: Extent = emptyExtent()): Extent {
  if (!Number.isFinite(extent.min[0])) return into
  // The four corners of its footprint, turned and moved.
  for (const x of [extent.min[0], extent.max[0]]) {
    for (const z of [extent.min[2], extent.max[2]]) {
      const [wx, wz] = turnXZ(x, z, at.turn)
      into.min[0] = Math.min(into.min[0], wx + at.x)
      into.max[0] = Math.max(into.max[0], wx + at.x)
      into.min[2] = Math.min(into.min[2], wz + at.z)
      into.max[2] = Math.max(into.max[2], wz + at.z)
    }
  }
  into.min[1] = Math.min(into.min[1], extent.min[1] + at.y)
  into.max[1] = Math.max(into.max[1], extent.max[1] + at.y)
  return into
}

// How far a design may reach past the edge of its lot: a little is fine (a
// roof's eaves, a tree's crown), as the game's own tests allow.
export const LOT_SLACK = 0.2

// Does a design (all of it: extent) fit on its lot of size.x × size.z tiles?
// Says which sides it sticks out of, as the camera sees them.
export function lotFit(extent: Extent, size: { x: number; z: number }): { fits: boolean; over: string[] } {
  if (!Number.isFinite(extent.min[0])) return { fits: true, over: [] }
  const hx = size.x / 2 + LOT_SLACK
  const hz = size.z / 2 + LOT_SLACK
  const over: string[] = []
  if (extent.min[0] < -hx) over.push('left')
  if (extent.max[0] > hx) over.push('right')
  if (extent.min[2] < -hz) over.push('back')
  if (extent.max[2] > hz) over.push('front')
  return { fits: over.length === 0, over }
}

// ---- Roofs that fit

// Roofs that fit the building they're dropped on, and what they fit on.
const FITTING_ROOFS = new Set(['gable', 'hip', 'flatRoof', 'shed'])
const BUILDINGS = new Set(['block', 'box'])

interface Placed {
  id: number
  kind: string
  x: number
  y: number
  z: number
  turn: number
  values: Record<string, unknown>
}

// A roof dropped from the library onto a building fits it: in its middle,
// turned with it, as wide and deep as its walls (a flat roof a little
// wider, for its rim), sitting on top of the walls. A building block with a
// flat roof and a rim of its own loses the rim (`building`), which would
// poke through. null: not a roof on a building, so it goes where it's dropped.
export function roofFit(kind: string, on: Placed | undefined): { at: { x: number; y: number; z: number; turn: number }; values: Record<string, number>; building?: Record<string, boolean> } | null {
  if (!on || !FITTING_ROOFS.has(kind) || !BUILDINGS.has(on.kind)) return null
  const w = Number(on.values.w)
  const d = Number(on.values.d)
  const h = Number(on.values.h)
  if (!(w > 0 && d > 0 && h > 0)) return null
  const wider = kind === 'flatRoof' ? 0.06 : 0
  return {
    at: { x: on.x, y: round(on.y + h), z: on.z, turn: on.turn },
    values: { w: round(w + wider), d: round(d + wider) },
    building: on.kind === 'block' && on.values.rimOn === true ? { rimOn: false } : undefined,
  }
}
