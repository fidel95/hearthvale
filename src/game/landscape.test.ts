import { describe, expect, it } from 'vitest'
import { BUILDING_TYPES, isDrawn, isTrack } from './buildings'
import { meadow, patchNoise, woodland } from './scenery'
import { grassTint } from './seasons'

describe('Grass through the year', () => {
  it('is cool in winter, fresh in spring, warm in summer and golden in fall', () => {
    const [jan, apr, jul, oct] = [0.5, 3.5, 6.5, 9.5].map(grassTint)
    expect(jan[2]).toBeGreaterThan(jan[0]) // bluer than red
    expect(apr[1]).toBeGreaterThan(1) // greener
    expect(jul[0]).toBeGreaterThan(1)
    expect(oct[0]).toBeGreaterThan(jul[0]) // more golden still
    expect(oct[2]).toBeLessThan(jul[2])
  })

  it('turns smoothly, across the new year too', () => {
    for (let m = 0; m < 12; m += 0.05) {
      const a = grassTint(m)
      const b = grassTint(m + 0.05)
      for (let k = 0; k < 3; k++) expect(Math.abs(a[k] - b[k])).toBeLessThan(0.01)
    }
    expect(grassTint(11.99)[0]).toBeCloseTo(grassTint(0)[0], 2)
  })
})

describe('Drawn decorations', () => {
  it('paths, hedges and flower beds are drawn by dragging, like roads', () => {
    const drawn = BUILDING_TYPES.filter((t) => isDrawn(t) && !isTrack(t)).map((t) => t.id)
    expect(drawn.sort()).toEqual(['flower-bed', 'hedge', 'stone-path'])
    for (const t of BUILDING_TYPES.filter(isDrawn)) expect(t.size).toEqual({ x: 1, z: 1 })
  })
})

describe('Woods and meadows', () => {
  it('rise and dip gently over the land, between 0 and 1', () => {
    // The lowest, the highest, and the biggest change over a quarter of a tile,
    // over the whole map. (Checked once at the end: tens of thousands of
    // separate expect() calls would make this test slow.)
    let lowest = Infinity
    let highest = -Infinity
    let biggestStep = 0
    for (let x = 0; x < 60; x += 0.25) {
      for (let z = 0; z < 60; z += 0.25) {
        const here = patchNoise(x, z, 7, 1)
        lowest = Math.min(lowest, here)
        highest = Math.max(highest, here)
        biggestStep = Math.max(biggestStep, Math.abs(patchNoise(x + 0.25, z, 7, 1) - here))
      }
    }
    expect(lowest).toBeGreaterThanOrEqual(0)
    expect(highest).toBeLessThanOrEqual(1)
    // A quarter of a tile further on, it has barely changed: no sudden jumps.
    expect(biggestStep).toBeLessThan(0.1)
  })

  it('come in patches: some deep woods, some open meadows, and plenty of plain grass', () => {
    const tiles = Array.from({ length: 60 * 60 }, (_, i) => ({ x: i % 60, z: Math.floor(i / 60) }))
    const share = (test: (t: { x: number; z: number }) => boolean) => tiles.filter(test).length / tiles.length
    // Each is the "high" part of its map: a real share of the land, but far from all of it.
    for (const s of [share((t) => woodland(t.x, t.z) > 0.6), share((t) => meadow(t.x, t.z) > 0.6)]) {
      expect(s).toBeGreaterThan(0.08)
      expect(s).toBeLessThan(0.5)
    }
  })
})
