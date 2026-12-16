import { describe, expect, it } from 'vitest'
import { BODY, bodyBlocked, clampPitch, MAX_PITCH, moveWithWalls, stickInput, walkDirection } from './walkRules'

// A wall along x = 1: everything at x ≥ 1 is solid.
const wall = (x: number) => x >= 1

describe('Walking about', () => {
  it('walks freely where nothing is in the way', () => {
    const end = moveWithWalls(0, 0, 0.5, 0.2, () => false)
    expect(end.x).toBeCloseTo(0.5)
    expect(end.z).toBeCloseTo(0.2)
  })

  it('stops at a wall, a body-width short of it', () => {
    const end = moveWithWalls(0, 0, 3, 0, (x) => wall(x))
    expect(end.x).toBeLessThan(1 - BODY + 1e-9)
    expect(end.x).toBeGreaterThan(1 - BODY - 0.05)
  })

  it('slides along a wall walked into at an angle, instead of stopping dead', () => {
    const end = moveWithWalls(0, 0, 3, 2, (x) => wall(x))
    expect(end.z).toBeCloseTo(2)
    expect(end.x).toBeLessThan(1)
  })

  it('never jumps through a thin fence, however big the step', () => {
    const fence = (x: number) => x > 2 && x < 2.02
    expect(moveWithWalls(0, 0, 10, 0, (x) => fence(x)).x).toBeLessThan(2)
  })

  it('feels for walls all round the body, not just under its middle', () => {
    expect(bodyBlocked(1 - BODY / 2, 0, (x) => wall(x))).toBe(true)
    expect(bodyBlocked(1 - BODY * 1.5, 0, (x) => wall(x))).toBe(false)
  })

  it('goes the way you face: ahead, to the right, and no faster diagonally', () => {
    const ahead = walkDirection(0, 1, 0)
    expect(ahead.x).toBeCloseTo(0)
    expect(ahead.z).toBeCloseTo(-1) // the camera looks toward -z
    const right = walkDirection(0, 0, 1)
    expect(right.x).toBeCloseTo(1)
    expect(right.z).toBeCloseTo(0)
    const turned = walkDirection(Math.PI / 2, 1, 0) // turned left a quarter: ahead is -x
    expect(turned.x).toBeCloseTo(-1)
    const diagonal = walkDirection(0, 1, 1)
    expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(1)
  })

  it('reads the stick: up is ahead, a dead zone in the middle, and no more than all the way', () => {
    expect(stickInput(0, -48, 48)).toEqual({ forward: 1, right: 0 })
    expect(stickInput(2, 1, 48)).toEqual({ forward: 0, right: 0 })
    const far = stickInput(200, 0, 48)
    expect(far.right).toBeCloseTo(1)
    expect(stickInput(0, 24, 48).forward).toBeCloseTo(-0.5)
  })

  it("can't look up or down past the limit", () => {
    expect(clampPitch(5)).toBe(MAX_PITCH)
    expect(clampPitch(-5)).toBe(-MAX_PITCH)
    expect(clampPitch(0.3)).toBe(0.3)
  })
})
