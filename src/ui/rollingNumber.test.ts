import { describe, expect, it } from 'vitest'
import { HOLD_MS, ROLL_MS, RollingNumber } from './rollingNumber'

// The top bar's numbers rolling to new values, and waiting for the icons
// flying to them (rollingNumber.ts).

// A counter, and what's on "screen" (the last number it wrote).
function counter(start: number) {
  const screen = { value: -1 }
  const roll = new RollingNumber((n) => (screen.value = n), start)
  return { roll, screen }
}

describe('RollingNumber', () => {
  it('shows its first number at once', () => {
    expect(counter(250).screen.value).toBe(250)
  })

  it('rolls to a new number, quickly at first, and lands on it exactly', () => {
    const { roll, screen } = counter(100)
    roll.set(200)
    expect(screen.value).toBe(100) // nothing moves until the next frame
    expect(roll.update(0)).toBe(true) // it starts: bump the counter
    roll.update(ROLL_MS / 2)
    expect(screen.value).toBeGreaterThan(150) // past halfway at half time (it eases out)
    expect(screen.value).toBeLessThan(200)
    roll.update(ROLL_MS)
    expect(screen.value).toBe(200)
  })

  it('rolls down too, when coins are spent', () => {
    const { roll, screen } = counter(500)
    roll.set(300)
    roll.update(0)
    roll.update(ROLL_MS + 1)
    expect(screen.value).toBe(300)
  })

  it('waits for the icons flying to it, then rolls when they land', () => {
    const { roll, screen } = counter(100)
    roll.set(125) // collected: the number changes...
    roll.hold(0) // ...and coins set off for the counter in the same moment
    roll.update(16)
    roll.update(500)
    expect(screen.value).toBe(100) // still the old number while they fly
    roll.release() // they've landed
    expect(roll.update(800)).toBe(false) // no second bump: the landing coins bumped it
    roll.update(800 + ROLL_MS)
    expect(screen.value).toBe(125)
  })

  it('works whichever comes first, the change or the icons', () => {
    const { roll, screen } = counter(100)
    roll.hold(0)
    roll.set(140)
    roll.update(16)
    expect(screen.value).toBe(100)
    roll.release()
    roll.update(32)
    roll.update(32 + ROLL_MS)
    expect(screen.value).toBe(140)
  })

  it('waits for every flight, then rolls to the total', () => {
    const { roll, screen } = counter(0)
    roll.hold(0)
    roll.set(10)
    roll.hold(10)
    roll.set(30)
    roll.release()
    roll.update(100)
    expect(screen.value).toBe(0) // one flight still on its way
    roll.release()
    roll.update(200)
    roll.update(200 + ROLL_MS)
    expect(screen.value).toBe(30)
  })

  it('never waits longer than HOLD_MS for icons that never land', () => {
    const { roll, screen } = counter(100)
    roll.set(150)
    roll.hold(0)
    roll.update(HOLD_MS - 1)
    expect(screen.value).toBe(100)
    roll.update(HOLD_MS + 1) // gave up waiting: rolls now
    roll.update(HOLD_MS + 1 + ROLL_MS)
    expect(screen.value).toBe(150)
  })

  it('turns smoothly to a newer number from wherever it is', () => {
    const { roll, screen } = counter(0)
    roll.set(100)
    roll.update(0)
    roll.update(ROLL_MS / 2)
    const halfway = screen.value
    roll.set(1000) // more coins before the first roll finished
    roll.update(ROLL_MS / 2 + 16)
    expect(screen.value).toBeGreaterThanOrEqual(halfway) // no jump back to the start
    roll.update(ROLL_MS * 2)
    expect(screen.value).toBe(1000)
  })

  it('changes at once with Reduce motion', () => {
    const { roll, screen } = counter(100)
    roll.instant = true
    roll.set(180)
    expect(roll.update(0)).toBe(true)
    expect(screen.value).toBe(180)
    expect(roll.update(16)).toBe(false) // nothing new: no bump
  })
})
