import * as THREE from 'three'
import { LIGHT, SUN_OFFSET } from './lighting'
import type { TimeChoice } from './settings'

// The time of day: the color of the sky and the light, how low the sun is,
// and how brightly windows and street lamps glow. It follows the player's own
// clock (or holds one time of day, if they choose that in Settings), so an
// evening game has a golden sunset and a late one has a starry blue night.
//
// The day is a few complete "looks" (night, dawn, day, golden hour, dusk),
// each pinned to an hour. Between two of them the look blends smoothly from
// one to the next, a little every second, so nobody sees it jump.
//
// This file only works out the look. Game hands it to whatever shows it:
// the lights (lighting.ts), the sky (WeatherView), windows (windowGlow.ts),
// street lamps (RoadView), and the few things drawn without light, like the
// foam on the waves, which would otherwise glow white in the dark.

// The hour each fixed choice holds.
const FIXED_HOUR: Record<Exclude<TimeChoice, 'clock'>, number> = { day: 12, evening: 18, night: 22 }

// One complete look, as it's written down (colors as #hex, angles in degrees).
interface Stage {
  sun: string // the sun's color (the moon's, at night)
  sunPower: number // its brightness
  sunHeight: number // how high it is above the ground, in degrees
  fill: string // the soft light from the viewer's side (lighting.ts)
  fillPower: number
  sky: string // the sky light from above (a HemisphereLight)...
  ground: string // ...and the bounce from the ground below
  skyPower: number
  background: string // the clear sky and the haze in the distance
  unlit: string // a tint for things drawn without light (foam, rain, smoke)
  glow: number // windows and street lamps: 0 (off) to 1 (fully lit)
}

// The day's height of the sun, from lighting.ts's SUN_OFFSET: about 48°.
const DAY_HEIGHT = THREE.MathUtils.radToDeg(Math.asin(SUN_OFFSET.y / SUN_OFFSET.length()))

// Midday: exactly the lights the game has always had (lighting.ts).
const DAY: Stage = {
  sun: LIGHT.sun.color,
  sunPower: LIGHT.sun.intensity,
  sunHeight: DAY_HEIGHT,
  fill: LIGHT.fill.color,
  fillPower: LIGHT.fill.intensity,
  sky: LIGHT.sky.color,
  ground: LIGHT.sky.ground,
  skyPower: LIGHT.sky.intensity,
  background: '#9fd4f0',
  unlit: '#ffffff',
  glow: 0,
}

// Golden hour: a low, warm orange sun with long shadows, a peach sky, and the
// first windows lighting up.
const GOLDEN: Stage = {
  sun: '#ffc48a',
  sunPower: 2.4,
  sunHeight: 20,
  fill: '#ffe2cc',
  fillPower: 0.55,
  sky: '#ffe0bf',
  ground: '#8fae64',
  skyPower: 0.8,
  background: '#f7cfa6',
  unlit: '#fff2e2',
  glow: 0.2,
}

// Dusk: the sun nearly down and pink, a lavender sky, most lights on.
const DUSK: Stage = {
  sun: '#ff9a8a',
  sunPower: 0.95,
  sunHeight: 12,
  fill: '#a99be0',
  fillPower: 0.45,
  sky: '#a497dc',
  ground: '#52685a',
  skyPower: 0.75,
  background: '#7f7fc0',
  unlit: '#b7b0d6',
  glow: 0.8,
}

// Night: silver moonlight from high up, a deep navy sky, every light on.
// The moon is the brightest light and nearly white, and the sky light is a
// soft gray-blue, so the town reads as moonlit (snow stays white, grass stays
// green) instead of drowned in one blue. Never so dark it's hard to see.
const NIGHT: Stage = {
  sun: '#c4d2f2',
  sunPower: 1.15,
  sunHeight: 60,
  fill: '#7584ac',
  fillPower: 0.3,
  sky: '#8c98ba',
  ground: '#2c3832',
  skyPower: 0.75,
  background: '#1b2440',
  unlit: '#8a96b8',
  glow: 1,
}

// Dawn: a soft rosy morning, the lights going out one by one.
const DAWN: Stage = {
  sun: '#ffcdb0',
  sunPower: 1.9,
  sunHeight: 18,
  fill: '#e0d0f2',
  fillPower: 0.55,
  sky: '#f4d6e4',
  ground: '#86a070',
  skyPower: 0.8,
  background: '#f2c9cf',
  unlit: '#e6d2dc',
  glow: 0.35,
}

// The day: each look pinned to an hour (0 to 24, in order). Between two hours
// it blends from one look to the next; between 7:30 and 16:30 both are DAY,
// so it stays day.
const KEYS: [number, Stage][] = [
  [0, NIGHT],
  [5, NIGHT],
  [6.25, DAWN],
  [7.5, DAY],
  [16.5, DAY],
  [18, GOLDEN],
  [19.25, DUSK],
  [20.5, NIGHT],
  [24, NIGHT],
]

// A look, ready to use: colors as THREE.Color, the sun's height in radians.
export interface Look {
  sun: { color: THREE.Color; intensity: number; height: number }
  fill: { color: THREE.Color; intensity: number }
  sky: { color: THREE.Color; ground: THREE.Color; intensity: number }
  background: THREE.Color
  unlit: THREE.Color
  glow: number
}

export function newLook(): Look {
  return {
    sun: { color: new THREE.Color(), intensity: 0, height: 0 },
    fill: { color: new THREE.Color(), intensity: 0 },
    sky: { color: new THREE.Color(), ground: new THREE.Color(), intensity: 0 },
    background: new THREE.Color(),
    unlit: new THREE.Color(),
    glow: 0,
  }
}

// Each stage's colors turned into THREE.Colors once, not on every frame.
type Colors = Record<'sun' | 'fill' | 'sky' | 'ground' | 'background' | 'unlit', THREE.Color>
const colors = new Map<Stage, Colors>()
function colorsOf(stage: Stage): Colors {
  let c = colors.get(stage)
  if (!c) {
    c = {
      sun: new THREE.Color(stage.sun),
      fill: new THREE.Color(stage.fill),
      sky: new THREE.Color(stage.sky),
      ground: new THREE.Color(stage.ground),
      background: new THREE.Color(stage.background),
      unlit: new THREE.Color(stage.unlit),
    }
    colors.set(stage, c)
  }
  return c
}

// The look at this hour (0 to 24; 18.5 is half past six in the evening),
// written into `into` so a new one isn't made every frame.
export function lookAt(hour: number, into: Look = newLook()): Look {
  const h = ((hour % 24) + 24) % 24
  // The two keys either side of this hour, and how far it is from one to the next.
  let i = 1
  while (KEYS[i][0] < h) i++
  const [h0, a] = KEYS[i - 1]
  const [h1, b] = KEYS[i]
  // smoothstep: starts and ends gently, so each change eases in and out.
  const t = THREE.MathUtils.smoothstep(h, h0, h1)
  const ca = colorsOf(a)
  const cb = colorsOf(b)
  const mix = (x: number, y: number) => x + (y - x) * t
  into.sun.color.lerpColors(ca.sun, cb.sun, t)
  into.sun.intensity = mix(a.sunPower, b.sunPower)
  into.sun.height = THREE.MathUtils.degToRad(mix(a.sunHeight, b.sunHeight))
  into.fill.color.lerpColors(ca.fill, cb.fill, t)
  into.fill.intensity = mix(a.fillPower, b.fillPower)
  into.sky.color.lerpColors(ca.sky, cb.sky, t)
  into.sky.ground.lerpColors(ca.ground, cb.ground, t)
  into.sky.intensity = mix(a.skyPower, b.skyPower)
  into.background.lerpColors(ca.background, cb.background, t)
  into.unlit.lerpColors(ca.unlit, cb.unlit, t)
  into.glow = mix(a.glow, b.glow)
  return into
}

// The hour on a clock, with the minutes as a fraction: 18:30 is 18.5.
export function hourOf(date: Date): number {
  return date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600
}

// How fast the hours go by when the time of day changes in Settings: like a
// time-lapse film, through the hours in between, a whole day in under 2.5 s.
const HOURS_PER_SECOND = 10

export class TimeOfDay {
  choice: TimeChoice = 'clock'
  // For testing and screenshots: hold this hour, whatever the choice (null: don't).
  pinned: number | null = null
  // The look right now (read it; it changes in place).
  readonly look = newLook()
  // The hour on show: NaN until the first update.
  private shown = Number.NaN

  get hour(): number {
    return this.shown
  }

  // The hour it should be now.
  target(now = new Date()): number {
    if (this.pinned !== null) return this.pinned
    return this.choice === 'clock' ? hourOf(now) : FIXED_HOUR[this.choice]
  }

  // Called every frame with the seconds since the last one. Catches up with
  // the hour it should be, and works out the look. Returns whether it changed.
  update(dt: number, now = new Date()): boolean {
    const target = this.target(now)
    const before = this.shown
    if (Number.isNaN(this.shown)) {
      this.shown = target // the first frame: just be there
    } else {
      // How far ahead the target is, going forward round the clock (0 to 24 h).
      const ahead = (((target - this.shown) % 24) + 24) % 24
      // Time runs forward (night to day goes through the dawn, not back
      // through the evening), unless it's only a little behind.
      const step = ahead > 23 ? ahead - 24 : ahead
      const most = HOURS_PER_SECOND * dt
      this.shown = (this.shown + Math.max(-most, Math.min(most, step)) + 24) % 24
    }
    if (this.shown === before) return false
    lookAt(this.shown, this.look)
    return true
  }
}
