import type { Lot, Tile } from './grid'
import type { Materials } from './items'

// The rules for owning and buying land. Like buildings.ts and taxRules.ts,
// it's plain data and pure functions; City applies them.

// The town starts on four lots near the middle of the world (tiles 20–39).
export const START_LOTS: Lot[] = [
  { x: 2, z: 2 },
  { x: 3, z: 2 },
  { x: 2, z: 3 },
  { x: 3, z: 3 },
]

// What a new town starts with: a cottage whose first rent is already waiting
// (the tutorial's first task is "Tap the 🪙 over your Cottage", so the coin
// has to be there), a farm plot with strawberries already 40 seconds in (so
// the first harvest comes quickly, 20 seconds later), and some trees.
// Tiles 20–39 are the starting land (north-west of the world's middle since
// the world grew to 8 lots a side).
export const STARTING_TOWN: { typeId: string; tile: Tile; crop?: { cropId: string; secondsIn: number }; rentReady?: boolean }[] = [
  { typeId: 'cottage', tile: { x: 29, z: 29 }, rentReady: true },
  { typeId: 'farm-plot', tile: { x: 32, z: 29 }, crop: { cropId: 'strawberries', secondsIn: 40 } },
  { typeId: 'oak-tree', tile: { x: 28, z: 32 } },
  { typeId: 'oak-tree', tile: { x: 31, z: 32 } },
  { typeId: 'oak-tree', tile: { x: 27, z: 28 } },
]

// The starting land came with the town, but it still has a value for
// property tax: what a lot like it would sell for.
export const START_LOT_VALUE = 250

// The nth expansion (1 = your first) costs more than the last, and needs a
// higher level, so the town grows at the pace you do.
export function expansionPrice(n: number): number {
  return 500 * n
}

// The first expansion comes at level 8: the starting 20×20 tiles hold a town
// comfortably until then, and buying land is that level's new mechanic. One
// more level for each of the first ten, then one every two levels (the world
// has room for fifty-odd lots, and late levels take longer).
export function expansionLevel(n: number): number {
  return n <= 10 ? 7 + n : 17 + Math.ceil((n - 10) / 2)
}

// Clearing and fencing new land takes materials too, more for each lot.
// Some expansions also need a quest finished first, so the town has grown
// into the basics before it spreads out. (None of these quests needs land.)
const EXPANSION_QUESTS: Record<number, string> = { 1: 'community', 3: 'tycoon', 6: 'landmark' }

export function expansionQuest(n: number): string | null {
  return EXPANSION_QUESTS[n] ?? null
}

export function expansionMaterials(n: number): Materials {
  return { lumber: 2 + 2 * n, bricks: 2 * n }
}
