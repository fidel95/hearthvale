import { describe, expect, it } from 'vitest'
import { BUILDINGS_BY_ID, BUILDING_TYPES } from './buildings'
import { GameState } from './GameState'
import { SaveSystem } from './SaveSystem'
import { FACTORY_LEVEL, HARBOR_LEVEL, LESSONS, TUTORIAL, type TutorialSave } from './tutorial'

// Test plan: the tutorial's second chapter. The first time the town pays a
// tax, reaches the harbor's level or reaches the factories' level, the coach
// gives a short lesson on it. Lessons wait for the first chapter, come one at
// a time, can each be skipped, are saved, and towns that already had those
// parts open (saves from before lessons) don't get them.

// Somewhere empty to build, away from the starting town (around 27–33).
const at = (x: number, z: number) => ({ x: 20 + x, z: 20 + z })

// A started town with the first chapter out of the way (skipped), as most
// players are by the time a lesson comes, at the given level.
function town(level = 1) {
  const state = new GameState()
  state.seedNewTown(0)
  state.tutorial.skip()
  if (level > 1) state.player.setLevel(level)
  return state
}

// Put a building in the town (free: the money isn't what's being tested). A
// Fishing Pier has to face the sea, so it goes on the coast south-east of the
// start, on a lot bought for it (the same spot as in harbor.test.ts).
function build(state: GameState, id: string, tile = at(0, 0)) {
  if (id === 'fishing-pier') {
    tile = { x: 32, z: 45 } // its front row is the last row of land
    if (!state.city.ownsTile(tile)) {
      state.city.economy.adjust(100_000)
      expect(state.city.buyLot({ x: 3, z: 4 })).toBe(true)
    }
  }
  const placed = state.city.place(BUILDINGS_BY_ID.get(id)!, tile, { free: true })
  expect(placed, `${id} placed`).not.toBeNull()
  return placed!
}

// The town's first tax payment: a quarter's sales tax, sent in at the end of March.
function payFirstTax(state: GameState) {
  state.taxes.salesTaxHeld = 12
  state.taxes.endOfMonth(2)
}

// Save and load, through JSON as the save is stored.
function reload(state: GameState, change: (save: ReturnType<SaveSystem['toSave']>) => void = () => {}) {
  const save = JSON.parse(JSON.stringify(new SaveSystem(state).toSave()))
  change(save)
  const loaded = new GameState()
  new SaveSystem(loaded).load(save)
  return loaded
}

const lessonsSaved = (state: GameState) => new SaveSystem(state).toSave().tutorial.lessons

describe('Tutorial lessons: when each one starts', () => {
  it('open at the levels the Build menu uses, so what they ask for is there to build', () => {
    const levels = (test: (t: (typeof BUILDING_TYPES)[number]) => boolean) => BUILDING_TYPES.filter(test).map((t) => t.unlockLevel)
    expect(HARBOR_LEVEL).toBe(Math.min(...levels((t) => t.harbor === true)))
    expect(BUILDINGS_BY_ID.get('fishing-pier')!.unlockLevel).toBe(HARBOR_LEVEL) // the harbor lesson asks for one
    expect(BUILDINGS_BY_ID.get('cannery')!.unlockLevel).toBe(FACTORY_LEVEL) // the factories lesson asks for one
    expect(HARBOR_LEVEL).toBe(9)
    expect(FACTORY_LEVEL).toBe(12)
  })

  it('every step has its own id, in either chapter (the UI completes steps by id)', () => {
    const ids = [...TUTORIAL, ...LESSONS.flatMap((l) => l.steps)].map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('the harbor lesson starts at its level, asks for a Fishing Pier, then explains', () => {
    const state = town(HARBOR_LEVEL - 1)
    expect(state.tutorial.current).toBeNull() // not open yet
    state.player.setLevel(HARBOR_LEVEL)
    expect(state.tutorial.currentLesson).toBe('harbor')
    expect(state.tutorial.current?.id).toBe('harbor-pier')
    expect(state.tutorial.current?.info).toBeFalsy() // done by building, not by "Got it"
    build(state, 'fishing-pier')
    expect(state.tutorial.current?.id).toBe('harbor-fish')
    expect(state.tutorial.current?.info).toBe(true)
    state.tutorial.complete('harbor-fish') // "Got it"
    expect(state.tutorial.current).toBeNull()
    expect(state.tutorial.currentLesson).toBeNull()
  })

  it('the factories lesson wants a factory: a Coal Mine (industry, but no products) is not one', () => {
    const state = town(FACTORY_LEVEL)
    state.tutorial.skip() // the harbor's lesson (open too) goes first
    expect(state.tutorial.current?.id).toBe('factories-build')
    build(state, 'coal-mine')
    expect(state.tutorial.current?.id).toBe('factories-build')
    build(state, 'cannery', at(0, 6))
    expect(state.tutorial.current?.id).toBe('factories-batch')
  })

  it('the taxes lesson starts with the first tax paid, and opening the tax books does its first step', () => {
    const state = town()
    expect(state.taxes.hasPaid).toBe(false)
    expect(state.tutorial.current).toBeNull()
    payFirstTax(state)
    expect(state.taxes.hasPaid).toBe(true)
    expect(state.tutorial.current?.id).toBe('taxes-books')
    state.tutorial.complete('quests') // another screen: not this step
    expect(state.tutorial.current?.id).toBe('taxes-books')
    state.tutorial.complete('taxes-books') // the game reports the tax books opening
    expect(state.tutorial.current?.id).toBe('taxes-day')
    state.tutorial.complete('taxes-day')
    expect(state.tutorial.current).toBeNull()
  })

  it('…or with the first Tax Day bill, for a town whose shops have sold nothing', () => {
    const state = town()
    build(state, 'bakery') // something worth some property tax
    for (let month = 0; month < 11; month++) state.taxes.endOfMonth(month)
    expect(state.tutorial.current).toBeNull() // no sales: no quarterly payment
    state.taxes.endOfMonth(11) // Tax Day
    expect(state.taxes.lastReturn!.amountDue).toBeGreaterThan(0)
    expect(state.tutorial.current?.id).toBe('taxes-books')
  })
})

describe('Tutorial lessons: taking turns', () => {
  it('wait for the first chapter, then come straight after it', () => {
    const state = new GameState()
    state.seedNewTown(0)
    state.player.setLevel(HARBOR_LEVEL) // say, with the admin tools
    expect(state.tutorial.inFirstChapter).toBe(true)
    expect(state.tutorial.current?.id).toBe(TUTORIAL[0].id) // the first chapter keeps the card
    expect(state.tutorial.currentLesson).toBeNull()
    expect(lessonsSaved(state)).toEqual({ done: [] }) // and the lesson hasn't started behind it

    // Finished the ordinary way: the lesson comes next.
    state.tutorial.load({ step: TUTORIAL.length - 1, skipped: false, lessons: { done: [] } })
    expect(state.tutorial.current?.id).toBe('done')
    state.tutorial.complete('done')
    expect(state.tutorial.inFirstChapter).toBe(false)
    expect(state.tutorial.current?.id).toBe('harbor-pier')
  })

  it('come one at a time, in order; Skip skips just the lesson on the card', () => {
    const state = town(FACTORY_LEVEL)
    payFirstTax(state)
    // All three are open, but the harbor's started first (at its level).
    expect(state.tutorial.currentLesson).toBe('harbor')
    state.tutorial.skip()
    expect(state.tutorial.currentLesson).toBe('taxes') // the list's order from here
    state.tutorial.skip()
    expect(state.tutorial.currentLesson).toBe('factories')
    state.tutorial.skip()
    expect(state.tutorial.current).toBeNull()
    // Skipped is done: more level-ups and taxes don't bring them back.
    state.player.setLevel(FACTORY_LEVEL + 2)
    payFirstTax(state)
    expect(state.tutorial.current).toBeNull()
    expect(lessonsSaved(state)).toEqual({ done: ['harbor', 'taxes', 'factories'] })
  })

  it('pass over a step already done: a pier built before the lesson came', () => {
    const state = town(HARBOR_LEVEL - 1)
    build(state, 'fishing-pier') // (admin tools, or a pier from storage)
    state.player.setLevel(HARBOR_LEVEL)
    expect(state.tutorial.current?.id).toBe('harbor-fish')
    // A Cannery put up while the harbor's lesson is on the card counts too.
    state.player.setLevel(FACTORY_LEVEL)
    build(state, 'cannery', at(0, 6))
    state.tutorial.complete('harbor-fish')
    expect(state.tutorial.current?.id).toBe('factories-batch')
  })

  it('"in the first chapter" is only the first chapter (the daily gift waits for it, not for lessons)', () => {
    const state = town(HARBOR_LEVEL)
    expect(state.tutorial.current).not.toBeNull() // a lesson's on the card...
    expect(state.tutorial.inFirstChapter).toBe(false) // ...but the first chapter is over
  })

  it('Help → Replay starts the first chapter again; the lessons keep their place', () => {
    const state = town(HARBOR_LEVEL)
    payFirstTax(state)
    state.tutorial.skip() // the harbor's lesson, skipped
    state.tutorial.complete('taxes-books') // the taxes lesson, half done
    expect(state.tutorial.current?.id).toBe('taxes-day')
    state.tutorial.replay()
    expect(state.tutorial.current?.id).toBe(TUTORIAL[0].id)
    expect(state.tutorial.currentLesson).toBeNull()
    state.tutorial.skip() // "Skip tutorial" skips the first chapter...
    expect(state.tutorial.current?.id).toBe('taxes-day') // ...and the lesson carries on where it was
    state.tutorial.complete('taxes-day')
    expect(state.tutorial.current).toBeNull() // the skipped one stays skipped
  })
})

describe('Tutorial lessons in saves', () => {
  it('a lesson under way carries on at the same step after a reload', () => {
    const state = town(HARBOR_LEVEL)
    build(state, 'fishing-pier')
    expect(lessonsSaved(state)).toEqual({ done: [], current: { id: 'harbor', step: 1 } })
    const loaded = reload(state)
    expect(loaded.tutorial.current?.id).toBe('harbor-fish')
    loaded.tutorial.complete('harbor-fish')
    expect(reload(loaded).tutorial.current).toBeNull() // finished stays finished
  })

  it('a lesson that came due while the first chapter was on still comes, after a reload', () => {
    const state = new GameState()
    state.seedNewTown(0)
    state.player.setLevel(HARBOR_LEVEL) // due, but the first chapter has the card
    const loaded = reload(state)
    expect(loaded.tutorial.current?.id).toBe(TUTORIAL[0].id)
    loaded.tutorial.skip()
    expect(loaded.tutorial.current?.id).toBe('harbor-pier')
  })

  it("passes over a step already done in a saved town (the town's checked on loading)", () => {
    const state = town(HARBOR_LEVEL)
    build(state, 'fishing-pier')
    const loaded = reload(state, (save) => {
      // The saved lesson says "build a pier", but the town has one.
      save.tutorial.lessons = { done: [], current: { id: 'harbor', step: 0 } }
    })
    expect(loaded.tutorial.current?.id).toBe('harbor-fish')
  })

  it('from before lessons: parts already open get none, and ones that open later still do', () => {
    // A town from before this version: level 10, taxes paid, and no `lessons`.
    const state = town(HARBOR_LEVEL + 1)
    payFirstTax(state)
    const loaded = reload(state, (save) => {
      delete (save.tutorial as TutorialSave).lessons
    })
    expect(loaded.tutorial.current).toBeNull() // nothing shown
    expect(lessonsSaved(loaded)).toEqual({ done: ['taxes', 'harbor'] }) // and written down from now on
    loaded.player.setLevel(FACTORY_LEVEL)
    expect(loaded.tutorial.currentLesson).toBe('factories') // a part opening later: its lesson comes
  })

  it('from before lessons, with the first chapter still going: open parts are still not taught', () => {
    const state = new GameState()
    state.seedNewTown(0)
    state.player.setLevel(HARBOR_LEVEL)
    const loaded = reload(state, (save) => {
      delete (save.tutorial as TutorialSave).lessons
    })
    loaded.tutorial.skip()
    expect(loaded.tutorial.current).toBeNull()
  })

  it("damaged lessons in a save: unknown names and impossible steps aren't trusted", () => {
    const state = town(HARBOR_LEVEL)
    const odd = (lessons: unknown) =>
      reload(state, (save) => {
        ;(save.tutorial as { lessons?: unknown }).lessons = lessons
      })
    // Not a list: treated as a save from before lessons (the harbor's open, so no lesson).
    expect(odd({ done: 'harbor' }).tutorial.current).toBeNull()
    expect(odd(42).tutorial.current).toBeNull()
    // Unknown names are dropped, and a step that can't be is ignored: the harbor's lesson starts afresh.
    for (const current of [{ id: 'volcano', step: 0 }, { id: 'harbor', step: -1 }, { id: 'harbor', step: 0.5 }, null]) {
      const loaded = odd({ done: ['volcano'], current })
      expect(loaded.tutorial.current?.id).toBe('harbor-pier')
      expect(lessonsSaved(loaded)?.done).toEqual([])
    }
    // A step past the lesson's end: the lesson is finished.
    expect(odd({ done: [], current: { id: 'harbor', step: 9 } }).tutorial.current).toBeNull()
  })
})

describe('Tutorial lessons and tips', () => {
  it('a lesson puts away the tip about the same thing', () => {
    const state = town(HARBOR_LEVEL)
    expect(state.tutorial.currentLesson).toBe('harbor')
    expect(state.tips.toSave()).toContain('harbor')
    state.tutorial.skip()
    for (const id of state.tips.toSave()) state.tips.dismiss(id)
    // However many tips are read, the harbor's never comes up.
    for (let i = 0; i < 10; i++) {
      const tip = state.tips.current()
      expect(tip?.id).not.toBe('harbor')
      if (tip) state.tips.dismiss(tip.id)
    }
  })

  it("the taxes lesson has no tip, and doesn't add a name to the tips read", () => {
    const state = town()
    payFirstTax(state)
    expect(state.tutorial.currentLesson).toBe('taxes')
    expect(state.tips.toSave()).not.toContain('taxes')
  })

  it("no tip while a lesson is on the card (they share the coach's spot)", () => {
    const state = town(3) // events are open: a tip is ready
    expect(state.tips.current()).not.toBeNull()
    payFirstTax(state)
    expect(state.tips.current()).toBeNull()
    state.tutorial.skip()
    expect(state.tips.current()).not.toBeNull()
  })

  it('a town from before lessons still gets the harbor tip (it had no lesson)', () => {
    const state = town(HARBOR_LEVEL)
    const loaded = reload(state, (save) => {
      delete (save.tutorial as TutorialSave).lessons
      save.tips = ['happiness', 'finances', 'events', 'tourism'] // the ones before it, read
    })
    expect(loaded.tutorial.current).toBeNull()
    expect(loaded.tips.current()?.id).toBe('harbor')
  })
})
