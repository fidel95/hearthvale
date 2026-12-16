import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { at, b, reload } from '../tests/helpers'
import { exactSpan } from '../ui/dom'
import { cropRow } from './balance'
import { City } from './City'
import { CROP_TYPES, CROPS_BY_ID, cropState, growSecondsOf } from './crops'
import { Docks } from './Docks'
import { festivalAt } from './eventData'
import { GameState } from './GameState'
import { awaySummary } from './offline'
import { Player } from './Player'
import { SaveSystem } from './SaveSystem'
import {
  grassTint,
  IN_SEASON_BONUS,
  IN_SEASON_GROWTH,
  isSeasonChoice,
  leafTurn,
  SEASON_MIDDLE,
  SEASON_WEATHER,
  SEASONS,
  seasonAt,
  wetShare,
  yearPosition,
  type Season,
} from './seasons'
import { SettingsStore } from './settings'
import { WeatherView } from './WeatherView'

// Test plan: the seasons (docs/TESTING.md, "Seasons").
// Dates are made in local time (new Date(year, month, day)), the way the
// game reads the player's calendar.
const day = (month: number, date: number, hour = 12, minute = 0) => new Date(2026, month, date, hour, minute).getTime()
const strawberries = CROPS_BY_ID.get('strawberries')! // spring; 60 s, so 48 s in season
const T = 1_000_000 // when the crops in these tests go in (any time works once the season is held)

// A town with one farm plot and nothing else, so a harvest is all sold at the
// market (no shops to take it as goods), with the season held.
function farm(season: Season | 'calendar') {
  const state = new GameState()
  state.settings.set('season', season)
  const plot = state.city.place(b('farm-plot'), at(0, 0), { free: true })!
  return { state, plot }
}

describe('The season', () => {
  it('follows the northern calendar, turning on the first of March, June, September and December', () => {
    const cases: [number, Season][] = [
      [day(0, 15), 'winter'],
      [day(1, 28, 23, 59), 'winter'],
      [day(2, 1, 0, 0), 'spring'],
      [day(4, 31, 23, 59), 'spring'],
      [day(5, 1, 0, 0), 'summer'],
      [day(7, 31, 23, 59), 'summer'],
      [day(8, 1, 0, 0), 'fall'],
      [day(10, 30, 23, 59), 'fall'],
      [day(11, 1, 0, 0), 'winter'],
    ]
    for (const [time, season] of cases) expect(seasonAt('calendar', time), new Date(time).toString()).toBe(season)
  })

  it('agrees with the festivals, which follow the same calendar', () => {
    for (let month = 0; month < 12; month++) {
      const time = day(month, 15)
      expect(festivalAt(time).key.split('-')[0]).toBe(seasonAt('calendar', time))
    }
  })

  it('can be held: a held season is the same on every date', () => {
    for (const season of SEASONS) for (let month = 0; month < 12; month++) expect(seasonAt(season, day(month, 10))).toBe(season)
  })

  it('tints the grass a little more each day, or at the middle of a held season', () => {
    expect(yearPosition('calendar', new Date(2026, 0, 1, 0, 0).getTime())).toBe(0)
    // 15 December at noon: 14.5 days into a 31-day month.
    expect(yearPosition('calendar', day(11, 15))).toBeCloseTo(11 + 14.5 / 31, 5)
    // Through a month it only ever moves forward.
    const march = Array.from({ length: 31 }, (_, i) => yearPosition('calendar', day(2, i + 1)))
    for (let i = 1; i < march.length; i++) expect(march[i]).toBeGreaterThan(march[i - 1])
    // A held season sits where its tint is keyed: fall is the golden one.
    for (const season of SEASONS) expect(yearPosition(season, day(5, 1))).toBe(SEASON_MIDDLE[season])
    expect(grassTint(yearPosition('fall', 0))).toEqual([1.12, 0.97, 0.78])
  })

  it('turns the leaves through September, keeps them turned through November, and only then', () => {
    for (const season of ['spring', 'summer', 'winter'] as const) expect(leafTurn(yearPosition(season, 0)), season).toBe(0)
    expect(leafTurn(yearPosition('fall', 0))).toBe(1) // a held fall is fully turned
    const september = Array.from({ length: 30 }, (_, i) => leafTurn(yearPosition('calendar', day(8, i + 1))))
    expect(september[0]).toBeLessThan(0.01)
    for (let i = 1; i < september.length; i++) expect(september[i]).toBeGreaterThan(september[i - 1])
    expect(leafTurn(yearPosition('calendar', day(10, 30)))).toBe(1) // late November
    expect(leafTurn(yearPosition('calendar', day(11, 1, 0, 0)))).toBe(0) // winter: snow instead
  })

  it('accepts only the five real choices', () => {
    for (const choice of ['calendar', ...SEASONS]) expect(isSeasonChoice(choice)).toBe(true)
    for (const odd of ['monsoon', 'Winter', '', null, undefined, 3]) expect(isSeasonChoice(odd)).toBe(false)
  })
})

describe('Crops in season', () => {
  it('are ready 20% sooner and give 25% more when planted in their season', () => {
    const spring = farm('spring')
    spring.state.city.production.plant(spring.plot.id, strawberries, { now: T, free: true })
    expect(spring.plot.crop).toEqual({ cropId: 'strawberries', plantedAt: T, inSeason: true })
    const soon = strawberries.growSeconds * (1 - IN_SEASON_GROWTH) * 1000 // 48 s
    expect(cropState(spring.plot.crop, T + soon - 1).stage).toBe('growing')
    expect(cropState(spring.plot.crop, T + soon).stage).toBe('ripe')
    expect(spring.state.city.production.harvest(spring.plot.id, T + soon)).toBe(Math.round(strawberries.sellPrice * (1 + IN_SEASON_BONUS)))

    // Out of season: exactly as before seasons, never worse.
    const fall = farm('fall')
    fall.state.city.production.plant(fall.plot.id, strawberries, { now: T, free: true })
    expect(fall.plot.crop).toEqual({ cropId: 'strawberries', plantedAt: T })
    expect(cropState(fall.plot.crop, T + soon).stage).toBe('growing')
    expect(fall.state.city.production.harvest(fall.plot.id, T + strawberries.growSeconds * 1000)).toBe(strawberries.sellPrice)
  })

  it("settle it when they're planted: a change of season later changes nothing", () => {
    const soon = growSecondsOf({ cropId: 'strawberries', plantedAt: 0, inSeason: true }, strawberries) * 1000
    // Planted in spring, then the season moves on: still early and still bigger.
    const early = farm('spring')
    early.state.city.production.plant(early.plot.id, strawberries, { now: T, free: true })
    early.state.settings.set('season', 'fall')
    expect(cropState(early.plot.crop, T + soon).stage).toBe('ripe')
    expect(early.state.city.production.harvest(early.plot.id, T + soon)).toBe(Math.round(strawberries.sellPrice * (1 + IN_SEASON_BONUS)))
    // Planted in fall, then spring comes: no bonus after the fact.
    const late = farm('fall')
    late.state.city.production.plant(late.plot.id, strawberries, { now: T, free: true })
    late.state.settings.set('season', 'spring')
    expect(cropState(late.plot.crop, T + soon).stage).toBe('growing')
    expect(late.state.city.production.harvest(late.plot.id, T + strawberries.growSeconds * 1000)).toBe(strawberries.sellPrice)
  })

  it('follow the calendar at the moment of planting', () => {
    const { state, plot } = farm('calendar')
    const second = state.city.place(b('farm-plot'), at(4, 0), { free: true })!
    state.city.production.plant(plot.id, strawberries, { now: day(3, 10), free: true }) // April: spring
    state.city.production.plant(second.id, strawberries, { now: day(9, 10), free: true }) // October: fall
    expect(plot.crop?.inSeason).toBe(true)
    expect(second.crop).not.toHaveProperty('inSeason')
  })

  it("show their time in season in the crop picker, to the second", () => {
    const times = CROP_TYPES.map((crop) => exactSpan(growSecondsOf({ cropId: crop.id, plantedAt: 0, inSeason: true }, crop)))
    expect(times).toEqual(['48 s', '4 min', '8 min', '16 min', '32 min', '48 min', '1 h 36 min', '3 h 12 min', '6 h 24 min'])
    expect(exactSpan(0)).toBe('0 s')
    expect(exactSpan(3661)).toBe('1 h 1 min 1 s')
  })

  it('come from the tractor too, when it sows again in season', () => {
    const { state, plot } = farm('fall')
    state.city.production.plant(plot.id, strawberries, { now: T, free: true })
    state.settings.set('season', 'spring')
    expect(state.city.production.tend(plot.id, T + strawberries.growSeconds * 1000)).toBe(true)
    expect(plot.crop).toEqual({ cropId: 'strawberries', plantedAt: T + strawberries.growSeconds * 1000, inSeason: true })
  })

  it('keep their head start through a save; odd values in a save are dropped', () => {
    const { state, plot } = farm('spring')
    state.city.production.plant(plot.id, strawberries, { now: T, free: true })
    expect(reload(state).city.get(plot.id)!.crop).toEqual({ cropId: 'strawberries', plantedAt: T, inSeason: true })
    // A damaged or edited save, and one from before seasons.
    for (const odd of ['yes', false, 1, undefined]) {
      const save = JSON.parse(JSON.stringify(new SaveSystem(state).toSave()))
      const saved = save.buildings.list.find((x: { id: number }) => x.id === plot.id)
      if (odd === undefined) delete saved.crop.inSeason
      else saved.crop.inSeason = odd
      const fresh = new GameState()
      new SaveSystem(fresh).load(save)
      expect(fresh.city.get(plot.id)!.crop, String(odd)).toEqual({ cropId: 'strawberries', plantedAt: T })
    }
  })

  it('wither sooner too, and the summary after a break knows when', () => {
    // Ripe at 48 s instead of 60, so withered at 228 s instead of 240.
    const city = new City()
    city.production.season = () => 'spring'
    const plot = city.place(b('farm-plot'), at(0, 0), { free: true })!
    city.production.plant(plot.id, strawberries, { now: 0, free: true })
    const player = new Player(city, () => 0)
    // Away from 1 s to 230 s: it withered while you were gone.
    const away = awaySummary(city, player, new Docks(city), 1000, 230_000)
    expect(away.witheredCrops).toBe(1)
    expect(away.ripeCrops).toBe(0)
    // Away from 230 s: it had already withered (at 228 s) before you left, so it isn't news.
    expect(awaySummary(city, player, new Docks(city), 230_000, 300_000).witheredCrops).toBe(0)
  })
})

describe('Settings → Season', () => {
  it('follows the calendar unless the player holds a season', () => {
    expect(new GameState().settings.values.season).toBe('calendar')
    const state = new GameState()
    state.settings.set('season', 'fall')
    expect(reload(state).settings.values.season).toBe('fall')
    expect(reload(state).season(day(5, 1))).toBe('fall')
  })

  it("keeps an old town's snow: Snow mode on becomes winter, held", () => {
    const store = new SettingsStore()
    store.load({ snowMode: true } as never)
    expect(store.values.season).toBe('winter')
    expect(store.values).not.toHaveProperty('snowMode') // the old switch isn't kept
    store.load({ snowMode: false } as never)
    expect(store.values.season).toBe('calendar')
    // A season saved since wins; one that isn't a choice follows the calendar.
    store.load({ snowMode: true, season: 'summer' } as never)
    expect(store.values.season).toBe('summer')
    store.load({ season: 'monsoon' } as never)
    expect(store.values.season).toBe('calendar')
  })
})

describe('The weather by season', () => {
  // A weather view on an empty scene, without the browser.
  const weather = () => new WeatherView(new THREE.Scene(), () => new THREE.Vector3())
  // Its snowflakes: the one cloud of points it adds to the scene.
  const flakes = (scene: THREE.Scene) => scene.children.find((child) => child instanceof THREE.Points)!
  // Run the weather a second at a time while `until` is false (at most 1000 s); returns the seconds.
  const run = (view: WeatherView, until: () => boolean) => {
    let seconds = 0
    while (!until() && seconds < 1000) view.update(1), seconds++
    return seconds
  }

  it('snows only in winter; spring has the most showers and summer the fewest', () => {
    expect(SEASONS.filter((season) => SEASON_WEATHER[season].snow)).toEqual(['winter'])
    for (const season of SEASONS) {
      const { dry, shower } = SEASON_WEATHER[season]
      expect(dry[0]).toBeGreaterThan(0)
      expect(dry[1]).toBeGreaterThan(dry[0])
      expect(shower[1]).toBeGreaterThan(shower[0])
    }
    const shares = SEASONS.map(wetShare)
    expect(Math.max(...shares)).toBe(wetShare('spring'))
    expect(Math.min(...shares)).toBe(wetShare('summer'))
  })

  it('is white already when the game opens in winter; later, snow settles and melts over seconds', () => {
    const view = weather()
    view.setSeason('winter')
    expect(view.snow).toBe(true)
    expect(view.snowCover).toBe(1)
    view.setSeason('spring')
    expect(view.snow).toBe(false)
    view.update(1)
    expect(view.snowCover).toBeCloseTo(0.8)
    for (let i = 0; i < 5; i++) view.update(1)
    expect(view.snowCover).toBe(0)
  })

  it("keeps to the season's schedule, and a wetter season's showers start sooner", () => {
    const view = weather()
    view.setSeason('summer')
    run(view, () => view.isRaining) // the first shower
    expect(run(view, () => !view.isRaining)).toBeLessThanOrEqual(SEASON_WEATHER.summer.shower[1] + 1)
    // Now a summer dry spell (at least 240 s) has begun. Spring comes: its
    // longest dry spell is 200 s, so the next shower can't be later than that.
    view.update(10)
    view.setSeason('spring')
    expect(run(view, () => view.isRaining)).toBeLessThanOrEqual(SEASON_WEATHER.spring.dry[1])
    // Spring's own schedule from then on: a shower no longer than its
    // longest, then a dry spell within its range (summer's never are: they're
    // 240 s or more).
    expect(run(view, () => !view.isRaining)).toBeLessThanOrEqual(SEASON_WEATHER.spring.shower[1] + 1)
    const dry = run(view, () => view.isRaining)
    expect(dry).toBeGreaterThanOrEqual(SEASON_WEATHER.spring.dry[0] - 1)
    expect(dry).toBeLessThanOrEqual(SEASON_WEATHER.spring.dry[1] + 1)
  })

  it('has winter flurries only with showers on, and nothing falls with Reduce motion', () => {
    const scene = new THREE.Scene()
    const view = new WeatherView(scene, () => new THREE.Vector3())
    view.setSeason('winter')
    view.enabled = false
    for (let i = 0; i < 5; i++) view.update(1)
    expect(view.intensity).toBe(0)
    expect(view.snowCover).toBe(1) // the snow on the ground stays: it isn't weather
    view.enabled = true
    for (let i = 0; i < 5; i++) view.update(1)
    expect(view.intensity).toBeCloseTo(0.3)
    expect(flakes(scene).visible).toBe(true)
    view.showDrops = false // Reduce motion
    view.update(0.1)
    expect(flakes(scene).visible).toBe(false)
  })
})

describe('Seasons and the balance', () => {
  it('give every season a crop by level 5', () => {
    for (const season of SEASONS) {
      const first = Math.min(...CROP_TYPES.filter((crop) => crop.season === season).map((crop) => crop.unlockLevel))
      expect(first, season).toBeLessThanOrEqual(5)
    }
  })

  it('only ever help: in season every crop is quicker, and pays more per minute', () => {
    for (const crop of CROP_TYPES) {
      const quick = growSecondsOf({ cropId: crop.id, plantedAt: 0, inSeason: true }, crop)
      expect(quick, crop.name).toBeGreaterThan(0)
      expect(quick, crop.name).toBeLessThan(crop.growSeconds)
      expect(growSecondsOf({ cropId: crop.id, plantedAt: 0 }, crop)).toBe(crop.growSeconds)
      const row = cropRow(crop)
      expect(row.inSeasonProfitPerMinute, crop.name).toBeGreaterThan(row.profitPerMinute)
    }
  })
})
