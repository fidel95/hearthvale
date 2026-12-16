import * as THREE from 'three'
import { SEASON_WEATHER, type Season } from './seasons'

// Rain showers, for looks: every few minutes it clouds over and rains for a
// while. The rain fades in and out; while it's raining the light dims (Game
// passes `dimming` to the lights), the sky turns gray, walkers open umbrellas
// and the beach empties (Game passes that on too). Nothing in the game
// depends on it. The season sets how often showers come and how long they
// last, and in winter they fall as snow (seasons.ts, SEASON_WEATHER).

const DROPS = 1400
const AREA = 26 // half-width of the box of rain around the view
const HEIGHT = 16
const FALL = 16 // world units per second
const SKY = { clear: new THREE.Color('#9fd4f0'), rain: new THREE.Color('#8b9aa6'), winter: new THREE.Color('#c9d8e4') }
// How rain and winter change the sky, as amounts to multiply each of its red,
// green and blue by: worked out from the daytime colors above, so a clear day
// turns exactly the gray it always did, and the same change works on any sky
// (a navy night sky gets grayer and darker, not daytime gray).
const ratio = (to: THREE.Color, from: THREE.Color) => new THREE.Color(to.r / from.r, to.g / from.g, to.b / from.b)
const RAIN_TINT = ratio(SKY.rain, SKY.clear)
const WINTER_TINT = ratio(SKY.winter, SKY.clear)
const WHITE = new THREE.Color('#ffffff')
const RAIN_COLOR = new THREE.Color('#dbe9f5')
const FLAKES = 900
const SNOW_FALL = 1.6

export class WeatherView {
  // 0 (dry) to 1 (pouring), easing between the two.
  intensity = 0
  enabled = true
  showDrops = true // off with Reduce motion: the sky still dims, but nothing falls
  // Called when rain starts (true) or stops (false).
  onChange?: (raining: boolean) => void
  // Snow (winter): showers fall as snow, with light flurries in between, and
  // snow settles on the ground. snowCover eases toward 1 while it's on (Game
  // passes it to the land, trees and hills). setSeason switches it.
  snow = false
  snowCover = 0
  // The sky without clouds: the time of day sets it (timeOfDay.ts).
  readonly clearSky = SKY.clear.clone()
  // A tint for the rain and snow, which are drawn without light, so they
  // don't glow white at night (timeOfDay.ts's unlit).
  readonly tint = WHITE.clone()
  private forced = false // a storm someone asked for (DisasterView)
  private flakes: THREE.Points
  private flakeData: Float32Array

  private scene: THREE.Scene
  private center: () => THREE.Vector3
  private rain: THREE.LineSegments
  private skyTint = new THREE.Color()
  private drops: Float32Array
  private raining = false
  private untilChange = 70 + Math.random() * 60 // first shower after a minute or two
  // The season, for the showers' schedule (null until Game first sets it).
  private season: Season | null = null

  constructor(scene: THREE.Scene, center: () => THREE.Vector3) {
    this.scene = scene
    this.center = center
    this.drops = new Float32Array(DROPS * 6)
    for (let i = 0; i < DROPS; i++) this.resetDrop(i, Math.random() * HEIGHT)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(this.drops, 3))
    this.rain = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: RAIN_COLOR, transparent: true, opacity: 0 }))
    this.rain.frustumCulled = false
    this.rain.visible = false
    scene.add(this.rain)
    this.flakeData = new Float32Array(FLAKES * 3)
    for (let i = 0; i < FLAKES; i++) this.flakeData.set([(Math.random() - 0.5) * 2 * AREA, Math.random() * HEIGHT, (Math.random() - 0.5) * 2 * AREA], i * 3)
    const flakeGeometry = new THREE.BufferGeometry()
    flakeGeometry.setAttribute('position', new THREE.BufferAttribute(this.flakeData, 3))
    this.flakes = new THREE.Points(flakeGeometry, new THREE.PointsMaterial({ color: '#ffffff', size: 0.2, transparent: true, opacity: 0 }))
    // Walking about at eye level (WalkMode.ts), flakes are sized in the world
    // and grow as they come near: at the town view's size, one drifting past
    // your nose would fill the screen. So up close they're real-snow small.
    this.flakes.onBeforeRender = (_renderer, _scene, camera) => {
      ;(this.flakes.material as THREE.PointsMaterial).size = (camera as THREE.PerspectiveCamera).isPerspectiveCamera ? 0.012 : 0.2
    }
    this.flakes.frustumCulled = false
    this.flakes.visible = false
    scene.add(this.flakes)
  }

  // The season (Game sets it from the calendar or Settings, and again when it
  // changes). The first time, the ground is already white in winter; after
  // that, snow settles or melts over a few seconds.
  setSeason(season: Season) {
    if (season === this.season) return
    const first = this.season === null
    this.season = season
    this.snow = SEASON_WEATHER[season].snow
    if (first) this.snowCover = this.snow ? 1 : 0
    // In a dry spell, the next shower comes no later than the new season's
    // longest dry spell (from summer to spring, the showers start sooner).
    if (!this.raining) this.untilChange = Math.min(this.untilChange, SEASON_WEATHER[season].dry[1])
  }

  // A storm for as long as a disaster needs one (rain, or snow in winter).
  setStorm(on: boolean) {
    if (on === this.forced) return
    this.forced = on
    const before = this.raining
    this.raining = on || this.raining
    if (!on) this.untilChange = Math.min(this.untilChange, 5)
    if (this.raining !== before) this.onChange?.(this.raining)
  }

  get isRaining() {
    return this.raining
  }

  // What's falling right now: rain, snow or nothing (nothing with Reduce motion).
  get falling(): 'rain' | 'snow' | 'none' {
    return this.flakes.visible ? 'snow' : this.rain.visible ? 'rain' : 'none'
  }

  // How much of the light the clouds take away now (0 to 0.4).
  get dimming(): number {
    return (this.snow ? 0.2 : 0.4) * this.intensity
  }

  // Start or stop the rain now (Admin tools).
  toggle() {
    this.raining = !this.raining
    this.untilChange = this.raining ? 60 : 150 + Math.random() * 180
    this.onChange?.(this.raining)
  }

  update(dt: number) {
    // The schedule: dry for a few minutes, then a shower of a minute or so,
    // each somewhere in the season's range (SEASON_WEATHER).
    this.untilChange -= dt
    if (this.untilChange <= 0 && !this.forced) {
      this.raining = !this.raining && this.enabled
      const { dry, shower } = SEASON_WEATHER[this.season ?? 'summer']
      const [low, high] = this.raining ? shower : dry
      this.untilChange = low + Math.random() * (high - low)
      this.onChange?.(this.raining)
    }
    if (!this.enabled && this.raining && !this.forced) {
      this.raining = false
      this.onChange?.(false)
    }
    // In winter there are always a few flurries (unless showers are off in Settings).
    const target = this.raining ? 1 : this.snow && this.enabled ? 0.3 : 0
    this.intensity += Math.sign(target - this.intensity) * Math.min(Math.abs(target - this.intensity), dt / 4)
    const cover = this.snow ? 1 : 0
    this.snowCover += Math.sign(cover - this.snowCover) * Math.min(Math.abs(cover - this.snowCover), dt / 5)

    // The sky: the clear sky for this time of day, paler with snow on the
    // ground and grayer in the rain.
    if (this.scene.background instanceof THREE.Color) {
      const sky = this.scene.background.copy(this.clearSky)
      sky.multiply(this.skyTint.copy(WHITE).lerp(WINTER_TINT, this.snowCover * 0.7))
      sky.multiply(this.skyTint.copy(WHITE).lerp(RAIN_TINT, this.intensity * (this.snow ? 0.4 : 1)))
      if (this.scene.fog) this.scene.fog.color.copy(sky)
    }
    ;(this.rain.material as THREE.LineBasicMaterial).color.copy(RAIN_COLOR).multiply(this.tint)
    ;(this.flakes.material as THREE.PointsMaterial).color.copy(this.tint)

    this.flakes.visible = this.snow && this.intensity > 0.01 && this.showDrops
    if (this.flakes.visible) this.fallSnow(dt)
    this.rain.visible = !this.snow && this.intensity > 0.01 && this.showDrops
    if (!this.rain.visible) return
    ;(this.rain.material as THREE.LineBasicMaterial).opacity = 0.55 * this.intensity
    this.rain.position.copy(this.center()).setY(0)
    for (let i = 0; i < DROPS; i++) {
      const o = i * 6
      const y = this.drops[o + 1] - FALL * dt
      if (y < 0) this.resetDrop(i, HEIGHT)
      else {
        this.drops[o + 1] = y
        this.drops[o + 4] = y - 0.45
      }
    }
    this.rain.geometry.attributes.position.needsUpdate = true
  }

  // Snowflakes drift down slowly, swaying, and start again at the top.
  private fallSnow(dt: number) {
    ;(this.flakes.material as THREE.PointsMaterial).opacity = 0.95 * Math.min(1, this.intensity * 1.6)
    this.flakes.position.copy(this.center()).setY(0)
    const t = performance.now() / 1000
    for (let i = 0; i < FLAKES; i++) {
      const o = i * 3
      let y = this.flakeData[o + 1] - SNOW_FALL * dt * (0.7 + (i % 5) * 0.1)
      if (y < 0) y += HEIGHT
      this.flakeData[o + 1] = y
      this.flakeData[o] += Math.sin(t * 0.8 + i) * dt * 0.3
    }
    this.flakes.geometry.attributes.position.needsUpdate = true
  }

  private resetDrop(i: number, y: number) {
    const o = i * 6
    const x = (Math.random() - 0.5) * 2 * AREA
    const z = (Math.random() - 0.5) * 2 * AREA
    // Each drop is a short streak, slanting a little in the wind.
    this.drops.set([x, y, z, x + 0.06, y - 0.45, z + 0.03], o)
  }
}
