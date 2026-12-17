import { describe, expect, it } from 'vitest'
import { QUALITY_LEVELS, QualityGovernor, drawingPixelRatio, scenePixelRatio, withTestOverrides } from './quality'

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

  it('starts with everything on, the soft shade where things meet included', () => {
    expect(QUALITY_LEVELS[0].ambientOcclusion).toBe(true)
    expect(QUALITY_LEVELS.slice(1).every((level) => !level.ambientOcclusion)).toBe(true)
  })

  it('steps down one level at a time while each step helps, and stops at the lowest', () => {
    const q = settled()
    expect(run(q, 16, 4)).toEqual(['high'])
    expect(run(q, 20, 4)).toEqual(['medium']) // faster, but still too slow
    expect(run(q, 25, 4)).toEqual(['low'])
    expect(run(q, 32, 4)).toEqual(['lowest'])
    expect(run(q, 40, 30)).toEqual([])
    expect(q.level).toBe(QUALITY_LEVELS.length - 1)
  })

  it('drops the soft shade first, at a frame rate the other levels would keep', () => {
    const q = settled()
    expect(run(q, 45, 5)).toEqual(['high'])
    expect(run(q, 45, 30)).toEqual([]) // fine without it
    expect(q.level).toBe(1)
  })

  it("goes back up and stays put when stepping down didn't make it any faster (a 30 fps cap)", () => {
    const q = settled()
    expect(run(q, 30, 4)).toEqual(['high'])
    expect(run(q, 30, 4)).toEqual(['best'])
    expect(run(q, 30, 60)).toEqual([])
    expect(q.level).toBe(0)
  })

  it('steps back up when there is room again, but gives up on a level that was too slow twice', () => {
    const q = settled()
    expect(run(q, 30, 4)).toEqual(['high'])
    expect(run(q, 60, 13)).toEqual(['best']) // smooth at high for 12 s or so: try best again
    expect(run(q, 30, 4)).toEqual(['high']) // too slow again (twice now)
    expect(run(q, 60, 60)).toEqual([]) // best isn't tried a third time
    expect(q.level).toBe(1)
  })

  it('ignores long pauses like a hidden tab', () => {
    const q = settled()
    for (let i = 0; i < 20; i++) expect(q.frame(5000)).toBeNull()
    expect(q.level).toBe(0)
  })
})

describe('Test links (?test=)', () => {
  const best = QUALITY_LEVELS[0]
  it('change nothing without ?test=', () => {
    expect(withTestOverrides(best, '')).toBe(best)
    expect(withTestOverrides(best, '?focus=1,2,3')).toBe(best)
  })
  it('turn off shadows, the soft shade, or set the pixels, one or several at once', () => {
    expect(withTestOverrides(best, '?test=noshadow').shadowMapSize).toBe(0)
    expect(withTestOverrides(best, '?test=noao').ambientOcclusion).toBe(false)
    expect(withTestOverrides(best, '?test=pr3').maxPixelRatio).toBe(3)
    const both = withTestOverrides(best, '?test=noao,pr1')
    expect([both.ambientOcclusion, both.maxPixelRatio, both.shadowMapSize]).toEqual([false, 1, best.shadowMapSize])
    expect(best.ambientOcclusion).toBe(true) // the level itself is left alone
  })
})

describe('Drawing sharpness', () => {
  it("is always the screen's own divided by a whole number, so the picture is never stretched unevenly", () => {
    // An iPhone (3 pixels per point): never 2, which drew stripes.
    expect(drawingPixelRatio(3, 2)).toBe(3)
    expect(drawingPixelRatio(3, 1.5)).toBe(1.5)
    expect(drawingPixelRatio(3, 1)).toBe(1)
    // A screen of 2: as the level allows.
    expect(drawingPixelRatio(2, 2)).toBe(2)
    expect(drawingPixelRatio(2, 1.5)).toBe(2)
    expect(drawingPixelRatio(2, 1)).toBe(1)
    // Screens at or under the cap draw at their own.
    expect(drawingPixelRatio(1, 2)).toBe(1)
    expect(drawingPixelRatio(1.25, 2)).toBe(1.25)
    // An odd ratio (some Android phones): its own, not an uneven 2.
    expect(drawingPixelRatio(2.625, 2)).toBe(2.625)
    for (const screen of [1, 1.5, 2, 2.625, 3, 4]) {
      for (const level of QUALITY_LEVELS) {
        const r = drawingPixelRatio(screen, level.maxPixelRatio)
        expect(Number.isInteger(Math.round((screen / r) * 1e6) / 1e6)).toBe(true)
      }
    }
  })

  it("draws the town itself no sharper than the level allows, even where the canvas is sharper", () => {
    // An iPhone at the top levels: a canvas of 3, the town drawn at 2 (2.25 times fewer pixels).
    expect(scenePixelRatio(3, 2)).toBe(2)
    expect(scenePixelRatio(2.625, 2)).toBe(2)
    // Where the canvas is already within the level's cap, the town matches it.
    expect(scenePixelRatio(3, 1.5)).toBe(1.5)
    expect(scenePixelRatio(2, 2)).toBe(2)
    expect(scenePixelRatio(2, 1.5)).toBe(1.5)
    expect(scenePixelRatio(1, 2)).toBe(1)
  })
})
