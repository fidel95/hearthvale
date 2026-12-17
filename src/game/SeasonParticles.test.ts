import { describe, expect, it } from 'vitest'
import { airKind } from './SeasonParticles'

describe('Season particles', () => {
  it('fills the air to suit the season and the hour', () => {
    expect(airKind('spring', 0)).toBe('petals')
    expect(airKind('fall', 1)).toBe('leaves')
    expect(airKind('summer', 1)).toBe('fireflies')
    // Fireflies only once it's getting dark; winter has its snow instead.
    expect(airKind('summer', 0)).toBeNull()
    expect(airKind('winter', 1)).toBeNull()
  })
})
