import * as THREE from 'three'

// The shapes of the mountains (MountainView puts them in the scene).
//
// A mountain is built like a lampshade from the top down: a summit point,
// then rings of points further and further out, down to the foot. Joining
// each ring to the next with triangles makes the surface. To look like rock
// and not like a cone from a toy box:
// - the rings aren't round: each ring keeps its height, but its points are
//   pushed out in some directions and pulled in in others ("ridges"), so the
//   mountain has spurs running down it and gullies between them;
// - every point is nudged up or down a little at random ("rough"), so no two
//   faces line up, and with flat shading each face catches the light its own way;
// - each face is colored by what it would be made of: snow on the gentler
//   faces up high, grass low down, bare rock in between and on the steep bits,
//   and every face a shade lighter or darker than the next.

// What a face is made of (MountainView picks the colors, and turns them
// white in snow mode).
export const ROCK = 0
export const SNOW = 1
export const GREEN = 2

// One piece of a mountain: its triangles (three points each, not shared, so
// every face can have its own color), and per point what it's made of and how
// light or dark its face is.
export interface Part {
  geometry: THREE.BufferGeometry
  kinds: Uint8Array
  shades: Float32Array
}

export interface MountainOptions {
  x: number // where its middle stands
  z: number
  height: number
  radius: number // at the foot, before the ridges
  // The height of its surface this far from the middle (0 at the foot).
  surface: (distance: number) => number
  rand: () => number // the same random numbers every time, so it never changes
  ridges: number // how far spurs reach out and gullies cut in: a share of the radius
  rough: number // how far each point is nudged up or down, in world units
  snowline: number | null // gentle faces above this share of the height are snowy (null: no snow)
  treeline: number // gentle faces below this share of the height are grassy
  sides?: number // points round each ring
  rings?: number // rings from the summit to the foot
  // The outer share of the radius kept to exactly `surface`, with no ridges
  // (for a mountain something has to stand on, like the cable car's top
  // station). 0: ridges all the way down.
  exactFoot?: number
}

export function mountainPart(o: MountainOptions): Part {
  const { rand } = o
  const sides = o.sides ?? 10
  const rings = o.rings ?? 6
  // The ridges: the outline's radius at an angle, swelling and shrinking as
  // two waves round the mountain (2 or 3 big spurs, and smaller ones between).
  const lobes = 2 + Math.floor(rand() * 2)
  const phase1 = rand() * Math.PI * 2
  const phase2 = rand() * Math.PI * 2
  const ridge = (a: number) => 1 + o.ridges * (0.6 * Math.sin(lobes * a + phase1) + 0.4 * Math.sin(5 * a + phase2))
  // Each spoke's direction, a little uneven, so the facets aren't all alike.
  const spokes = Array.from({ length: sides }, (_, j) => ((j + (rand() - 0.5) * 0.5) / sides) * Math.PI * 2)

  // The summit: a little off the middle, so it isn't perfectly symmetrical.
  const summit = new THREE.Vector3(o.x + (rand() - 0.5) * 0.1 * o.radius, o.surface(0), o.z + (rand() - 0.5) * 0.1 * o.radius)
  const points: THREE.Vector3[][] = []
  const exact = o.exactFoot ?? 0
  for (let k = 1; k <= rings; k++) {
    const t = k / rings // 0 at the summit, 1 at the foot
    // How much the ridges show on this ring: fully up high, fading out
    // before the part kept exact.
    const free = exact > 0 ? 1 - THREE.MathUtils.smoothstep(t, (1 - exact) * 0.6, 1 - exact) : 1
    // The ring's height: the surface's, at its distance before any ridges.
    const height = o.surface(t * o.radius)
    const twist = ((rand() - 0.5) * 0.3 * Math.PI * 2) / sides
    points.push(
      spokes.map((spoke) => {
        const a = spoke + twist
        // Out along a spur, in along a gully, at the same height.
        const d = t * o.radius * (1 + (ridge(a) - 1) * free)
        // The foot sinks a little into the ground, so there's no gap under it.
        const y = k === rings ? -0.1 : height + (rand() - 0.5) * 2 * o.rough
        return new THREE.Vector3(o.x + Math.cos(a) * d, y, o.z + Math.sin(a) * d)
      }),
    )
  }

  // The triangles, and what each face is made of.
  const positions: number[] = []
  const kinds: number[] = []
  const shades: number[] = []
  const ab = new THREE.Vector3()
  const ac = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const face = (a: THREE.Vector3, first: THREE.Vector3, second: THREE.Vector3) => {
    let b = first
    let c = second
    normal.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a)).normalize()
    // Every face of a mountain looks up a little: if this one looks down, its
    // points go round the wrong way (that would make it face inward), so swap two.
    if (normal.y < 0) {
      b = second
      c = first
      normal.negate()
    }
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    // How high it is (a share of the mountain's height) and how flat (1 flat, 0 a wall).
    const high = (a.y + b.y + c.y) / 3 / o.height
    const flat = normal.y
    const wobble = (rand() - 0.5) * 0.14 // ragged edges between snow, rock and grass
    let kind = ROCK
    if (o.snowline !== null && high > o.snowline + wobble && flat > 0.3) kind = SNOW
    else if (high < o.treeline + wobble && flat > 0.35) kind = GREEN
    const shade = 0.9 + rand() * 0.16
    for (let i = 0; i < 3; i++) {
      kinds.push(kind)
      shades.push(shade)
    }
  }
  for (let j = 0; j < sides; j++) face(summit, points[0][j], points[0][(j + 1) % sides])
  for (let k = 0; k + 1 < rings; k++) {
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides
      const [a, b, c, d] = [points[k][j], points[k][next], points[k + 1][j], points[k + 1][next]]
      // Each four-sided patch is two triangles; which way it's cut varies.
      if (rand() < 0.5) {
        face(a, c, d)
        face(a, d, b)
      } else {
        face(a, c, b)
        face(b, c, d)
      }
    }
  }
  return finish(positions, kinds, shades)
}

// A grassy foothill: a low, rounded mound, built the same way, all grass.
export function hillPart(x: number, z: number, radius: number, height: number, rand: () => number): Part {
  const surface = (d: number) => height * Math.max(0, 1 - (d / radius) ** 2)
  const hill = mountainPart({ x, z, height, radius, surface, rand, ridges: 0.12, rough: height * 0.06, snowline: null, treeline: 2, sides: 9, rings: 3 })
  hill.kinds.fill(GREEN) // even its steepest faces: a hill is grass all over
  return hill
}

// Points into a shape with flat faces (each face's own normal).
function finish(positions: number[], kinds: number[], shades: number[]): Part {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return { geometry, kinds: Uint8Array.from(kinds), shades: Float32Array.from(shades) }
}
