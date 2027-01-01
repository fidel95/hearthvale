import { GRID_SIZE, type Tile } from './grid'

// The shape of the world: where the land ends and the sea begins.
// The coast runs along the south of the world (high z), wavy rather than
// straight, between about tile 43 and 49. The starting land (tiles 20–39) is
// all dry; the first lots south of it reach the shore.

// The first water tile in each column x. Two sine waves of different lengths
// make a natural-looking, repeatable coastline; no randomness, so every
// player's world (and every test) has the same coast.
export function coastZ(x: number): number {
  return Math.round(46 + 2 * Math.sin(x / 5) + Math.sin(x / 2.3 + 1))
}

export function isWater(tile: Tile): boolean {
  return tile.z >= coastZ(tile.x)
}

// ---- The shoreline, as drawn

// coastZ works in whole tiles, so the shore it describes is a staircase. The
// rules keep using it (a tile is either land or sea), but the sea and the
// beach are drawn along a smooth curve instead: shoreZ gives, for any x along
// the coast (in tiles, fractions too), the z where the water begins.
//
// The curve runs through the staircase's outer corners and is then smoothed.
// It never comes inland of the staircase, so every land tile stays dry: only
// a corner of a sea tile here and there becomes sand.

// The coast carries on past the world's sides as it was at the edge.
const coastAt = (column: number) => coastZ(Math.max(0, Math.min(GRID_SIZE - 1, column)))
// The staircase's outer corner on the line between two columns: the deeper of the two.
const outerCorner = (edge: number) => Math.max(coastAt(edge - 1), coastAt(edge))
// A corner tucked in below both of its neighbors (a one-tile notch) is eased
// out toward them, or the curve would have to kink into it and out again.
const shoreCorner = (edge: number) => Math.max(outerCorner(edge), (outerCorner(edge - 1) + outerCorner(edge + 1)) / 2 - 0.25)

export function shoreZ(x: number): number {
  const i = Math.floor(x)
  const t = x - i
  // A Catmull-Rom curve: a smooth curve that passes through every point,
  // shaped by the point before and the point after.
  const [p0, p1, p2, p3] = [i - 1, i, i + 1, i + 2].map(shoreCorner)
  const smooth = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
  // Curves can bulge a little between points: never let it reach the land.
  return Math.max(smooth, coastAt(i))
}

// ---- The Highlands

// The world's east strip (tiles 60–79) is mountain country: peaks you can't
// build on, with valleys and foothills between them that you can. Each peak
// covers the tiles within its radius of its middle. Fixed, like the coast, so
// every world is the same.
export const HIGHLANDS_X = 60

export interface Peak {
  x: number // the middle, in tiles (it can fall between tiles)
  z: number
  radius: number
  height: number
}

export const PEAKS: Peak[] = [
  { x: 65, z: 5, radius: 3.5, height: 7.5 },
  { x: 75, z: 8, radius: 4.5, height: 10 },
  { x: 66.5, z: 17, radius: 3, height: 6 },
  { x: 76, z: 21.5, radius: 4, height: 9 },
  { x: 64.5, z: 28, radius: 3, height: 6.5 },
  { x: 72.5, z: 31, radius: 3.5, height: 8 },
  { x: 77.5, z: 38, radius: 2.5, height: 5 },
]

// ---- The range past the east edge
//
// The Highlands don't stop at the world's edge: a row of tall peaks stands a
// little way past it (MountainView draws them), with open country in
// between that scenery.ts fills with woods and meadows, so looking east
// shows more mountains rather than an empty plain. Each peak is placed by a
// small "random" number generator with a fixed start, so every world has
// the same range. In tiles, like PEAKS (x past 80 is beyond the edge).
export const EAST_RANGE: Peak[] = (() => {
  let seed = 4242
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const peaks: Peak[] = []
  // From past the north edge down to the coast (about z = 45).
  for (let z = -6; z < 42; z += 7 + rand() * 4) {
    const height = 8 + rand() * 6
    const x = GRID_SIZE + 15 + rand() * 6
    const radius = height * (0.8 + rand() * 0.2)
    // Its foot stays on dry land, short of the coast (about z = 45).
    if (z + radius < 43) peaks.push({ x, z, radius, height })
  }
  return peaks
})()

// Whether a tile past the east edge lies under one of those peaks, or within
// `reach` tiles of one's foot (scenery.ts keeps trees off the slopes, and
// grows pine woods round their feet).
export function underEastRange(tile: Tile, reach = 0): boolean {
  return EAST_RANGE.some((p) => Math.hypot(tile.x + 0.5 - p.x, tile.z + 0.5 - p.z) < p.radius + reach)
}

// The peak covering this tile, if any (measured from the tile's middle).
export function peakAt(tile: Tile): Peak | undefined {
  return PEAKS.find((p) => Math.hypot(tile.x + 0.5 - p.x, tile.z + 0.5 - p.z) < p.radius)
}

export function isRock(tile: Tile): boolean {
  return tile.x >= HIGHLANDS_X - 1 && peakAt(tile) !== undefined
}

// Within this many tiles of a mountainside (for buildings that need one).
export function nearMountain(tile: Tile, reach = 1): boolean {
  return PEAKS.some((p) => Math.hypot(tile.x + 0.5 - p.x, tile.z + 0.5 - p.z) < p.radius + reach)
}

// Height of a peak's surface at a distance from its middle (the shape
// MountainView draws up to half its height; above that it draws a rounder top).
export function mountainHeight(p: Peak, distance: number): number {
  const base = p.radius + 0.4
  const waist = base * 0.48
  if (distance >= base) return 0
  if (distance >= waist) return (p.height / 2) * ((base - distance) / (base - waist))
  return p.height / 2 + (p.height / 2) * ((waist - distance) / waist)
}

// The nearest peak to a point (in tiles).
export function nearestPeak(x: number, z: number): Peak {
  return PEAKS.reduce((best, p) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z) ? p : best))
}

// ---- The river

// A river runs from the north edge of the Highlands down between the peaks
// to the sea: a line through these points (in tiles), about two tiles wide.
// Only roads can go on it (as bridges). Like the coast, it's fixed.
export const RIVER: [number, number][] = [
  [70, -1],
  [70, 4],
  [69, 9],
  [70.5, 13],
  [71, 17],
  [70, 21],
  [70, 24.5],
  [69, 28],
  [67.4, 31.5],
  [67.5, 35],
  [66.5, 40],
  [65.5, 52],
]
export const RIVER_HALF_WIDTH = 1.05

// How far a point (in tiles) is from the river's middle line.
export function riverDistance(x: number, z: number): number {
  let best = Infinity
  for (let i = 0; i + 1 < RIVER.length; i++) {
    const [ax, az] = RIVER[i]
    const [bx, bz] = RIVER[i + 1]
    const dx = bx - ax
    const dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t))
  }
  return best
}

export function isRiver(tile: Tile): boolean {
  return tile.x >= HIGHLANDS_X - 1 && !isWater(tile) && riverDistance(tile.x + 0.5, tile.z + 0.5) < RIVER_HALF_WIDTH
}
