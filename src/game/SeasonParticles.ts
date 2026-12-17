import * as THREE from 'three'
import { glowTexture } from './lampGlow'
import type { Season } from './seasons'
import { softTexture } from './softTexture'
import { pointSize } from './view'

// Little things in the air that tell you the season at a glance, around
// wherever you're looking (for looks only):
// - spring: pink and white blossom petals drifting down on the breeze;
// - fall: red, orange and gold leaves tumbling down;
// - summer nights: fireflies hovering low over the grass, blinking.
// Winter has its snow already (WeatherView), so nothing extra.
//
// Each is one THREE.Points (a single draw call for all of them): a few
// hundred dots whose positions are moved here a little every frame. They
// live in a box round the middle of the view; one that drifts out of the
// box (or lands) comes back at the top on the far side, so there are always
// about the same number on screen. Reduce motion turns them off.

// How far from the view's middle they live, each way along the ground.
const AREA = 16
// How high falling things start, and how high fireflies fly (world units).
const TOP = 7
const FIREFLY_LOW = 0.15
const FIREFLY_HIGH = 1.1
// How many of each.
const FALLING = 140
const FIREFLIES = 90
// How big each is on screen, in pixels at zoom 1 (glows stay that size in the
// world as you zoom: view.ts).
const PETAL_SIZE = 4.5
const FIREFLY_SIZE = 9
// Falling speed (units a second) and how far they sway side to side.
const FALL_SPEED = 0.55
const SWAY = 0.45
// The breeze: which way they drift as they fall.
const WIND = new THREE.Vector3(0.35, 0, 0.18)

const PETALS = ['#ffc6dc', '#ffe1ec', '#ffffff', '#f7a8c8'].map((c) => new THREE.Color(c))
const LEAVES = ['#d9572b', '#e8892c', '#f2b234', '#b8402a', '#c9792a'].map((c) => new THREE.Color(c))
const FIREFLY = new THREE.Color('#e9ff8a')

// What's in the air now.
export type AirKind = 'petals' | 'leaves' | 'fireflies' | null

// glow: how dark it is (timeOfDay.ts: 0 by day, 1 at night).
export function airKind(season: Season, glow: number): AirKind {
  if (season === 'spring') return 'petals'
  if (season === 'fall') return 'leaves'
  if (season === 'summer' && glow > 0.35) return 'fireflies'
  return null
}

// A petal or leaf: a small soft-edged dot, made once.
let leafSprite: THREE.Texture | null = null
function leafTexture(): THREE.Texture {
  leafSprite ??= softTexture([
    [0, 1],
    [0.55, 1],
    [1, 0],
  ])
  return leafSprite
}

// A small random number generator with a fixed start, so the dots are placed
// the same way every time (and tests can count on it).
function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

export class SeasonParticles {
  enabled = true
  private kind: AirKind = null
  private falling: THREE.Points
  private fireflies: THREE.Points
  // Each dot's own timing, so they don't all sway or blink together.
  private fallPhase = new Float32Array(FALLING)
  private flyPhase = new Float32Array(FIREFLIES)
  private home = new Float32Array(FIREFLIES * 3) // where each firefly hovers about
  private time = 0
  private rand = seeded(4242)

  private scene: THREE.Scene
  private target: () => THREE.Vector3

  constructor(scene: THREE.Scene, target: () => THREE.Vector3) {
    this.scene = scene
    this.target = target
    this.falling = this.makePoints(
      FALLING,
      new THREE.PointsMaterial({ size: PETAL_SIZE, vertexColors: true, map: leafTexture(), alphaTest: 0.4, fog: true }),
      PETAL_SIZE,
    )
    this.fireflies = this.makePoints(
      FIREFLIES,
      new THREE.PointsMaterial({ size: FIREFLY_SIZE, vertexColors: true, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
      FIREFLY_SIZE,
    )
    for (let i = 0; i < FALLING; i++) this.fallPhase[i] = this.rand() * Math.PI * 2
    for (let i = 0; i < FIREFLIES; i++) this.flyPhase[i] = this.rand() * Math.PI * 2
  }

  // Called every frame: dt in seconds, the season, and how dark it is.
  update(dt: number, season: Season, glow: number) {
    const kind = this.enabled ? airKind(season, glow) : null
    if (kind !== this.kind) this.start(kind)
    if (!kind) return
    this.time += dt
    if (kind === 'fireflies') this.moveFireflies(glow)
    else this.fall(dt)
  }

  // Scatter a new set through the box round the view.
  private start(kind: AirKind) {
    this.kind = kind
    this.falling.visible = kind === 'petals' || kind === 'leaves'
    this.fireflies.visible = kind === 'fireflies'
    const middle = this.target()
    if (this.falling.visible) {
      const palette = kind === 'petals' ? PETALS : LEAVES
      const position = this.falling.geometry.getAttribute('position') as THREE.BufferAttribute
      const color = this.falling.geometry.getAttribute('color') as THREE.BufferAttribute
      for (let i = 0; i < FALLING; i++) {
        position.setXYZ(i, middle.x + (this.rand() * 2 - 1) * AREA, this.rand() * TOP, middle.z + (this.rand() * 2 - 1) * AREA)
        const c = palette[i % palette.length]
        color.setXYZ(i, c.r, c.g, c.b)
      }
      position.needsUpdate = color.needsUpdate = true
    }
    if (this.fireflies.visible) {
      for (let i = 0; i < FIREFLIES; i++) {
        this.home[i * 3] = middle.x + (this.rand() * 2 - 1) * AREA
        this.home[i * 3 + 1] = FIREFLY_LOW + this.rand() * (FIREFLY_HIGH - FIREFLY_LOW)
        this.home[i * 3 + 2] = middle.z + (this.rand() * 2 - 1) * AREA
      }
    }
  }

  // Petals and leaves: down, along with the breeze, swaying as they go.
  private fall(dt: number) {
    const middle = this.target()
    const position = this.falling.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < FALLING; i++) {
      const phase = this.fallPhase[i]
      const sway = Math.sin(this.time * 1.7 + phase) * SWAY
      let x = position.getX(i) + (WIND.x + sway) * dt
      let y = position.getY(i) - FALL_SPEED * (0.7 + 0.3 * Math.sin(phase * 3)) * dt
      let z = position.getZ(i) + (WIND.z - sway * 0.5) * dt
      // Landed, or blown out of the box (the view moved): back in at the top.
      if (y < 0 || Math.abs(x - middle.x) > AREA || Math.abs(z - middle.z) > AREA) {
        x = middle.x + (this.rand() * 2 - 1) * AREA
        z = middle.z + (this.rand() * 2 - 1) * AREA
        y = TOP * (0.6 + 0.4 * this.rand())
      }
      position.setXYZ(i, x, y, z)
    }
    position.needsUpdate = true
  }

  // Fireflies: a slow wander round each one's spot, blinking on and off.
  private moveFireflies(glow: number) {
    const middle = this.target()
    const position = this.fireflies.geometry.getAttribute('position') as THREE.BufferAttribute
    const color = this.fireflies.geometry.getAttribute('color') as THREE.BufferAttribute
    const t = this.time
    for (let i = 0; i < FIREFLIES; i++) {
      // A firefly left far behind by the view finds a new spot near it.
      if (Math.abs(this.home[i * 3] - middle.x) > AREA || Math.abs(this.home[i * 3 + 2] - middle.z) > AREA) {
        this.home[i * 3] = middle.x + (this.rand() * 2 - 1) * AREA
        this.home[i * 3 + 2] = middle.z + (this.rand() * 2 - 1) * AREA
      }
      const p = this.flyPhase[i]
      position.setXYZ(
        i,
        this.home[i * 3] + Math.sin(t * 0.4 + p) * 0.5,
        this.home[i * 3 + 1] + Math.sin(t * 0.9 + p * 2) * 0.12,
        this.home[i * 3 + 2] + Math.cos(t * 0.33 + p * 1.3) * 0.5,
      )
      // Blink: mostly dim, a soft flash now and then (each on its own beat).
      const blink = Math.pow(Math.max(0, Math.sin(t * 1.3 + p * 4)), 6)
      const b = glow * (0.15 + 0.85 * blink)
      color.setXYZ(i, FIREFLY.r * b, FIREFLY.g * b, FIREFLY.b * b)
    }
    position.needsUpdate = color.needsUpdate = true
  }

  private makePoints(count: number, material: THREE.PointsMaterial, size: number): THREE.Points {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
    const points = new THREE.Points(geometry, material)
    // Sized in pixels, grown with the zoom just before drawing (view.ts).
    points.onBeforeRender = (renderer, _scene, camera) => {
      material.size = pointSize(renderer, camera, size, 0.3)
    }
    // They move every frame, so their bounds would always be stale: always draw them.
    points.frustumCulled = false
    points.visible = false
    this.scene.add(points)
    return points
  }
}
