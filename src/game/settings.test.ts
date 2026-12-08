import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, SettingsStore } from './settings'

describe('SettingsStore', () => {
  it('fills in admin settings missing from older saves', () => {
    const store = new SettingsStore()
    store.load({ alwaysGrid: true })
    expect(store.values.alwaysGrid).toBe(true)
    expect(store.values.admin).toEqual(DEFAULT_SETTINGS.admin)
    store.load({ admin: { enabled: true } as never })
    expect(store.values.admin).toEqual({ ...DEFAULT_SETTINGS.admin, enabled: true })
  })

  it('keeps the miniature look off unless the player switches it on', () => {
    const store = new SettingsStore()
    expect(store.values.tiltShift).toBe(false)
    // Saves from before the setting existed get it off too.
    store.load({ alwaysGrid: true })
    expect(store.values.tiltShift).toBe(false)
    store.load({ tiltShift: true })
    expect(store.values.tiltShift).toBe(true)
  })
})
