import { describe, expect, it } from 'vitest'
import { GREEN, SNOW, hillPart, mountainPart, type MountainOptions } from './mountainShape'
import { seededRandom } from './neighborData'

// A mountain 10 high and 6 across at the foot, with a plain cone-like surface.
const options = (o: Partial<MountainOptions> = {}): MountainOptions => ({
  x: 0,
  z: 0,
  height: 10,
  radius: 6,
  surface: (d) => 10 * Math.max(0, 1 - d / 6),
  rand: seededRandom(3),
  ridges: 0.16,
  rough: 0.2,
  snowline: 0.6,
  treeline: 0.12,
  ...o,
})

// Every point of a part, as [x, y, z].
const pointsOf = (geometry: { getAttribute(name: string): { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } }) => {
  const pos = geometry.getAttribute('position')
  return Array.from({ length: pos.count }, (_, i) => [pos.getX(i), pos.getY(i), pos.getZ(i)])
}

describe('Mountain shapes', () => {
  it('stand on the ground: the foot just under it, the summit at its height', () => {
    const ys = pointsOf(mountainPart(options()).geometry).map(([, y]) => y)
    expect(Math.min(...ys)).toBeCloseTo(-0.1)
    expect(Math.max(...ys)).toBeCloseTo(10)
  })

  it('have every face looking up, so none is drawn inside out', () => {
    const normals = mountainPart(options()).geometry.getAttribute('normal')
    for (let i = 0; i < normals.count; i++) expect(normals.getY(i)).toBeGreaterThanOrEqual(0)
  })

  it('keep exactly to their surface low down when asked (the cable car stands there)', () => {
    const surface = (d: number) => 10 * Math.max(0, 1 - d / 6)
    const part = mountainPart(options({ exactFoot: 0.5, surface }))
    // Further out than 60% of the way to the foot: on the surface, give or take the roughness.
    let worst = 0
    for (const [x, y, z] of pointsOf(part.geometry)) {
      const d = Math.hypot(x, z)
      if (d > 0.6 * 6 && y > -0.1) worst = Math.max(worst, Math.abs(y - surface(d)))
    }
    expect(worst).toBeLessThanOrEqual(0.2 + 1e-6)
  })

  it('have snow only up high, and grass only low down', () => {
    const part = mountainPart(options())
    const ys = pointsOf(part.geometry).map(([, y]) => y)
    let lowestSnow = Infinity
    let highestGrass = -Infinity
    part.kinds.forEach((kind, i) => {
      if (kind === SNOW) lowestSnow = Math.min(lowestSnow, ys[i])
      if (kind === GREEN) highestGrass = Math.max(highestGrass, ys[i])
    })
    expect(lowestSnow).toBeGreaterThan(3)
    expect(highestGrass).toBeLessThan(5)
  })

  it('come out the same every time, so the view never changes', () => {
    const a = pointsOf(mountainPart(options({ rand: seededRandom(9) })).geometry)
    const b = pointsOf(mountainPart(options({ rand: seededRandom(9) })).geometry)
    expect(a).toEqual(b)
  })

  it('make foothills all of grass', () => {
    const hill = hillPart(0, 0, 3, 1.5, seededRandom(4))
    expect(hill.kinds.every((kind) => kind === GREEN)).toBe(true)
  })
})
