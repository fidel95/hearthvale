import { describe, expect, it } from 'vitest'
import type { RoadStyle } from './buildings'
import type { Tile } from './grid'
import { tileToWorld } from './grid'
import { groundHeight, onCarriageway, ROAD_TOP, SIDEWALK_TOP } from './roadSurface'

// Just enough of a town for the question: which tiles are roads, and of what kind.
function town(roads: Tile[], style: RoadStyle = 'asphalt') {
  const on = new Set(roads.map((t) => `${t.x},${t.z}`))
  const isRoad = (t: Tile) => on.has(`${t.x},${t.z}`)
  return { isRoad, buildingAt: (t: Tile) => (isRoad(t) ? { type: { road: { style } } } : undefined) } as never
}

// A road running east–west through tiles (10..12, 10); spots on the middle tile.
const street = [10, 11, 12].map((x) => ({ x, z: 10 }))
const middle = tileToWorld({ x: 11, z: 10 })

describe('How high the ground is', () => {
  it("is the road's surface in the lanes", () => {
    expect(groundHeight(town(street), middle.x, middle.z)).toBe(ROAD_TOP.asphalt)
  })

  it('is the top of the sidewalk along a side with no road beyond it', () => {
    expect(groundHeight(town(street), middle.x, middle.z - 0.42)).toBe(SIDEWALK_TOP) // north side
    expect(groundHeight(town(street), middle.x, middle.z + 0.42)).toBe(SIDEWALK_TOP) // south side
  })

  it('has no sidewalk where the road carries on', () => {
    expect(groundHeight(town(street), middle.x + 0.42, middle.z)).toBe(ROAD_TOP.asphalt)
  })

  it('has no raised sidewalk on a dirt road', () => {
    expect(groundHeight(town(street, 'dirt'), middle.x, middle.z - 0.42)).toBe(ROAD_TOP.dirt)
  })

  it('is 0 off the roads', () => {
    expect(groundHeight(town(street), middle.x, middle.z + 2)).toBe(0)
  })
})

describe('Where vehicles drive', () => {
  it('is the lanes, not the sidewalks or the grass', () => {
    expect(onCarriageway(town(street), middle.x, middle.z + 0.17)).toBe(true)
    expect(onCarriageway(town(street), middle.x, middle.z + 0.42)).toBe(false)
    expect(onCarriageway(town(street), middle.x, middle.z + 2)).toBe(false)
  })

  it('leaves a strip along each edge of a dirt road to walkers', () => {
    expect(onCarriageway(town(street, 'dirt'), middle.x, middle.z + 0.17)).toBe(true)
    expect(onCarriageway(town(street, 'dirt'), middle.x, middle.z + 0.42)).toBe(false)
  })
})
