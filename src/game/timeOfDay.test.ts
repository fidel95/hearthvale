import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { LIGHT, SUN_OFFSET } from './lighting'
import { SettingsStore } from './settings'
import { TimeOfDay, hourOf, lookAt } from './timeOfDay'

// A date today at this hour (18.5 is half past six in the evening).
const at = (hour: number) => {
  const date = new Date(2026, 11, 8, 0, 0, 0)
  date.setTime(date.getTime() + hour * 3600 * 1000)
  return date
}

// The total brightness of the lights in a look.
const brightness = (hour: number) => {
  const look = lookAt(hour)
  return look.sun.intensity + look.fill.intensity + look.sky.intensity
}

describe('Time of day', () => {
  it('lights midday exactly as the game always has been lit', () => {
    const noon = lookAt(12)
    expect(noon.sun.intensity).toBe(LIGHT.sun.intensity)
    expect(noon.sun.color.getHexString()).toBe(new THREE.Color(LIGHT.sun.color).getHexString())
    expect(noon.fill.intensity).toBe(LIGHT.fill.intensity)
    expect(noon.sky.intensity).toBe(LIGHT.sky.intensity)
    expect(noon.sun.height).toBeCloseTo(Math.asin(SUN_OFFSET.y / SUN_OFFSET.length()))
    expect(noon.background.getHexString()).toBe('9fd4f0')
    expect(noon.glow).toBe(0)
  })

  it('lights windows and lamps in the evening, and puts them out in the morning', () => {
    expect(lookAt(10).glow).toBe(0)
    expect(lookAt(19.25).glow).toBeGreaterThan(0.5)
    expect(lookAt(22).glow).toBe(1)
    expect(lookAt(3).glow).toBe(1)
    expect(lookAt(8).glow).toBe(0)
  })

  it('makes the night darker than the day, but never too dark to see', () => {
    expect(brightness(22)).toBeLessThan(brightness(12) * 0.6)
    expect(brightness(22)).toBeGreaterThan(1.5)
  })

  it('lowers the sun in the evening, for long golden shadows', () => {
    expect(lookAt(18).sun.height).toBeLessThan(lookAt(12).sun.height / 2)
  })

  it('changes gently: never a jump from one minute to the next, even at midnight', () => {
    // The biggest change in a minute, all day (checked once, at the end).
    let biggest = 0
    for (let minute = 0; minute < 24 * 60; minute++) {
      const a = lookAt(minute / 60)
      const b = lookAt((minute + 1) / 60)
      const colorStep = Math.abs(a.background.r - b.background.r) + Math.abs(a.background.g - b.background.g) + Math.abs(a.background.b - b.background.b)
      biggest = Math.max(biggest, Math.abs(a.sun.intensity - b.sun.intensity), Math.abs(a.glow - b.glow), colorStep)
    }
    expect(biggest).toBeLessThan(0.05)
  })

  it('reads the hour off a clock, minutes included', () => {
    expect(hourOf(at(18.5))).toBeCloseTo(18.5)
  })

  it('follows the clock, starting at the right hour at once', () => {
    const time = new TimeOfDay()
    time.update(0.016, at(21.5))
    expect(time.hour).toBeCloseTo(21.5)
    // A minute later, a minute on.
    time.update(0.016, at(21.5 + 1 / 60))
    expect(time.hour).toBeCloseTo(21.5 + 1 / 60, 4)
  })

  it('plays a new choice like a time-lapse, forward through the night to the morning', () => {
    const time = new TimeOfDay()
    time.update(0.016, at(22))
    time.choice = 'day'
    // Half a second later it's past midnight: going forward, not back through the evening.
    for (let i = 0; i < 30; i++) time.update(1 / 60, at(22))
    expect(time.hour).toBeGreaterThan(0)
    expect(time.hour).toBeLessThan(12)
    // A few seconds later it's midday.
    for (let i = 0; i < 180; i++) time.update(1 / 60, at(22))
    expect(time.hour).toBe(12)
    expect(time.look.glow).toBe(0)
  })

  it('steps back a little, instead of going all the way round the clock', () => {
    const time = new TimeOfDay()
    time.pinned = 12
    time.update(0.016)
    time.pinned = 11.9
    time.update(0.1)
    expect(time.hour).toBeCloseTo(11.9)
  })

  it('follows the clock unless the player chooses otherwise', () => {
    const settings = new SettingsStore()
    expect(settings.values.timeOfDay).toBe('clock')
    // Saves from before the setting existed get the default.
    settings.load({ alwaysGrid: true })
    expect(settings.values.timeOfDay).toBe('clock')
  })
})
