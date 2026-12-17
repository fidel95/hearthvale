import { describe, expect, it } from 'vitest'
import { AMBITIONS, AMBITIONS_LEVEL, HAPPY_TOWN_PEOPLE, ambitionProgress, newlyReached, type AmbitionFacts } from './ambitions'
import { BUILDINGS_BY_ID } from './buildings'
import { KIT_MODELS } from './kitModels'

const none: AmbitionFacts = { population: 0, happiness: 0, earned: 0, lots: 0, mastered: 0, upgrades: 0, harvests: 0, made: 0, helps: 0, sets: 0 }

describe('Ambitions', () => {
  it('are all different, and every monument is a real prize decoration with a model', () => {
    expect(new Set(AMBITIONS.map((a) => a.id)).size).toBe(AMBITIONS.length)
    const trophies = AMBITIONS.flatMap((a) => (a.trophy ? [a.trophy] : []))
    expect(trophies.length).toBe(3)
    for (const id of trophies) {
      const type = BUILDINGS_BY_ID.get(id)
      expect(type?.prize).toBe('Ambitions')
      expect(KIT_MODELS[id]).toBeTypeOf('function')
    }
  })

  it('open at their level, and each is reached once', () => {
    const facts = { ...none, population: 1500 }
    expect(newlyReached(AMBITIONS_LEVEL - 1, new Set(), facts)).toEqual([])
    expect(newlyReached(AMBITIONS_LEVEL, new Set(), facts).map((a) => a.id)).toEqual(['big-city'])
    expect(newlyReached(AMBITIONS_LEVEL, new Set(['big-city']), facts)).toEqual([])
  })

  it("happiness only counts in a big town", () => {
    const happy = AMBITIONS.find((a) => a.id === 'happy')!
    expect(ambitionProgress(happy, { ...none, population: HAPPY_TOWN_PEOPLE - 1, happiness: 1 })).toBe(0)
    expect(ambitionProgress(happy, { ...none, population: HAPPY_TOWN_PEOPLE, happiness: 0.93 })).toBe(90) // capped at the goal
  })
})
