import { describe, expect, it } from 'vitest'
import { at, b, reload, richGame } from '../tests/helpers'
import { seaReach } from './buildings'
import { Kit } from './kit'
import { KIT_MODELS } from './kitModels'
import { makeableProducts } from './market'

// The harbor district (Build → ⚓ Harbor): buildings that face the sea, the
// fish the Fishing Piers land, and the shops that sell it.

// A rich town that also owns the seaside lot south-east of the start. The
// coast runs straight there: land up to row 46, sea from row 47 (x 31–39).
function seaside() {
  const state = richGame()
  expect(state.city.buyLot({ x: 3, z: 4 })).toBe(true)
  return state
}
// A 2×2 building whose front row is the last row of land, at column x.
const onShore = (x: number) => ({ x, z: 45 })

describe('facing the sea', () => {
  it('reaches out over the water in front, whichever way it faces', () => {
    const pier = b('fishing-pier') // 2×2, reaching 2 rows out
    expect(seaReach(pier, { x: 10, z: 10 })).toEqual([
      { x: 10, z: 12 },
      { x: 11, z: 12 },
      { x: 10, z: 13 },
      { x: 11, z: 13 },
    ])
    // Turned to face west (1), north (2) and east (3).
    expect(seaReach(pier, { x: 10, z: 10 }, 1).map((t) => t.x)).toEqual([9, 9, 8, 8])
    expect(seaReach(pier, { x: 10, z: 10 }, 2).map((t) => t.z)).toEqual([9, 9, 8, 8])
    expect(seaReach(pier, { x: 10, z: 10 }, 3).map((t) => t.x)).toEqual([12, 12, 13, 13])
    // A Beach House only has to face the sea: the one row in front.
    expect(seaReach(b('beach-house'), { x: 10, z: 10 })).toHaveLength(2)
    expect(seaReach(b('bakery'), { x: 10, z: 10 })).toEqual([])
  })

  it('goes on the shore, its front to open water', () => {
    const { city } = seaside()
    const pier = b('fishing-pier')
    expect(city.canPlace(pier, onShore(32))).toBe(true)
    expect(city.canPlace(pier, { x: 32, z: 44 })).toBe(false) // a row back: land in front
    expect(city.canPlace(pier, onShore(32), undefined, 2)).toBe(false) // turned away from the sea
    expect(city.canPlace(pier, at(0, 0))).toBe(false) // inland
    expect(city.canPlace(b('beach-house'), onShore(34))).toBe(true)
    expect(city.canPlace(b('beach-house'), { x: 34, z: 44 })).toBe(false)
  })

  it('says why it cannot go somewhere', () => {
    const state = seaside()
    const pier = b('fishing-pier')
    const problems = (tile: { x: number; z: number }, rotation: 0 | 2) => state.placement.check(pier, { tile, rotation }).problems.join()
    expect(problems({ x: 32, z: 44 }, 0)).toMatch(/shore facing the sea/)
    expect(problems(onShore(32), 2)).toMatch(/Turn it/)
    expect(problems(onShore(32), 0)).toBe('')
  })

  it('keeps the water in front clear of other buildings', () => {
    const { city } = seaside()
    expect(city.place(b('fishing-pier'), onShore(32), { free: true })).not.toBeNull()
    expect(city.canPlace(b('fishing-pier'), onShore(34))).toBe(true) // its own stretch of water
    // An Oil Refinery can't stand on the pier's water, but can further along.
    expect(city.canPlace(b('oil-refinery'), { x: 31, z: 47 })).toBe(false)
    expect(city.canPlace(b('oil-refinery'), { x: 35, z: 48 })).toBe(true)
  })
})

describe('fishing', () => {
  it('a Fishing Pier lands fish with every catch, and a Boatyard adds to it', () => {
    const state = seaside()
    const pier = state.city.place(b('fishing-pier'), onShore(32), { now: 0, free: true })!
    const seconds = pier.type.income!.seconds * 1000
    expect(state.city.production.collect(pier.id, seconds)).toBeGreaterThan(0)
    expect(state.city.products.fish).toBe(3)
    expect(state.city.place(b('boatyard'), { x: 36, z: 45 }, { free: true })).not.toBeNull()
    state.city.production.collect(pier.id, seconds * 2)
    expect(state.city.products.fish).toBe(3 + 4)
    // Landed fish counts for the quests and the Angler achievement.
    expect(state.quests.stat('fish')).toBe(7)
  })

  it('fish is on the Farmers’ Market’s list once there’s a pier', () => {
    const state = seaside()
    expect(makeableProducts(state.city, 20)).not.toContain('fish')
    state.city.place(b('fishing-pier'), onShore(32), { free: true })
    expect(makeableProducts(state.city, 20)).toContain('fish')
  })

  it('the Fish Market and Seafood Restaurant sell fish from their shelves', () => {
    const state = seaside()
    for (let x = 0; x < 8; x++) state.city.place(b('road'), at(x, 2), { free: true })
    const market = state.city.place(b('fish-market'), at(0, 0), { now: 0, free: true })!
    const restaurant = state.city.place(b('seafood-restaurant'), at(4, 0), { now: 0, free: true })!
    state.city.economy.changeProduct('fish', 30)
    expect(state.city.production.restock(market.id)).toBe(24) // shelves full
    expect(state.city.production.restock(restaurant.id)).toBe(6) // the rest
    expect(state.city.products.fish).toBe(0)
    expect(state.city.production.collect(market.id, 600_000)).toBeGreaterThan(0)
    expect(market.stock).toBe(24 - 3)
    expect(state.city.production.collect(restaurant.id, 600_000)).toBeGreaterThan(0)
    expect(restaurant.stock).toBe(6 - 4)
  })

  it('a shop takes what it sells off its shelves (a Deli: preserves, not the goods they were made from)', () => {
    const state = richGame()
    for (let x = 0; x < 4; x++) state.city.place(b('road'), at(x, 2), { free: true })
    const deli = state.city.place(b('deli'), at(0, 0), { now: 0, free: true })!
    state.city.economy.changeProduct('preserves', 9)
    state.city.production.restock(deli.id)
    const per = deli.type.goodsPerSale!
    state.city.production.collect(deli.id, 600_000)
    expect(deli.stock).toBe(9 - per)
  })
})

describe('the rest of the harbor', () => {
  it('the Ferry Terminal brings visitors', () => {
    const state = seaside()
    const before = state.tourism.report().arrivals
    state.city.place(b('road'), { x: 33, z: 44 }, { free: true })
    // The terminal is 3×2: on the shore at x 32–34, the road behind it.
    expect(state.city.place(b('ferry-terminal'), onShore(32), { free: true })).not.toBeNull()
    expect(state.tourism.report().arrivals).toBe(before + 25)
  })

  it('a harbor, its catch and its fish keep through a save', () => {
    const state = seaside()
    const pier = state.city.place(b('fishing-pier'), onShore(32), { now: 0, free: true })!
    state.city.place(b('beach-house'), onShore(36), { free: true, rotation: 0 })
    state.city.production.collect(pier.id, pier.type.income!.seconds * 1000)
    const fresh = reload(state)
    const ids = [...fresh.city.all()].map((x) => x.type.id)
    expect(ids).toContain('fishing-pier')
    expect(ids).toContain('beach-house')
    expect(fresh.city.products.fish).toBe(3)
    expect(fresh.quests.stat('fish')).toBe(3)
    // The water in front is still spoken for.
    expect(fresh.city.canPlace(b('oil-refinery'), { x: 31, z: 47 })).toBe(false)
  })

  it('the ferry is built with the modelling kit, out of the terminal’s footprint', () => {
    const kit = new Kit()
    KIT_MODELS.ferry(kit)
    const ferry = kit.build()
    expect(ferry.children.length).toBeGreaterThan(0)
  })
})
