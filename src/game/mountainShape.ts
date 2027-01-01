import * as THREE from 'three'

// The shapes of the mountains (MountainView puts them in the scene).
//
// They're drawn like the rest of the toy town: round, smooth peaks of warm
// stone with soft tops, a few broad swells instead of sharp ridges, and snow
// poured over the tall ones like icing, its edge wavy with a few drips.
//
// A mountain is built from the top down: a summit point, then rings of points
// further and further out, down to the foot. Joining each ring to the next
// with triangles makes the surface. Neighboring triangles share their points,
// so the light slides smoothly over it (a shared point gets an averaged
// "normal": the direction the surface faces there, which is what light is
// worked out from).

// What a point is made of (MountainView picks the colors, and turns them
// white in snow mode).
export const ROCK = 0
export const SNOW = 1
export const GREEN = 2

// One piece of a mountain: its shape, and per point what it's made of and how
// light or dark it is.
export interface Part {
  geometry: THREE.BufferGeometry
  kinds: Uint8Array
  shades: Float32Array
}

export interface MountainOptions {
  x: number // where its middle stands
  z: number
  height: number
  radius: number // at the foot, before the swells
  // The height of its surface this far from the middle (0 at the foot).
  surface: (distance: number) => number
  rand: () => number // the same random numbers every time, so it never changes
  ridges: number // how far the broad swells reach out and in: a share of the radius
  rough: number // how high the soft lumps on its flanks stand, in world units
  snowline: number | null // snow covers it down to about this share of the height (null: no snow)
  treeline: number // grass comes up to about this share of the height
  sides?: number // points round each ring
  rings?: number // rings from the summit to the foot
  // The outer share of the radius kept to exactly `surface`, with no swells or
  // lumps (for a mountain something has to stand on, like the cable car's top
  // station). 0: swells all the way down.
  exactFoot?: number
}

const { lerp, smoothstep, clamp } = THREE.MathUtils

export function mountainPart(o: MountainOptions): Part {
  const { rand } = o
  const sides = o.sides ?? (o.snowline === null ? 32 : 48) // snow's edge needs more points to stay round
  const rings = o.rings ?? 14
  const exact = o.exactFoot ?? 0
  // Random starting points for the waves below, so no two mountains are alike.
  const turn = Array.from({ length: 6 }, () => rand() * Math.PI * 2)
  const lobes = 2 + Math.floor(rand() * 2) // two or three broad swells

  // In all of these, a is the angle round the mountain, and t is how far down
  // it: 0 at the summit, 1 at the foot.

  // How much the swells and lumps show: they fade out before the part that is
  // kept exact.
  const free = (t: number) => (exact > 0 ? 1 - smoothstep(t, (1 - exact) * 0.6, 1 - exact) : 1)

  // A soft, rounded top: near the middle, take the height from a little nearer
  // the middle than the point really is (so the tip isn't sharp), easing back
  // to the true distance further out.
  const soft = o.radius * 0.3
  const eased = (d: number) => lerp(Math.hypot(d, soft) - soft, d, smoothstep(d / o.radius, 0.15, exact > 0 ? 1 - exact : 0.7))

  // The height of the surface.
  const heightAt = (a: number, t: number) => {
    if (t >= 1) return -0.1 // the foot sinks a little into the ground, so there's no gap under it
    const lump = Math.sin((lobes + 1) * a + turn[2]) * Math.sin(t * 11 + turn[3])
    const where = smoothstep(t, 0.1, 0.35) * free(t) * (1 - smoothstep(t, 0.75, 0.95))
    return o.surface(eased(t * o.radius)) + o.rough * lump * where
  }

  // The point itself, pushed out on a swell or drawn in between two.
  const point = (a: number, t: number, y = heightAt(a, t)) => {
    const swell = o.ridges * (0.65 * Math.sin(lobes * a + turn[0]) + 0.35 * Math.sin((lobes + 3) * a + turn[1]))
    const d = t * o.radius * (1 + swell * free(t))
    return new THREE.Vector3(o.x + Math.cos(a) * d, y, o.z + Math.sin(a) * d)
  }

  // Snow: how far down it reaches at this angle, as a share of the way to the
  // foot. Its edge rises and falls, with a few rounded drips.
  const thick = o.height * 0.035 // how thick the snow lies
  const snowEdge = (a: number) => {
    const drip = Math.max(0, Math.sin((lobes + 3) * a + turn[5])) ** 2
    const level = o.height * (o.snowline! + 0.04 * Math.sin((lobes + 1) * a + turn[4]) - 0.06 * drip)
    // Find where the surface is that high, halving the gap each time.
    let high = 0
    let low = 1
    for (let i = 0; i < 20; i++) {
      const middle = (high + low) / 2
      if (heightAt(a, middle) > level) high = middle
      else low = middle
    }
    return clamp(high, 0.06, 0.85)
  }

  const positions: number[] = []
  const kinds: number[] = []
  const shades: number[] = []
  const index: number[] = [] // the triangles: three point numbers each

  // Keep a point, and say which number it got.
  const put = (p: THREE.Vector3, kind: number, a: number) => {
    positions.push(p.x, p.y, p.z)
    kinds.push(kind)
    // Lighter toward the top, with a faint, slow mottling so big slopes aren't flat.
    const high = Math.max(0, p.y / o.height)
    shades.push(kind === SNOW ? 0.97 + 0.04 * high : 0.92 + 0.12 * high + 0.02 * Math.sin(3 * a + turn[2]))
    return positions.length / 3 - 1
  }
  const angles = Array.from({ length: sides }, (_, j) => (j / sides) * Math.PI * 2)
  // A ring of points, one per angle.
  const ring = (at: (a: number, j: number) => [THREE.Vector3, number]) =>
    angles.map((a, j) => {
      const [p, kind] = at(a, j)
      return put(p, kind, a)
    })
  // Join two rings with triangles, facing outward.
  const join = (inner: number[], outer: number[]) => {
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides
      index.push(inner[j], inner[next], outer[next], inner[j], outer[next], outer[j])
    }
  }
  // Rock, or grass low down (with a wavy edge between them).
  const ground = (p: THREE.Vector3, a: number) => (p.y < o.height * (o.treeline + 0.05 * Math.sin((lobes + 2) * a + turn[1])) ? GREEN : ROCK)

  const snowy = o.snowline !== null
  const summit = put(point(0, 0), snowy ? SNOW : ROCK, 0)
  // Where the rock starts at each angle: at the summit, or under the snow's edge.
  let from = angles.map(() => 0)
  let last: number[] | null = null // the last ring joined

  // Add the next ring out, joined to the one before (or to the summit).
  const add = (next: number[]) => {
    if (last) join(last, next)
    else for (let j = 0; j < sides; j++) index.push(summit, next[(j + 1) % sides], next[j])
    last = next
  }

  let rockRings = rings
  if (snowy) {
    const edges = angles.map(snowEdge)
    const snowRings = Math.max(4, Math.round(rings * 0.45))
    rockRings = Math.max(5, rings - snowRings)
    for (let i = 1; i <= snowRings; i++) add(ring((a, j) => [point(a, (edges[j] * i) / snowRings), SNOW]))
    // The edge of the icing: a short, steep step down to the rock under it.
    from = edges.map((t) => t + 0.02)
    add(ring((a, j) => [point(a, from[j], heightAt(a, from[j]) - thick), SNOW]))
    // The same places again, as rock: points of their own, so the white stops
    // crisply instead of fading into the stone.
    last = ring((a, j) => {
      const p = point(a, from[j], heightAt(a, from[j]) - thick)
      return [p, ground(p, a)]
    })
  }

  for (let k = 1; k <= rockRings; k++) {
    add(
      ring((a, j) => {
        const t = lerp(from[j], 1, k / rockRings)
        // Just under the snow the rock is set in a little, then comes back out.
        const sunk = snowy && t < 1 ? thick * (1 - smoothstep(t, from[j], from[j] + 0.1)) : 0
        const p = point(a, t, heightAt(a, t) - sunk)
        return [p, ground(p, a)]
      }),
    )
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return { geometry, kinds: Uint8Array.from(kinds), shades: Float32Array.from(shades) }
}

// A grassy foothill: a low, rounded mound, built the same way, all grass.
export function hillPart(x: number, z: number, radius: number, height: number, rand: () => number): Part {
  const surface = (d: number) => height * Math.max(0, 1 - (d / radius) ** 2)
  const hill = mountainPart({ x, z, height, radius, surface, rand, ridges: 0.1, rough: height * 0.05, snowline: null, treeline: 2, sides: 20, rings: 6 })
  hill.kinds.fill(GREEN) // a hill is grass all over
  return hill
}
