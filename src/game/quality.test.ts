import { describe, expect, it } from 'vitest'
import { QUALITY_LEVELS, QualityGovernor } from './quality'

// Feed the governor `seconds` of frames at a steady frame rate, and list the
// levels it changes to.
const run = (q: QualityGovernor, fps: number, seconds: number) => {
  const changes = []
  for (let i = 0; i < fps * seconds; i++) {
    const level = q.frame(1000 / fps)
    if (level) changes.push(level.name)
  }
  return changes
}

// A game that has opened and settled, so it's judging frames.
const settled = () => {
  const q = new QualityGovernor()
  run(q, 60, 6)
  return q
}

describe('QualityGovernor', () => {
  it('keeps full quality when the game runs smoothly', () => {
    expect(run(new QualityGovernor(), 60, 30)).toEqual([])
  })

  it("doesn't judge the slow first seconds while the game is opening", () => {
    const q = new QualityGovernor()
    expect(run(q, 20, 5)).toEqual([])
    expect(run(q, 60, 30)).toEqual([])
    expect(q.level).toBe(0)
  })

  it('steps down one level at a time while each step helps, and stops at the lowest', () => {
    const q = settled()
    expect(run(q, 20, 4)).toEqual(['medium'])
    expect(run(q, 25, 4)).toEqual(['low']) // faster, but still too slow
    expect(run(q, 30, 4)).toEqual(['lowest'])
    expect(run(q, 36, 30)).toEqual([])
    expect(q.level).toBe(QUALITY_LEVELS.length - 1)
  })

  it("goes back up and stays put when stepping down didn't make it any faster (a 30 fps cap)", () => {
    const q = settled()
    expect(run(q, 30, 4)).toEqual(['medium'])
    expect(run(q, 30, 4)).toEqual(['high'])
    expect(run(q, 30, 60)).toEqual([])
    expect(q.level).toBe(0)
  })

  it('steps back up when there is room again, but gives up on a level that was too slow twice', () => {
    const q = settled()
    expect(run(q, 30, 4)).toEqual(['medium'])
    expect(run(q, 60, 13)).toEqual(['high']) // smooth at medium for 12 s or so: try high again
    expect(run(q, 30, 4)).toEqual(['medium']) // too slow again (twice now)
    expect(run(q, 60, 60)).toEqual([]) // high isn't tried a third time
    expect(q.level).toBe(1)
  })

  it('ignores long pauses like a hidden tab', () => {
    const q = settled()
    for (let i = 0; i < 20; i++) expect(q.frame(5000)).toBeNull()
    expect(q.level).toBe(0)
  })
})
