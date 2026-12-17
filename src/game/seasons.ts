import type { CropType } from './crops'

// The four seasons. The season comes from the player's own calendar, with
// northern seasons like the festivals in eventData.ts (winter is December to
// February), or Settings can hold one season all year. The season:
// - helps its own crops: one planted in its season is ready 20% sooner and
//   its harvest is 25% bigger. That's decided when it's planted, so changing
//   the season later doesn't change a crop already in the ground
//   (ProductionSystem.plant). Out of season a crop grows just the same: a
//   bonus, never a penalty.
// - sets the weather: how often showers come and how long they last, and
//   snow in winter (WeatherView).
// - tints the grass and turns the leaves in fall (LandView, scenery.ts), and
//   shows next to the date (Hud).

export type Season = 'spring' | 'summer' | 'fall' | 'winter'

// Settings → Season: follow the calendar, or hold one season.
export type SeasonChoice = 'calendar' | Season

export const SEASONS: Season[] = ['spring', 'summer', 'fall', 'winter']

export const SEASON_INFO: Record<Season, { name: string; icon: string }> = {
  spring: { name: 'Spring', icon: '🌸' },
  summer: { name: 'Summer', icon: '☀️' },
  fall: { name: 'Fall', icon: '🍂' },
  winter: { name: 'Winter', icon: '❄️' },
}

// Planted in season: +25% harvest (goods and market price)...
export const IN_SEASON_BONUS = 0.25
// ...and ready 20% sooner (it grows in 80% of the usual time).
export const IN_SEASON_GROWTH = 0.2

// Which season a month is in (0 = January).
export function seasonOf(month: number): Season {
  if (month === 11 || month <= 1) return 'winter'
  if (month <= 4) return 'spring'
  if (month <= 7) return 'summer'
  return 'fall'
}

// The season at a moment (a Date.now() timestamp, in the player's own time
// zone): the calendar's, or the one Settings holds.
export function seasonAt(choice: SeasonChoice, now: number): Season {
  return choice === 'calendar' ? seasonOf(new Date(now).getMonth()) : choice
}

// Whether a crop is in season (null: no seasons at all, as in tests of the
// city on its own).
export function cropInSeason(crop: CropType, season: Season | null): boolean {
  return season !== null && crop.season === season
}

// Whether a value from a save or a drop-down is a real choice.
export function isSeasonChoice(value: unknown): value is SeasonChoice {
  return value === 'calendar' || SEASONS.includes(value as Season)
}

// Where we are in the year, for the grass tint: 0 to 12, with fractions
// (15 December is about 11.5), so the grass turns a little each day. A held
// season sits at its middle: mid-January for winter, then mid-April, mid-July
// and mid-October, where grassTint's four colors are.
export const SEASON_MIDDLE: Record<Season, number> = { winter: 0.5, spring: 3.5, summer: 6.5, fall: 9.5 }

export function yearPosition(choice: SeasonChoice, now: number): number {
  if (choice !== 'calendar') return SEASON_MIDDLE[choice]
  const date = new Date(now)
  // Day 0 in this month for the next month is this month's last day.
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  const day = date.getDate() - 1 + (date.getHours() + date.getMinutes() / 60) / 24
  return date.getMonth() + day / daysInMonth
}

// How far the trees' leaves have turned, from 0 (green) to 1 (orange and
// gold), by where we are in the year (yearPosition): they turn through
// September into mid-October and stay turned through November. In winter
// the snow covers the trees; in spring and summer they're green. A held fall
// (mid-October) is fully turned.
export function leafTurn(position: number): number {
  const p = ((position % 12) + 12) % 12
  if (p < 8 || p >= 11) return 0
  const t = Math.min(1, (p - 8) / 1.5)
  return t * t * (3 - 2 * t) // eased, so it starts and finishes gently
}

// The weather in each season, in seconds: how long a dry spell and a shower
// last (somewhere between the two numbers), and whether showers fall as snow.
// Spring has the most showers, summer the fewest and shortest, fall the
// longest. In winter the showers are snow, with light flurries in between.
export interface SeasonWeather {
  dry: [number, number]
  shower: [number, number]
  snow: boolean
}

export const SEASON_WEATHER: Record<Season, SeasonWeather> = {
  spring: { dry: [100, 200], shower: [40, 80], snow: false },
  summer: { dry: [240, 420], shower: [30, 60], snow: false },
  fall: { dry: [140, 280], shower: [50, 90], snow: false },
  winter: { dry: [150, 300], shower: [40, 90], snow: true },
}

// How much of the time it rains (or snows) in a season, on average: an
// average shower over an average shower plus an average dry spell.
export function wetShare(season: Season): number {
  const middle = ([low, high]: [number, number]) => (low + high) / 2
  const { dry, shower } = SEASON_WEATHER[season]
  return middle(shower) / (middle(shower) + middle(dry))
}

// The grass through the year: a tint (red, green and blue multipliers) over
// every green, cool and dull in winter, fresh in spring, warm in summer,
// golden in fall. month runs from 0 to 12 through the year, with fractions;
// the tints are keyed at the middle of January, April, July and October and
// eased between, so the grass turns slowly.
const GRASS_TINTS: [number, number, number][] = [
  [0.94, 0.97, 0.98],
  [0.98, 1.04, 0.95],
  [1.04, 1.02, 0.88],
  [1.32, 0.96, 0.7], // fall: strong on red, because grass has little red to warm
]
export function grassTint(month: number): [number, number, number] {
  const at = ((((month - 0.5) % 12) + 12) % 12) / 3 // 0 to 4 through the keys
  const i = Math.floor(at)
  const t = at - i
  const ease = t * t * (3 - 2 * t)
  const a = GRASS_TINTS[i % 4]
  const b = GRASS_TINTS[(i + 1) % 4]
  return [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * ease) as [number, number, number]
}
