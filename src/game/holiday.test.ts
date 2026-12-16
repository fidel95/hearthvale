import { describe, expect, it } from 'vitest'
import { edgeBulbs } from './HolidayLights'
import { holidayOn, inHolidays, isHolidayChoice } from './holiday'
import { SettingsStore } from './settings'

const day = (month: number, date: number) => new Date(2026, month, date, 12).getTime()

describe('The holidays', () => {
  it('run from 1 December to 6 January', () => {
    expect(inHolidays(day(10, 30))).toBe(false) // 30 November
    expect(inHolidays(day(11, 1))).toBe(true) // 1 December
    expect(inHolidays(day(11, 31))).toBe(true)
    expect(inHolidays(day(0, 6))).toBe(true) // Three Kings' Day
    expect(inHolidays(day(0, 7))).toBe(false)
    expect(inHolidays(day(6, 4))).toBe(false)
  })

  it('follow Settings: with the calendar, all year, or never', () => {
    expect(holidayOn('auto', day(11, 20))).toBe(true)
    expect(holidayOn('auto', day(6, 4))).toBe(false)
    expect(holidayOn('always', day(6, 4))).toBe(true)
    expect(holidayOn('off', day(11, 25))).toBe(false)
  })

  it('come on by themselves for old saves, and a damaged choice follows the calendar', () => {
    expect(isHolidayChoice('always')).toBe(true)
    expect(isHolidayChoice('sometimes')).toBe(false)
    const settings = new SettingsStore()
    settings.load({})
    expect(settings.values.holidayLights).toBe('auto')
    settings.load({ holidayLights: 'sometimes' as never })
    expect(settings.values.holidayLights).toBe('auto')
    settings.load({ holidayLights: 'off' })
    expect(settings.values.holidayLights).toBe('off')
  })
})

describe('Holiday lights on a roof', () => {
  const _ = NaN // nothing there

  it('go round the edge of the roof, one bulb on each outside side of a roof cell', () => {
    // A flat roof 2 cells across and 1 down, at height 1, with ground (0.1) round it.
    const heights = [
      [0.1, 0.1, 0.1, 0.1],
      [0.1, 1, 1, 0.1],
      [0.1, 0.1, 0.1, 0.1],
    ]
    const bulbs = edgeBulbs(heights, 0.5)
    // 2 cells: each has a top and a bottom side, and one outer end: 6 sides.
    expect(bulbs).toHaveLength(6)
    expect(bulbs.every((b) => b.h === 1)).toBe(true)
    // Between the roof and the ground, half way between the cells.
    expect(bulbs).toContainEqual({ u: 0.5, v: 1, h: 1 })
    expect(bulbs).toContainEqual({ u: 1, v: 0.5, h: 1 })
  })

  it('follow a sloping roof, and leave out what is low (a porch, the lawn) or missing', () => {
    // A gable: higher in the middle. The porch on the right is too low to count.
    const heights = [
      [_, 0.8, 0.8, _],
      [_, 1.2, 1.2, 0.3],
      [_, 0.8, 0.8, _],
    ]
    const bulbs = edgeBulbs(heights, 0.5)
    expect(bulbs.some((b) => b.h === 0.3)).toBe(false)
    expect(bulbs.filter((b) => b.h === 1.2)).toHaveLength(2) // the ends of the ridge
    expect(bulbs.filter((b) => b.h === 0.8)).toHaveLength(8) // the eaves' outer sides
  })

  it('give no bulbs to something with no roof', () => {
    expect(edgeBulbs([[0.1, 0.1], [_, 0.1]], 0.5)).toEqual([])
  })
})
