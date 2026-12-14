import { describe, expect, it } from 'vitest'
import { easeIn, easeOut, easeOutBack, leaveScale, sproutScale } from './motion'

// The easing curves things grow, shrink and roll with (motion.ts).

// The curve's value at 0, 0.01, 0.02, … 1.
const samples = (curve: (t: number) => number) => Array.from({ length: 101 }, (_, i) => curve(i / 100))

describe('easing curves', () => {
  it('start at 0 and end at 1', () => {
    for (const curve of [easeOutBack, easeOut, easeIn]) {
      expect(curve(0)).toBeCloseTo(0, 10)
      expect(curve(1)).toBeCloseTo(1, 10)
    }
  })

  it('stay put before the start and after the end', () => {
    expect(easeOut(-1)).toBe(0)
    expect(easeOut(2)).toBe(1)
    expect(easeOutBack(2)).toBeCloseTo(1, 10)
  })

  it('ease out back: overshoots by about 10%, then settles', () => {
    const top = Math.max(...samples(easeOutBack))
    expect(top).toBeGreaterThan(1.05)
    expect(top).toBeLessThan(1.15)
  })

  it('ease out: quick at first, never past the end, never backward', () => {
    const values = samples(easeOut)
    expect(easeOut(0.25)).toBeGreaterThan(0.6)
    expect(Math.max(...values)).toBeLessThanOrEqual(1)
    values.slice(1).forEach((v, i) => expect(v).toBeGreaterThanOrEqual(values[i]))
  })

  it('ease in: slow at first', () => {
    expect(easeIn(0.25)).toBeLessThan(0.1)
  })
})

describe('growing and shrinking', () => {
  it('a crop springs from its starting height to full height', () => {
    expect(sproutScale(0, 0.6)).toBeCloseTo(0.6, 10)
    expect(sproutScale(1, 0.6)).toBeCloseTo(1, 10)
    expect(Math.max(...samples((t) => sproutScale(t, 0.8)))).toBeGreaterThan(1) // a little past it
  })

  it('a removed building shrinks steadily to its last size', () => {
    const values = samples((t) => leaveScale(t, 0.3))
    expect(values[0]).toBe(1)
    expect(values[100]).toBeCloseTo(0.3, 10)
    values.slice(1).forEach((v, i) => expect(v).toBeLessThanOrEqual(values[i]))
  })
})
