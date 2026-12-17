import { describe, expect, it } from 'vitest'
import { doorOpenness, findFrontDoor, nextVisitIn } from './doors'
import type { WindowRect } from './windowFinder'

const rect = (face: WindowRect['face'], plane: number, a0: number, a1: number, y0: number, y1: number): WindowRect => ({ face, plane, a0, a1, y0, y1 })

describe('Front doors', () => {
  it('finds the door on the front wall, not the back door or a shop window', () => {
    // The family house: a door at the back and one at the front.
    const house = [rect('-z', -0.48, -0.09, 0.09, 0, 0.33), rect('+z', 0.5, -0.09, 0.09, 0, 0.33)]
    expect(findFrontDoor(house)).toEqual(house[1])
    // A shop front painted from the door's swatch: far too wide for a door.
    expect(findFrontDoor([rect('+z', 0.65, -0.78, 0.7, 0, 0.74)])).toBeNull()
    // Up a wall (a high window), not on the ground.
    expect(findFrontDoor([rect('+z', 0.5, 0, 0.15, 0.5, 0.8)])).toBeNull()
  })

  it('swings open, stays a moment, and shuts', () => {
    expect(doorOpenness(-1)).toBe(0)
    expect(doorOpenness(0.2)).toBeGreaterThan(0)
    expect(doorOpenness(1)).toBe(1)
    expect(doorOpenness(2.2)).toBeLessThan(1)
    expect(doorOpenness(5)).toBe(0)
  })

  it('shops get customers by day, houses now and then, nobody at night', () => {
    expect(nextVisitIn('shop', 12, 0.5)).toBeLessThan(nextVisitIn('home', 12, 0.5))
    expect(nextVisitIn('shop', 23, 0.5)).toBe(Infinity)
    expect(nextVisitIn('home', 3, 0.5)).toBe(Infinity)
  })
})
