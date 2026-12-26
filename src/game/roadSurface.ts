import type * as THREE from 'three'
import type { RoadStyle } from './buildings'
import type { City } from './City'
import { roadMask } from './communityRules'
import { tileToWorld, worldToTile } from './grid'

// How high the top of each part of a road is: what people walk on and cars
// drive on (and where their shadows lie). RoadView builds the roads to these
// heights; PeopleView and the vehicles stand on them, rather than sinking in.

// Sidewalks run along every edge with no road beyond it; people walk on them
// (PeopleView) and cars keep to their lane inside them (TrafficView).
export const SIDEWALK = 0.16
// How high a sidewalk's top is.
export const SIDEWALK_TOP = 0.05
// How high each kind of road's surface is (a dirt road is lower).
export const ROAD_TOP: Record<RoadStyle, number> = { asphalt: 0.03, dirt: 0.015, cobble: 0.03, avenue: 0.03, highway: 0.03 }
// Which kinds have raised sidewalks (a dirt road has a low grassy verge, and
// nobody walks on the highway).
export const HAS_SIDEWALK: Record<RoadStyle, boolean> = { asphalt: true, dirt: false, cobble: true, avenue: true, highway: false }

// The four directions in road-mask order (communityRules.ts), as unit steps.
export const DIRECTIONS = [
  { bit: 1, dx: 0, dz: -1 },
  { bit: 2, dx: 1, dz: 0 },
  { bit: 4, dx: 0, dz: 1 },
  { bit: 8, dx: -1, dz: 0 },
]

// How high the ground is at a spot in the world: on a road tile, the road's
// surface, or the top of its sidewalk; anywhere else, 0. (Not counting a
// road bridge's rise: bridges.ts adds that.)
export function groundHeight(city: Pick<City, 'isRoad' | 'buildingAt'>, x: number, z: number): number {
  const tile = worldToTile({ x, z } as THREE.Vector3)
  if (!tile || !city.isRoad(tile)) return 0
  const style = city.buildingAt(tile)?.type.road?.style ?? 'asphalt'
  if (HAS_SIDEWALK[style]) {
    const c = tileToWorld(tile)
    const mask = roadMask(tile, city.isRoad)
    for (const d of DIRECTIONS) {
      if (mask & d.bit) continue // a road beyond this side: no sidewalk
      // How far out toward this side the spot is: 0 in the middle, 0.5 at the edge.
      const out = (x - c.x) * d.dx + (z - c.z) * d.dz
      if (out >= 0.5 - SIDEWALK) return SIDEWALK_TOP
    }
  }
  return ROAD_TOP[style]
}

// Is this spot out where vehicles drive: on a road, off its sidewalks? (A
// dirt road has none, so there it's all but the strips along its edges.)
export function onCarriageway(city: Pick<City, 'isRoad' | 'buildingAt'>, x: number, z: number): boolean {
  const tile = worldToTile({ x, z } as THREE.Vector3)
  if (!tile || !city.isRoad(tile)) return false
  const style = city.buildingAt(tile)?.type.road?.style ?? 'asphalt'
  if (HAS_SIDEWALK[style]) return groundHeight(city, x, z) !== SIDEWALK_TOP
  const c = tileToWorld(tile)
  return Math.max(Math.abs(x - c.x), Math.abs(z - c.z)) < 0.5 - SIDEWALK
}
