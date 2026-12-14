import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BUILDING_TYPES, BUILDINGS_BY_ID } from './buildings'
import { CHIMNEY, CHIMNEY_TOPS, chimneyKey, isSmoking, markChimneys, puffSize } from './chimneys'
import { GameState } from './GameState'
import { Kit } from './kit'
import { KIT_MODELS } from './kitModels'

// Smoke from real chimneys (chimneys.ts): where the chimneys are, and when
// a building smokes.

const type = (id: string) => BUILDINGS_BY_ID.get(id)!

// The chimney markers in a code-built model, as the game builds it.
function kitChimneys(name: string): THREE.Object3D[] {
  const kit = new Kit()
  KIT_MODELS[name](kit)
  return kit.build().children.filter((o) => o.name === CHIMNEY)
}

describe('chimney positions', () => {
  it('lists only models that buildings use', () => {
    for (const key of Object.keys(CHIMNEY_TOPS)) {
      expect(BUILDING_TYPES.some((t) => t.model && chimneyKey(t.model) === key), key).toBe(true)
    }
  })

  it('has chimneys for the homes, factories and Power Plant that have them', () => {
    for (const id of ['cottage', 'townhouse', 'family-house', 'modern-house', 'duplex', 'manor', 'apartment-block', 'cannery', 'textile-mill', 'furniture-workshop', 'power-plant']) {
      expect(CHIMNEY_TOPS[chimneyKey(type(id).model!)!]?.length, id).toBeGreaterThan(0)
    }
  })

  it('marks a loaded model, and copies of it keep the marks (every building is a copy)', () => {
    const model = new THREE.Group()
    markChimneys(model, '/hearthvale/models/industrial/building-m.glb')
    const copy = model.clone()
    const marks = copy.children.filter((o) => o.name === CHIMNEY)
    expect(marks).toHaveLength(3)
    expect(marks[0].position.toArray()).toEqual([0.329, 1.519, -0.4])
    expect(marks[0].userData.width).toBe(0.2)
  })

  it('leaves models without chimneys alone', () => {
    const model = new THREE.Group()
    markChimneys(model, '/models/suburban/building-type-h.glb') // the Bungalow has none
    markChimneys(model, 'kit:clock-tower')
    expect(model.children).toHaveLength(0)
  })

  it('marks the code-built chimneys on top of their chimneys, inside the lot', () => {
    for (const name of ['bakehouse', 'mountain-lodge', 'fishermans-cottage']) {
      const marks = kitChimneys(name)
      expect(marks, name).toHaveLength(1)
      const { x, y, z } = marks[0].position
      expect(y, name).toBeGreaterThan(1) // above the roof
      expect(Math.max(Math.abs(x), Math.abs(z)), name).toBeLessThan(1) // on its 2 × 2 lot
      expect(marks[0].userData.width, name).toBeGreaterThan(0.1)
    }
  })

  it('moves a marker with the rest of a part drawn inside within()', () => {
    const kit = new Kit()
    kit.within(2, 0, 0, 0, () => kit.chimney(0.1, 1, 0, 0.1))
    const mark = kit.build().children.find((o) => o.name === CHIMNEY)!
    expect(mark.position.x).toBeCloseTo(2.1, 5)
  })
})

describe('when buildings smoke', () => {
  // A town with a home, a factory and a Power Plant on a road.
  function town() {
    const state = new GameState()
    state.player.grantXp(100_000)
    state.city.economy.adjust(1_000_000)
    for (let x = 20; x < 32; x++) state.city.place(type('road'), { x, z: 25 }, { free: true })
    const home = state.city.place(type('cottage'), { x: 20, z: 23 }, { free: true })!
    const factory = state.city.place(type('cannery'), { x: 23, z: 23 }, { free: true })!
    const plant = state.city.place(type('power-plant'), { x: 27, z: 23 }, { free: true })!
    return { state, home, factory, plant }
  }

  it('smokes from homes and the Power Plant while they work', () => {
    const { state, home, plant } = town()
    expect(isSmoking(state.city, home, Date.now())).toBe(true)
    expect(isSmoking(state.city, plant, Date.now())).toBe(true)
    home.damaged = true // knocked crooked by a disaster: the fire's out until it's repaired
    expect(isSmoking(state.city, home, Date.now())).toBe(false)
  })

  it('smokes from a factory only while it makes a batch', () => {
    const { state, factory } = town()
    const now = Date.now()
    expect(isSmoking(state.city, factory, now)).toBe(false) // idle: no goods yet
    state.city.economy.changeGoods(20)
    expect(state.city.production.startBatch(factory.id, now)).toBe(true)
    expect(isSmoking(state.city, factory, now)).toBe(true) // working
    expect(isSmoking(state.city, factory, factory.readyAt + 1)).toBe(false) // done, waiting to be collected
  })

  it('puffs bigger from wider stacks, within limits', () => {
    expect(puffSize(0.1)).toBeCloseTo(1, 5) // a house chimney
    expect(puffSize(0.3)).toBeGreaterThan(puffSize(0.15))
    expect(puffSize(5)).toBe(2.2) // never a cloud that swamps the town
    expect(puffSize(0.01)).toBe(0.8) // never too small to see
  })
})
