import { describe, expect, it } from 'vitest'
import type { PlacedBuilding } from './City'
import { BUILDING_TYPES } from './buildings'
import { castsContactShadow } from './contactShadows'

// Only the type matters for this question, so a building is just its type here.
const placed = (test: (t: (typeof BUILDING_TYPES)[number]) => boolean) => ({ type: BUILDING_TYPES.find(test)! }) as PlacedBuilding

describe('Contact shadows', () => {
  it('shade the ground round things that stand up, like homes', () => {
    expect(castsContactShadow(placed((t) => t.id === 'cottage'))).toBe(true)
  })

  it("leave out what lies flat: roads, farm plots and decorations like trees and parks", () => {
    expect(castsContactShadow(placed((t) => t.category === 'road'))).toBe(false)
    expect(castsContactShadow(placed((t) => t.id === 'farm-plot'))).toBe(false)
    expect(castsContactShadow(placed((t) => t.id === 'oak-tree'))).toBe(false)
  })
})
