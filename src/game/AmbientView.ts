import * as THREE from 'three'
import type { City } from './City'
import { sizeOf } from './City'
import type { CityView } from './CityView'
import type { EffectsView } from './EffectsView'
import { footprintCenter } from './grid'
import { isSmoking, puffSize } from './chimneys'

// Background life that makes the town feel lived-in, for looks only:
// soft shadows of clouds drifting across the land, flocks of birds flapping past,
// smoke curling from chimneys (homes', and working factories'), and dust at
// building sites. (Swaying trees are the scenery's own; Game calls it.) All of
// it stops with Reduce motion.

const CLOUD_HEIGHT = 0.02 // the shadows lie just above the ground
const CLOUD_SPEED = 0.7
const AREA = 45 // clouds drift through a square this far from the view's center
// Working buildings' smoke: how many stacks smoke at once (the ones nearest
// the middle of the view), how often each puffs (seconds, on average), and
// how often we decide which do.
const WORKING_STACKS = 6
const WORK_PUFF = 0.9
const WORK_TICK = 0.15

// A cloud's shadow: soft, faint patches lying on the ground (a few round
// blobs that blend together), drifting along. Drawn as decals rather than
// real shadows, so they're gentle and never hide anything.
let shadowTexture: THREE.Texture | null = null
function softBlob(): THREE.Texture {
  if (shadowTexture) return shadowTexture
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(20, 40, 30, 1)')
  g.addColorStop(0.6, 'rgba(20, 40, 30, 0.6)')
  g.addColorStop(1, 'rgba(20, 40, 30, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  shadowTexture = new THREE.CanvasTexture(canvas)
  return shadowTexture
}

function makeCloud(): THREE.Group {
  const material = new THREE.MeshBasicMaterial({ map: softBlob(), transparent: true, opacity: 0.13, depthWrite: false })
  const cloud = new THREE.Group()
  const puffs = 4 + Math.floor(Math.random() * 4)
  for (let i = 0; i < puffs; i++) {
    const size = 4 + Math.random() * 4
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.8).rotateX(-Math.PI / 2), material)
    m.position.set((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 4)
    m.renderOrder = 1
    cloud.add(m)
  }
  return cloud
}

interface Bird {
  root: THREE.Group
  wings: [THREE.Object3D, THREE.Object3D]
  phase: number
}
interface Flock {
  birds: Bird[]
  position: THREE.Vector3
  heading: THREE.Vector3
  travelled: number
}

// One set of bird shapes, shared by every bird of every flock.
const BIRD = {
  material: new THREE.MeshLambertMaterial({ color: '#3b3f46', side: THREE.DoubleSide }),
  body: new THREE.SphereGeometry(0.05, 6, 4).scale(1.8, 0.8, 0.8),
  wing: [-1, 1].map((side) => new THREE.PlaneGeometry(0.06, 0.22).rotateX(Math.PI / 2).translate(0, 0, side * 0.11)),
}

function makeBird(): Bird {
  const material = BIRD.material
  const root = new THREE.Group()
  root.add(new THREE.Mesh(BIRD.body, material))
  const wing = (side: number) => {
    const pivot = new THREE.Group()
    const w = new THREE.Mesh(BIRD.wing[side < 0 ? 0 : 1], material)
    pivot.add(w)
    root.add(pivot)
    return pivot
  }
  return { root, wings: [wing(-1), wing(1)], phase: Math.random() * 6 }
}

export class AmbientView {
  enabled = true
  private scene: THREE.Scene
  private city: City
  private cityView: CityView
  private effects: EffectsView
  private center: () => THREE.Vector3
  private clouds: THREE.Group[] = []
  private flocks: Flock[] = []
  private untilFlock = 8
  private untilSmoke = 0
  private untilWork = 0
  private untilDust = 0
  // Scratch vectors, reused rather than made afresh for every puff.
  private spot = new THREE.Vector3()
  private scale = new THREE.Vector3()

  constructor(scene: THREE.Scene, city: City, cityView: CityView, effects: EffectsView, center: () => THREE.Vector3) {
    this.scene = scene
    this.city = city
    this.cityView = cityView
    this.effects = effects
    this.center = center
    for (let i = 0; i < 7; i++) {
      const cloud = makeCloud()
      cloud.position.set((Math.random() - 0.5) * 2 * AREA, CLOUD_HEIGHT, (Math.random() - 0.5) * 2 * AREA)
      this.clouds.push(cloud)
      scene.add(cloud)
    }
  }

  update(dt: number) {
    for (const c of this.clouds) c.visible = this.enabled
    if (!this.enabled) {
      for (const f of this.flocks) for (const b of f.birds) this.scene.remove(b.root)
      this.flocks = []
      return
    }
    this.driftClouds(dt)
    this.flyBirds(dt)
    this.chimneys(dt)
  }

  private driftClouds(dt: number) {
    const c = this.center()
    for (const cloud of this.clouds) {
      cloud.position.x += CLOUD_SPEED * dt
      cloud.position.z += CLOUD_SPEED * 0.4 * dt
      // Wrap round to the other side of the view.
      if (cloud.position.x > c.x + AREA) cloud.position.x -= 2 * AREA
      if (cloud.position.z > c.z + AREA) cloud.position.z -= 2 * AREA
      if (cloud.position.x < c.x - AREA) cloud.position.x += 2 * AREA
      if (cloud.position.z < c.z - AREA) cloud.position.z += 2 * AREA
    }
  }

  // Now and then a flock flies over in a V, flapping.
  private flyBirds(dt: number) {
    this.untilFlock -= dt
    if (this.untilFlock <= 0) {
      this.untilFlock = 25 + Math.random() * 30
      const angle = Math.random() * Math.PI * 2
      const heading = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
      const start = this.center().clone().addScaledVector(heading, -26).setY(5 + Math.random() * 2)
      const birds = Array.from({ length: 5 + Math.floor(Math.random() * 3) }, makeBird)
      for (const b of birds) this.scene.add(b.root)
      this.flocks.push({ birds, position: start, heading, travelled: 0 })
    }
    for (const flock of [...this.flocks]) {
      flock.position.addScaledVector(flock.heading, dt * 2.4)
      flock.travelled += dt * 2.4
      const side = new THREE.Vector3(-flock.heading.z, 0, flock.heading.x)
      flock.birds.forEach((b, i) => {
        // A V: the leader in front, the rest staggered back on alternate sides.
        const rank = Math.ceil(i / 2)
        const offset = side.clone().multiplyScalar((i % 2 === 0 ? 1 : -1) * rank * 0.45).addScaledVector(flock.heading, -rank * 0.45)
        b.phase += dt * 11
        b.root.position.copy(flock.position).add(offset).setY(flock.position.y + Math.sin(b.phase * 0.3) * 0.08)
        b.root.rotation.y = Math.atan2(-flock.heading.z, flock.heading.x)
        b.wings[0].rotation.x = Math.sin(b.phase) * 0.7
        b.wings[1].rotation.x = -Math.sin(b.phase) * 0.7
      })
      if (flock.travelled > 52) {
        for (const b of flock.birds) this.scene.remove(b.root)
        this.flocks.splice(this.flocks.indexOf(flock), 1)
      }
    }
  }

  // Smoke from chimneys (chimneys.ts), and dust where something's being built.
  //
  // - Homes: every half second, one home (picked at random) puffs from its
  //   chimney, so a street of houses smokes gently, never all at once.
  // - Working buildings (factories making a batch, the Bakehouse baking, the
  //   Power Plant running): every stack puffs steadily, so you can see at a
  //   glance which ones are busy. Each puff is a little mesh of its own (one
  //   draw call), so only the stacks nearest the middle of the view smoke:
  //   at most WORKING_STACKS at once.
  private chimneys(dt: number) {
    this.untilSmoke -= dt
    this.untilWork -= dt
    this.untilDust -= dt
    const now = Date.now()
    if (this.untilSmoke <= 0) {
      this.untilSmoke = 0.5
      const homes = [...this.cityView.withChimneys()]
        .map((id) => this.city.get(id))
        .filter((b) => b && b.type.category === 'home' && isSmoking(this.city, b, now))
      const home = homes[Math.floor(Math.random() * homes.length)]
      if (home) {
        const stacks = this.cityView.chimneysOf(home.id)
        this.puff(stacks[Math.floor(Math.random() * stacks.length)])
      }
    }
    if (this.untilWork <= 0) {
      this.untilWork = WORK_TICK
      const center = this.center()
      const stacks: THREE.Object3D[] = []
      for (const id of this.cityView.withChimneys()) {
        const b = this.city.get(id)
        if (b && b.type.category !== 'home' && isSmoking(this.city, b, now)) stacks.push(...this.cityView.chimneysOf(id))
      }
      // The stacks nearest the middle of the view.
      const near = stacks
        .map((stack) => ({ stack, distance: stack.getWorldPosition(this.spot).distanceToSquared(center) }))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, WORKING_STACKS)
      // Each puffs about once every WORK_PUFF seconds, at random moments, so
      // a row of stacks doesn't puff in step like a machine.
      for (const { stack } of near) if (Math.random() < WORK_TICK / WORK_PUFF) this.puff(stack)
    }
    if (this.untilDust <= 0) {
      this.untilDust = 2.5
      for (const site of [...this.city.all()].filter((b) => b.construction)) {
        const size = sizeOf(site)
        if (Math.random() < 0.6) this.effects.dust(footprintCenter(site.tile, size).setY(0.05), { x: size.x * 0.4, z: size.z * 0.4 })
      }
    }
  }

  // A puff of smoke from the top of a chimney, as big as the chimney is wide.
  private puff(stack: THREE.Object3D | undefined) {
    if (!stack) return
    const at = stack.getWorldPosition(this.spot)
    // How wide it is in the world: its width in the model, times however much the model was sized up or down.
    const width = (stack.userData.width ?? 0.1) * stack.getWorldScale(this.scale).x
    this.effects.smoke(at, puffSize(width))
  }
}
