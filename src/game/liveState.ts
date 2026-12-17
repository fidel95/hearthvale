import type { Season } from './seasons'
import { hourOf } from './timeOfDay'

// What buildings' moving parts (liveParts.ts) follow: the hour the sky is
// showing, for the Clock Tower's hands, and whether to hold still.
//
// Game sets these every frame (like the window glow, windowGlow.ts), and
// every clock tower, pond and fountain reads them. It's a tiny file of its
// own because the moving parts are only downloaded when a town has one of
// those buildings (models.ts), but Game, which sets these, is always there.

let hour: number | null = null
let still = false

// The hour on show (timeOfDay.ts): 18.5 is half past six in the evening.
export function setClockHour(value: number) {
  hour = Number.isFinite(value) ? value : null
}

// The hour the clocks should show: the sky's, or the real time until the
// game has said (the build menu's pictures are made before it starts).
export function clockHour(): number {
  return hour ?? hourOf(new Date())
}

// Reduce motion: ducks and water hold still, clocks don't tick, no beam.
export function setStill(value: boolean) {
  still = value
}

export function isStill(): boolean {
  return still
}

// The season on show, for the decorations on doorsteps (streetLife.ts):
// tulips, a paddling pool, pumpkins or a snowman.
let season: Season = 'summer'
export function setSeasonOnShow(value: Season) {
  season = value
}
export function seasonOnShow(): Season {
  return season
}
