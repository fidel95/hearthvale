import * as THREE from 'three'
import { footprint, type BuildingType, type Rotation } from './buildings'
import { footprintCenter, type Tile } from './grid'

// Fitting a whole town on screen: where the camera should look and how far
// to zoom out so every building shows, between the bars at the top and
// bottom of the screen. 🏠 uses it for your own town, and arriving at a
// neighbor's uses it for theirs. It's plain math with no screen or DOM, so
// tests can check it.

// A box of ground to show: its edges in world units (x and z), and how tall
// the things standing on it may be.
export interface GroundBox {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  height: number
}

// How much of each edge of the screen the bars cover, in pixels.
export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

// The left, top, right and bottom of something on screen, in pixels (a DOMRect has these).
export interface ScreenRect {
  left: number
  top: number
  right: number
  bottom: number
}

// How tall to allow for buildings when fitting a town. Most stand one or two
// tiles high; the extra room keeps the roofs along the far edge clear of the top bar.
export const TOWN_HEIGHT = 2

// The box round every building in a town (placed ones, or a neighbor's
// plan), or null if there are none.
export function townBox(buildings: Iterable<{ type: BuildingType; tile: Tile; rotation?: Rotation }>, height = TOWN_HEIGHT): GroundBox | null {
  let box: GroundBox | null = null
  for (const b of buildings) {
    const size = footprint(b.type, b.rotation ?? 0) // turned buildings swap width and depth
    const middle = footprintCenter(b.tile, size)
    const minX = middle.x - size.x / 2
    const maxX = middle.x + size.x / 2
    const minZ = middle.z - size.z / 2
    const maxZ = middle.z + size.z / 2
    if (!box) box = { minX, maxX, minZ, maxZ, height }
    else {
      box.minX = Math.min(box.minX, minX)
      box.maxX = Math.max(box.maxX, maxX)
      box.minZ = Math.min(box.minZ, minZ)
      box.maxZ = Math.max(box.maxZ, maxZ)
    }
  }
  return box
}

// The farthest out the view may zoom, for a screen of this shape (width ÷
// height). On a screen wider than it is tall that's `wideZoom`. A phone held
// upright is narrow, so at that zoom it would show only a sliver of the
// world across: it may zoom further out, until its width shows as much of
// the world as a wide screen shows from top to bottom.
export function farthestZoom(wideZoom: number, aspect: number): number {
  if (!(aspect > 0)) return wideZoom // no screen size yet
  return wideZoom * Math.min(1, aspect)
}

// How much of each edge the bars cover. A bar wider than it is tall (the top
// bar, the toolbar, the visit bar, the coach's card) counts against the top or
// the bottom, whichever half of the screen it's in; a tall one (the toolbar on
// a phone held sideways) against the left or the right. `gap` keeps a little
// room between the bars and the town.
export function barInsets(screen: ScreenRect, bars: ScreenRect[], gap = 8): Insets {
  const insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  for (const r of bars) {
    const width = r.right - r.left
    const height = r.bottom - r.top
    if (width <= 0 || height <= 0) continue // hidden: takes no room
    if (width >= height) {
      const middle = (r.top + r.bottom) / 2
      if (middle < (screen.top + screen.bottom) / 2) insets.top = Math.max(insets.top, r.bottom - screen.top + gap)
      else insets.bottom = Math.max(insets.bottom, screen.bottom - r.top + gap)
    } else {
      const middle = (r.left + r.right) / 2
      if (middle < (screen.left + screen.right) / 2) insets.left = Math.max(insets.left, r.right - screen.left + gap)
      else insets.right = Math.max(insets.right, screen.right - r.left + gap)
    }
  }
  return insets
}

// Where to look, and how far to zoom, so a box of ground fills the free part
// of the screen (the screen minus the insets) as fully as it can.
//
// - offset: where the camera sits relative to the point it looks at (the
//   view's direction, turned however the player has turned it).
// - viewHeight: how many world units fit from the top of the screen to the
//   bottom at zoom 1.
// - minZoom and maxZoom: the zoom stays between them. maxZoom is 1, the normal
//   view, so a small town isn't blown up close; a big one is shown as far out
//   as minZoom allows, and if it still doesn't fit, its middle is still in the
//   middle of the free area.
export function fitView(
  box: GroundBox,
  offset: THREE.Vector3,
  viewHeight: number,
  screen: { width: number; height: number },
  insets: Insets,
  minZoom: number,
  maxZoom = 1,
): { target: THREE.Vector3; zoom: number } {
  // The screen's own directions, out in the world. The camera looks back
  // along `offset`; "right" on screen is level with the ground, and "up" on
  // screen tilts away into the distance, because the camera looks down.
  const back = offset.clone().normalize()
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize()
  const up = back.clone().cross(right)

  // Where each of the box's 8 corners lands across (u) and up (v) the screen,
  // in world units. An orthographic camera has no perspective, so how far
  // apart two points look is just the gap between them along these directions.
  let minU = Infinity
  let maxU = -Infinity
  let minV = Infinity
  let maxV = -Infinity
  const corner = new THREE.Vector3()
  for (const x of [box.minX, box.maxX]) {
    for (const y of [0, box.height]) {
      for (const z of [box.minZ, box.maxZ]) {
        corner.set(x, y, z)
        const u = corner.dot(right)
        const v = corner.dot(up)
        minU = Math.min(minU, u)
        maxU = Math.max(maxU, u)
        minV = Math.min(minV, v)
        maxV = Math.max(maxV, v)
      }
    }
  }

  // The free part of the screen, and how many pixels one world unit takes
  // at zoom 1. Zooming in by 2 makes everything twice as many pixels.
  const freeWidth = Math.max(1, screen.width - insets.left - insets.right)
  const freeHeight = Math.max(1, screen.height - insets.top - insets.bottom)
  const pixelsPerUnit = screen.height / viewHeight
  const fits = Math.min(freeWidth / (Math.max(0.01, maxU - minU) * pixelsPerUnit), freeHeight / (Math.max(0.01, maxV - minV) * pixelsPerUnit))
  const zoom = THREE.MathUtils.clamp(fits, minZoom, maxZoom)

  // The camera looks at the middle of the screen, but the free area's middle
  // is lower when the top bar is taller than the bottom one (and so on), so
  // aim a little the other way: that many pixels, turned into world units.
  const unitsPerPixel = 1 / (pixelsPerUnit * zoom)
  const shiftRight = (insets.left - insets.right) / 2
  const shiftDown = (insets.top - insets.bottom) / 2
  const u = (minU + maxU) / 2 - shiftRight * unitsPerPixel
  const v = (minV + maxV) / 2 + shiftDown * unitsPerPixel

  // The point on the ground (y = 0) that sits at (u, v): two equations,
  //   x·right.x + z·right.z = u   and   x·up.x + z·up.z = v,
  // solved for x and z (Cramer's rule).
  const det = right.x * up.z - right.z * up.x
  const x = (u * up.z - right.z * v) / det
  const z = (right.x * v - u * up.x) / det
  return { target: new THREE.Vector3(x, 0, z), zoom }
}
