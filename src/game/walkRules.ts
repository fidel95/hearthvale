// Walking about town in first person (WalkMode.ts): the rules, as plain
// functions with no drawing, so the tests can check them in Node.
//
// Sizes are in world units, where a tile is 1 and a person is HEIGHT
// (0.24, characters.ts) tall.

import { HEIGHT } from './characters'

// Your eyes, a little below the top of your head.
export const EYE = HEIGHT * 0.9
// How wide you are (a circle round your feet, this far from its middle).
export const BODY = HEIGHT * 0.32
// What you can step up onto without noticing: a curb, a lawn, a low path.
// Anything taller is in the way.
export const KNEE = HEIGHT * 0.3
// Walking and running speeds, in world units a second (a tile a second is a
// brisk walk for someone this size).
export const WALK_SPEED = 0.75
export const RUN_SPEED = 1.7
// How far up and down you can look (radians from level).
export const MAX_PITCH = 1.25
// How fast dragging turns your head: radians per pixel dragged.
export const LOOK_SPEED = 0.006
// The biggest step taken at once when checking for walls: a fast frame is
// split into steps this long, so you never jump through a thin fence.
const MAX_STEP = BODY * 0.5

// Is anything solid at this point on the ground? (WalkMode answers it from
// the town: buildings, water, mountains, the edge of the world.)
export type SolidAt = (x: number, z: number) => boolean

// Whether a body standing here would touch anything solid: its middle and
// eight points round its edge.
export function bodyBlocked(x: number, z: number, solidAt: SolidAt, radius = BODY): boolean {
  if (solidAt(x, z)) return true
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    if (solidAt(x + Math.cos(a) * radius, z + Math.sin(a) * radius)) return true
  }
  return false
}

// Move from (x, z) by (dx, dz), stopping at walls but sliding along them:
// try the whole move, and if it's blocked try its two parts (across, then
// along) on their own. Walking into a wall at an angle slides you along it
// instead of stopping you dead, as in most games. Returns where you end up.
export function moveWithWalls(x: number, z: number, dx: number, dz: number, solidAt: SolidAt): { x: number; z: number } {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / MAX_STEP))
  const sx = dx / steps
  const sz = dz / steps
  for (let i = 0; i < steps; i++) {
    if (!bodyBlocked(x + sx, z + sz, solidAt)) {
      x += sx
      z += sz
    } else if (sx && !bodyBlocked(x + sx, z, solidAt)) {
      x += sx
    } else if (sz && !bodyBlocked(x, z + sz, solidAt)) {
      z += sz
    }
  }
  return { x, z }
}

// Which way a move goes in the world, from which way you face (yaw: 0 looks
// toward -z, turning left as it grows, like a camera's rotation.y) and the
// keys or stick: forward (-1 back to 1 ahead) and right (-1 left to 1 right).
// The answer is never longer than 1, so going diagonally isn't faster.
export function walkDirection(yaw: number, forward: number, right: number): { x: number; z: number } {
  const length = Math.hypot(forward, right)
  const scale = length > 1 ? 1 / length : 1
  const f = forward * scale
  const r = right * scale
  // Ahead is (-sin yaw, -cos yaw); to the right is (cos yaw, -sin yaw).
  return { x: -Math.sin(yaw) * f + Math.cos(yaw) * r, z: -Math.cos(yaw) * f - Math.sin(yaw) * r }
}

// The on-screen stick: how far the thumb is from the stick's middle (in
// pixels, y down the screen), as forward and right from -1 to 1. A little
// dead zone in the middle, so resting a thumb on it doesn't creep.
export function stickInput(dx: number, dy: number, radius: number): { forward: number; right: number } {
  const distance = Math.hypot(dx, dy)
  if (distance < radius * 0.12) return { forward: 0, right: 0 }
  const reach = Math.min(1, distance / radius)
  return { forward: (-dy / distance) * reach, right: (dx / distance) * reach }
}

// Keep looking up and down within reach.
export function clampPitch(pitch: number): number {
  return Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch))
}
