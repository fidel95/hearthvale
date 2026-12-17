import * as THREE from 'three'
import { CHIMNEY } from './chimneys'
import { markShared } from './modelLoading'
import type { WindowRect } from './windowFinder'

// Shops that grow a floor at a time. The bought-in shops (Kenney's City Kit)
// are tall city blocks: a Bakery, opened at level 2, stood three times as
// tall as the cottages around it. So a new shop opens shorter, and each
// upgrade gives it back a floor, until at the top level it's its full
// height.
//
// The models are one piece each, so a floor can't just be lifted off. But
// their upper floors repeat: the same wall, the same row of windows, one
// above the other. So we fold floors away like an accordion: pick a band as
// tall as a floor (or two), squash everything inside it flat, and lower
// everything above it by the band's height. The floors below stay as they
// were, the roof comes down to sit on the floor below the band, and the
// windows in the band shrink to nothing. Since the floors repeat, the seam
// doesn't show.
//
// Where the floors are comes from the model's windows (windowFinder.ts):
// they sit in rows, one row per floor, evenly spaced. A shop always keeps
// its ground floor (its shop windows and door); one with fewer than two
// floors above that, or floors that aren't evenly spaced, keeps its full
// height. At level 1 up to two floors are folded away, one fewer for each
// upgrade.
//
// Everything is in the building's own coordinates (the model fitted to its
// lot: models.ts), and the same fold is applied to everything built round
// the model that reaches above the band: its shop front's roof sign, its
// chimneys' markers.

// A band to fold away: from `from` up `height` (world units, the building's own).
export interface Fold {
  from: number
  height: number
}

// At most this many floors are folded away (at the lowest level).
const MAX_FOLDED = 2
// Rows count as evenly spaced if every gap is within this of the first.
const EVEN = 0.04
// A row of windows starting this low is the ground floor's (the shop
// windows), which is never folded away.
const GROUND = 0.2

// The rows of windows on a model, as [bottom, top] pairs, lowest first:
// windows whose heights overlap are one row (a window's frame and its
// glass start at slightly different heights).
export function windowRows(windows: WindowRect[]): [number, number][] {
  const rows: [number, number][] = []
  for (const w of [...windows].sort((a, b) => a.y0 - b.y0)) {
    const row = rows.find(([y0, y1]) => w.y0 <= y1 && w.y1 >= y0)
    if (row) {
      row[0] = Math.min(row[0], w.y0)
      row[1] = Math.max(row[1], w.y1)
    } else rows.push([w.y0, w.y1])
  }
  return rows
}

// The rows above the ground floor.
function upperRows(rows: [number, number][]): [number, number][] {
  return rows.filter(([y0]) => y0 >= GROUND)
}

// How many floors a shop at this level has folded away, given its rows of
// windows: up to MAX_FOLDED at level 1, one fewer per level after. It needs
// two upper floors or more (to see how tall a floor is).
export function foldedFloors(rows: [number, number][], level: number): number {
  const upper = upperRows(rows).length
  const foldable = upper >= 2 ? Math.min(MAX_FOLDED, upper) : 0
  return Math.max(0, foldable - (level - 1))
}

// The band to fold away for `floors` floors, from a model's rows of
// windows, or null (nothing to fold, or the floors aren't evenly spaced).
export function foldFor(rows: [number, number][], floors: number): Fold | null {
  const upper = upperRows(rows)
  if (floors <= 0 || upper.length < 2 || floors > upper.length) return null
  const gaps = upper.slice(1).map(([y0], i) => y0 - upper[i][0])
  if (gaps.some((g) => Math.abs(g - gaps[0]) > EVEN)) return null
  const pitch = gaps[0]
  // The top `floors` rows go: the band starts halfway up the wall between
  // the row below them (the ground floor's, if none's left above it) and
  // the first one folded.
  const first = upper.length - floors
  const below = first > 0 ? upper[first - 1] : rows.find(([y0]) => y0 < GROUND)
  if (!below) return null
  const from = (below[1] + upper[first][0]) / 2
  return { from, height: pitch * floors }
}

// Where a height ends up once the band is folded away.
export function foldY(y: number, fold: Fold): number {
  if (y >= fold.from + fold.height) return y - fold.height
  if (y > fold.from) return fold.from
  return y
}

// The folded copies of each shape, by shape and band, so every shop of a
// kind at the same level shares them.
const folded = new Map<string, THREE.BufferGeometry>()

// Fold everything in `root` (a fitted model, or something built round one,
// in the building's coordinates): its shapes are swapped for folded copies,
// and its chimney markers moved down.
export function foldObject(root: THREE.Object3D, fold: Fold) {
  root.updateMatrixWorld(true)
  const key = `${fold.from.toFixed(4)}:${fold.height.toFixed(4)}`
  const toLocal = new THREE.Matrix4()
  const p = new THREE.Vector3()
  root.traverse((o) => {
    if (o.name === CHIMNEY) {
      // A marker: moved as its spot would be.
      o.getWorldPosition(p)
      const drop = p.y - foldY(p.y, fold)
      if (drop > 0 && o.parent) {
        p.y -= drop
        o.position.copy(o.parent.worldToLocal(p))
      }
      return
    }
    if (!(o instanceof THREE.Mesh)) return
    const id = `${o.geometry.uuid}:${key}`
    let geometry = folded.get(id)
    if (!geometry) {
      const copy = (geometry = o.geometry.clone() as THREE.BufferGeometry)
      const position = copy.getAttribute('position')
      toLocal.copy(o.matrixWorld).invert()
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld)
        p.y = foldY(p.y, fold)
        p.applyMatrix4(toLocal)
        position.setXYZ(i, p.x, p.y, p.z)
      }
      copy.computeBoundingBox()
      copy.computeBoundingSphere()
      markShared(copy) // (shared by every shop like it: never freed with one)
      folded.set(id, copy)
    }
    o.geometry = geometry
  })
}
