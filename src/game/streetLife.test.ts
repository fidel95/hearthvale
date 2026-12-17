import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BUILDINGS_BY_ID } from './buildings'
import { isBusy, STEAM_HOURS } from './chimneys'
import { setSeasonOnShow } from './liveState'
import { createStreetLife, hasStreetLife } from './streetLife'
import { lateness } from './windowGlow'
import { swayWeight } from './wind'

// A house's or shop's box on its lot: 80% of a 2 × 2 lot, set back a little.
const houseBox = () => new THREE.Box3(new THREE.Vector3(-0.8, 0, -0.86), new THREE.Vector3(0.8, 1, 0.74))

describe('street life', () => {
  it('comes to houses, shops and public buildings with flags, not to everything', () => {
    expect(hasStreetLife(BUILDINGS_BY_ID.get('cottage')!)).toBe(true)
    expect(hasStreetLife(BUILDINGS_BY_ID.get('bakery')!)).toBe(true)
    expect(hasStreetLife(BUILDINGS_BY_ID.get('town-hall')!)).toBe(true)
    expect(hasStreetLife(BUILDINGS_BY_ID.get('mountain-lodge')!)).toBe(false)
  })

  it('shows only the season on show at the door', () => {
    const life = createStreetLife(BUILDINGS_BY_ID.get('cottage')!, houseBox(), 2)!
    for (const season of ['spring', 'summer', 'fall', 'winter'] as const) {
      setSeasonOnShow(season)
      life.userData.animate(10)
      // The season's decorations are the groups shown; the others are hidden.
      const shown = life.children.filter((c) => c instanceof THREE.Group && c.visible && c.children.length > 0 && !c.children.some((m) => m.name))
      expect(shown.length, season).toBeGreaterThanOrEqual(1)
    }
  })

  it('keeps everything on its lot', () => {
    for (const id of ['cottage', 'manor', 'town-hall', 'school']) {
      const type = BUILDINGS_BY_ID.get(id)!
      for (let variant = 0; variant < 8; variant++) {
        const life = createStreetLife(type, houseBox(), variant)!
        life.userData.animate(3)
        const box = new THREE.Box3().setFromObject(life)
        if (box.isEmpty()) continue
        expect(box.max.x, id).toBeLessThanOrEqual(type.size.x / 2)
        expect(box.min.x, id).toBeGreaterThanOrEqual(-type.size.x / 2)
        expect(box.max.z, id).toBeLessThanOrEqual(type.size.z / 2)
      }
    }
  })
})

describe('busy hours and bedtime', () => {
  it('steams the bakery in the morning only', () => {
    expect(isBusy(STEAM_HOURS.bakery, 6)).toBe(true)
    expect(isBusy(STEAM_HOURS.bakery, 15)).toBe(false)
  })

  it('sends the town to bed late at night', () => {
    expect(lateness(19)).toBe(0)
    expect(lateness(23.5)).toBeCloseTo(0.5)
    expect(lateness(3)).toBe(1)
    expect(lateness(12)).toBe(0)
  })
})

describe('wind', () => {
  it('holds a thing still at its foot and sways its top', () => {
    expect(swayWeight('sway', 0)).toBe(0)
    expect(swayWeight('sway', 1)).toBe(1)
    expect(swayWeight('flap', 0.3)).toBe(1)
  })
})
