import * as THREE from 'three'
import { clockHour, isStill } from './liveState'
import { windowGlow } from './windowGlow'
import { findPaintedWay, type WindowRect } from './windowFinder'

// Front doors that open: when a resident steps out of their house or comes
// home, when someone walks into a shop, the door swings open for a moment,
// showing the warm dark hall inside (lit after dark), and closes again.
//
// The Kenney houses and shops have their doors painted on, as part of the
// one model: there's nothing to swing. So we find the painted door (like the
// windows, windowFinder.ts: the doors are painted from their own swatch of
// the palette picture, column 3 of 16, row 2 of 4), and build over it:
//   - the doorway: a dark plane just in front of the painted door, and
//   - the leaf: a thin board the size of the door, painted from the same
//     swatch (so it takes the house's own door color, repaints included),
//     hinged on one side.
// While the door is shut, neither is shown: the painted door is what you see.
//
// What opens them: PeopleView, when someone leaves or arrives (openDoor,
// below), and now and then on their own: a customer popping into a shop by
// day, someone at home stepping out for the post.

// The door swatch: [column, row] in a 16 × 4 palette.
const SWATCH: [number, number] = [3, 2]
// What counts as a door: standing on the ground, on the front wall, about
// door-sized, and taller than it is wide. (Shops have their big windows
// painted from this swatch too; these rules leave those out.)
const MIN_W = 0.08
const MAX_W = 0.32
const MIN_H = 0.18
const MAX_H = 0.5
const ON_GROUND = 0.04

// How long it takes to open, stays open, and closes (seconds).
const OPENING = 0.4
const HOLD = 1.1
const CLOSING = 0.55
const SWING = 1.7 // how far it swings open (radians: a little under a right angle... and a bit)

// The front door of a fitted house or shop model: the frontmost door-sized
// rectangle on its front (+z) wall. Null if it has none we can find.
export function findFrontDoor(rects: WindowRect[]): WindowRect | null {
  const doors = rects.filter((r) => {
    const w = r.a1 - r.a0
    const h = r.y1 - r.y0
    return r.face === '+z' && r.y0 < ON_GROUND && w >= MIN_W && w <= MAX_W && h >= MIN_H && h <= MAX_H && h >= w * 1.1
  })
  if (doors.length === 0) return null
  return doors.reduce((best, d) => (d.plane > best.plane ? d : best))
}

// How open a door is (0 shut, 1 wide open), `t` seconds after it began to open.
export function doorOpenness(t: number): number {
  if (t < 0) return 0
  if (t < OPENING) return ease(t / OPENING)
  if (t < OPENING + HOLD) return 1
  if (t < OPENING + HOLD + CLOSING) return 1 - ease((t - OPENING - HOLD) / CLOSING)
  return 0
}
const DOOR_TIME = OPENING + HOLD + CLOSING

// How long until a door opens again on its own (seconds), for a shop or a
// house, at this hour. Infinity: not at this hour (the town's asleep, or the
// shop's shut).
export function nextVisitIn(kind: 'home' | 'shop', hour: number, roll: number): number {
  const h = ((hour % 24) + 24) % 24
  if (kind === 'shop') return h >= 7 && h < 20 ? 8 + roll * 18 : Infinity
  return h >= 7 && h < 22 ? 45 + roll * 75 : Infinity
}

const ease = (t: number) => t * t * (3 - 2 * t)

// The hall inside: dark and warm by day, lit up after dark. One material for
// every doorway.
const HALL = new THREE.MeshStandardMaterial({ color: '#2a1d14', emissive: '#ffc777', emissiveIntensity: 0, roughness: 1 })

// Build the door for a fitted model (models.ts), in the model's lot
// coordinates, or null if it has no door we can find. `variant` (the
// building's id) picks which side it's hinged.
export function createDoor(fitted: THREE.Object3D, kind: 'home' | 'shop', variant: number): THREE.Group | null {
  const { rects, flipped } = findPaintedWay(fitted, SWATCH)
  const door = findFrontDoor(rects)
  if (!door) return null
  // The model's own material (the palette picture), for the leaf's paint.
  let paint: THREE.Material | null = null
  fitted.traverse((o) => {
    if (!paint && o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && o.material.map) paint = o.material
  })
  if (!paint) return null

  const w = door.a1 - door.a0
  const h = door.y1 - door.y0
  const group = new THREE.Group()
  group.name = 'front-door'

  // The doorway: just in front of the painted door, a touch smaller.
  const hall = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.92, h * 0.96), HALL)
  hall.position.set((door.a0 + door.a1) / 2, door.y0 + h * 0.48, door.plane + 0.002)
  hall.userData.noShadow = true
  hall.visible = false
  group.add(hall)

  // The leaf, hinged on its left or right edge.
  const left = Math.abs(variant) % 2 === 0
  const leafGeometry = new THREE.BoxGeometry(w, h, 0.014).translate(left ? w / 2 : -w / 2, h / 2, 0.007)
  // Every corner painted from the middle of the door swatch.
  const u = (SWATCH[0] + 0.5) / 16
  const v = (SWATCH[1] + 0.5) / 4
  const uv = leafGeometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u, flipped ? 1 - v : v)
  const leaf = new THREE.Mesh(leafGeometry, paint)
  const hinge = new THREE.Group()
  hinge.position.set(left ? door.a0 : door.a1, door.y0, door.plane + 0.001)
  hinge.add(leaf)
  hinge.visible = false
  group.add(hinge)

  // When it began opening (seconds on the building's clock), and when it
  // next opens on its own.
  let openedAt = -Infinity
  let wanted = false
  let next = -1
  let roll = (Math.abs(variant) * 0.618) % 1
  group.userData.openDoor = () => (wanted = true)
  group.userData.animate = (seconds: number) => {
    if (next < 0) next = seconds + Math.min(30, nextVisitIn(kind, clockHour(), roll) * 0.5)
    if (seconds >= next) {
      // A visit now, if it's the hour for them; either way, when to look again.
      const wait = nextVisitIn(kind, clockHour(), roll)
      if (wait < Infinity && next > 0) wanted = true
      roll = Math.random()
      next = seconds + (wait < Infinity ? wait : 30)
    }
    // (Reduce motion: no swinging doors.)
    if (wanted && !isStill() && seconds - openedAt > DOOR_TIME) openedAt = seconds
    wanted = false
    const open = doorOpenness(seconds - openedAt)
    const shown = open > 0.001
    hinge.visible = hall.visible = shown
    if (!shown) return
    hinge.rotation.y = (left ? -1 : 1) * open * SWING
    HALL.emissiveIntensity = windowGlow() * 1.4
  }
  return group
}

// Open a building's front door, if it has one (PeopleView: someone coming
// or going).
export function openDoor(building: THREE.Object3D | undefined) {
  building?.traverse((o) => o.userData.openDoor?.())
}
