import { describe, expect, it } from 'vitest'
import { BUILDINGS_BY_ID } from './buildings'
import { City } from './City'
import { CROPS_BY_ID, cropState } from './crops'
import { GameState } from './GameState'
import { SAVE_VERSION } from './save'
import { SaveSystem } from './SaveSystem'
import { TUTORIAL, Tutorial } from './tutorial'
import { Services } from './Services'

const at = (x: number, z: number) => ({ x: 20 + x, z: 20 + z })

describe('Tutorial', () => {
  it('moves on when the player does what each step asks', () => {
    const city = new City()
    const tutorial = new Tutorial(city)
    expect(tutorial.current?.id).toBe('camera')
    tutorial.complete('camera') // the game reports a pan or zoom
    expect(tutorial.current?.id).toBe('collect')
    const home = city.place(BUILDINGS_BY_ID.get('cottage')!, at(0, 0), { now: 0, free: true })!
    city.production.collect(home.id, 30_000)
    expect(tutorial.current?.id).toBe('harvest')
    const plot = city.place(BUILDINGS_BY_ID.get('farm-plot')!, at(4, 0), { free: true })!
    city.production.plant(plot.id, CROPS_BY_ID.get('strawberries')!, { now: 0, free: true })
    city.production.harvest(plot.id, 60_000)
    expect(tutorial.current?.id).toBe('plant')
  })

  it('finishes UI steps when told, and can be skipped', () => {
    const tutorial = new Tutorial(new City())
    tutorial.load({ step: TUTORIAL.findIndex((s) => s.id === 'quests'), skipped: false })
    tutorial.complete('build') // not the current step: ignored
    expect(tutorial.current?.id).toBe('quests')
    tutorial.complete('quests')
    expect(tutorial.current?.id).toBe('land')
    tutorial.complete('land') // "Got it"
    expect(tutorial.current?.id).toBe('done')
    tutorial.skip()
    expect(tutorial.current).toBeNull()
  })
})

// Found by playing a new town: the strawberries ripen before the coach asks
// for them, and tapping 🍓 first used to leave the coach saying "Your
// strawberries are almost ripe" over an empty plot until a whole new crop grew.
describe('Tutorial, done in your own order', () => {
  function newTown() {
    const city = new City()
    const tutorial = new Tutorial(city)
    const home = city.place(BUILDINGS_BY_ID.get('cottage')!, at(0, 0), { now: 0, free: true })!
    const plot = city.place(BUILDINGS_BY_ID.get('farm-plot')!, at(4, 0), { free: true })!
    city.production.plant(plot.id, CROPS_BY_ID.get('strawberries')!, { now: 0, free: true })
    return { city, tutorial, home, plot }
  }

  it("starts a new town with the first rent waiting, so the coach's 🪙 is there to tap", () => {
    const T = 1_000_000
    const state = new GameState()
    state.seedNewTown(T)
    const cottage = [...state.city.all()].find((b) => b.type.id === 'cottage')!
    expect(state.city.production.isReady(cottage, T)).toBe(true) // (it used to take 30 seconds)
    // The strawberries are "almost ripe": ripe 20 seconds in, after the rent.
    const plot = [...state.city.all()].find((b) => b.crop)!
    expect(cropState(plot.crop, T).stage).not.toBe('ripe')
    expect(cropState(plot.crop, T + 20_000).stage).toBe('ripe')
  })

  it('loads a whole save written before steps done early were remembered', () => {
    const state = new GameState()
    state.seedNewTown(0)
    const save = { version: SAVE_VERSION, savedAt: 0, ...new SaveSystem(state).toSave(), tutorial: { step: 1, skipped: false } }
    expect(SaveSystem.canLoad(save)).toBe(true)
    const loaded = new GameState()
    new SaveSystem(loaded).load(save)
    expect(loaded.tutorial.current?.id).toBe('collect')
  })

  it('skips a step you did before the coach asked for it', () => {
    const { city, tutorial, home, plot } = newTown()
    tutorial.complete('camera')
    expect(tutorial.current?.id).toBe('collect')
    city.production.harvest(plot.id, 60_000) // the 🍓 before the 🪙
    expect(tutorial.current?.id).toBe('collect') // still asks for the rent...
    city.production.collect(home.id, 60_000)
    expect(tutorial.current?.id).toBe('plant') // ...then skips "harvest", already done
  })

  it('also counts a screen opened early, but not a "Got it" step', () => {
    const { tutorial } = newTown()
    tutorial.complete('quests') // Quests opened during the camera step
    tutorial.complete('land') // can't happen in the game; ignored anyway
    tutorial.load({ ...tutorial.toSave(), step: TUTORIAL.findIndex((s) => s.id === 'build') })
    tutorial.complete('build')
    expect(tutorial.current?.id).toBe('land') // "quests" skipped, "land" still shown
  })

  it('remembers steps done early through a save, and loads saves from before it did', () => {
    const { city, tutorial, plot } = newTown()
    tutorial.complete('camera')
    city.production.harvest(plot.id, 60_000)
    const saved = tutorial.toSave()
    // (`lessons`, the second chapter, is always written: a save without it is from before lessons.)
    expect(saved).toEqual({ step: 1, skipped: false, early: ['harvest'], lessons: { done: [] } })

    // After reloading (through JSON, as the save is stored), collecting the rent still skips "harvest".
    const after = new City()
    const reloaded = new Tutorial(after)
    reloaded.load(JSON.parse(JSON.stringify(saved)))
    const home = after.place(BUILDINGS_BY_ID.get('cottage')!, at(0, 0), { now: 0, free: true })!
    after.production.collect(home.id, 30_000)
    expect(reloaded.current?.id).toBe('plant')

    // A save from before `early` existed: { step, skipped } only.
    const older = new Tutorial(new City())
    older.load({ step: 1, skipped: false })
    expect(older.current?.id).toBe('collect')
    expect(older.toSave()).toEqual({ step: 1, skipped: false, lessons: { done: [] } }) // no `early` written
    // A damaged list is ignored rather than trusted.
    older.load({ step: 1, skipped: false, early: 'harvest' as unknown as string[] })
    expect(older.toSave()).toEqual({ step: 1, skipped: false, lessons: { done: [] } })
  })
})

describe('Tutorial (continued)', () => {
  it('skips a step already done some other way', () => {
    const city = new City()
    const tutorial = new Tutorial(city)
    for (const x of [0, 3]) city.place(BUILDINGS_BY_ID.get('cottage')!, at(x, 0), { free: true }) // two homes already
    tutorial.load({ step: TUTORIAL.findIndex((s) => s.id === 'select'), skipped: false })
    tutorial.complete('select')
    expect(tutorial.current?.id).toBe('quests') // "build a cottage" was skipped
  })
})

describe('population capacity', () => {
  it('stops new homes once residents fill the room, until community buildings add more', () => {
    const city = new City()
    const services = new Services(city)
    city.economy.adjust(100_000)
    // 20 cottages × 2 residents = 40, the base capacity.
    for (let i = 0; i < 20; i++) city.place(BUILDINGS_BY_ID.get('cottage')!, at((i % 10) * 2, Math.floor(i / 10) * 2), { free: true })
    expect(services.roomFor(2)).toBe(false)
    city.place(BUILDINGS_BY_ID.get('park')!, at(0, 6), { free: true })
    expect(services.report.capacity).toBe(55)
    expect(services.roomFor(2)).toBe(true)
  })
})
