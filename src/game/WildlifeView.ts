import * as THREE from 'three'
import type { City } from './City'
import { GRID_SIZE, inBounds, tileToWorld, worldToTile, type Tile } from './grid'
import { isStill } from './liveState'
import { turnToward } from './motion'
import { seededRandom } from './neighborData'
import { PEAKS, coastZ, isRiver, isRock, nearMountain } from './terrain'
import type * as Shapes from './wildlifeModels'
import type { WildKind, WildModels, WildPose } from './wildlifeModels'

// Wild animals out in the countryside, for looks: deer grazing in the
// meadows (in each herd a stag, with antlers), mountain goats on the
// Highlands' slopes, rabbits hopping about, and eagles circling the tallest
// peaks. They keep to land that isn't the town's (so they move off as the
// town buys land), wandering near home, stopping to graze, and wandering on.
//
// Their shapes are in wildlifeModels.ts, which is downloaded once the game
// has started (they appear when it arrives). Each piece (all the deer
// bodies, all the deer legs, all the eagles' wings ...) is one InstancedMesh:
// one shape drawn at many places in a single draw call. So the countryside's
// forty-odd animals cost 11 draw calls at most (and 9 more for their
// shadows), however many there are, and animals the camera can't see are
// left out.
//
// With Reduce motion they hold still: standing where they are, and the
// eagles gliding in place with their wings out.

// The herds: how many herds of each kind, how many in each, and where they like to live.
const HERDS: { kind: WildKind; groups: number; size: number; likes: (t: Tile) => boolean }[] = [
  { kind: 'deer', groups: 7, size: 3, likes: (t) => !nearMountain(t, 2) },
  { kind: 'goat', groups: 6, size: 2, likes: (t) => nearMountain(t, 2.5) },
  { kind: 'rabbit', groups: 10, size: 1, likes: () => true },
]
const SPEED: Record<WildKind, number> = { deer: 0.45, goat: 0.3, rabbit: 0.7 } // world units a second
const RANGE: Record<WildKind, number> = { deer: 3, goat: 2, rabbit: 1.5 } // how far from home they wander
// How fast the legs go round their walking cycle (radians a second), and how
// high each step lifts the animal: a little bob, or a rabbit's hop.
const STRIDE: Record<WildKind, number> = { deer: 11, goat: 12, rabbit: 9 }
const LIFT: Record<WildKind, number> = { deer: 0.008, goat: 0.008, rabbit: 0.06 }
// For "can the camera see it?": the radius of a ball round each one (its
// middle half that high above the animal's feet) that it fits in whatever
// it's doing: a stag's antlers reach out in front when it grazes, an eagle's
// wings flap down. (wildlife.test.ts checks every pose fits.)
export const REACH: Record<WildKind | 'eagle', number> = { deer: 0.5, goat: 0.32, rabbit: 0.18, eagle: 0.8 }
// Eagles: how fast they go round their peak (radians a second), how far they
// lean into the turn (radians, the wing on the inside of the circle lower),
// and how far up their wings are while gliding.
export const EAGLE_FLIGHT = { speed: 0.35, bank: 0.25, glide: 0.1 }

interface Wild {
  kind: WildKind
  stag: boolean // a deer with antlers (the first of each herd)
  home: THREE.Vector3
  pose: WildPose // where it is and how it stands (wildlifeModels.ts draws it so)
  target: THREE.Vector3 | null // where it's walking to; null while it grazes
  wait: number // seconds left grazing
}

interface Eagle {
  center: THREE.Vector3 // the middle of its circle, over a peak
  radius: number
  angle: number // how far round the circle it is (radians)
  position: THREE.Vector3
  heading: number
  flap: number // how far up its wings are (radians)
}

// Move `from` part of the way toward `to`: a bigger `amount` gets there sooner.
const ease = (from: number, to: number, amount: number) => from + (to - from) * Math.min(1, amount)

// Where an eagle is when it's `angle` round its circle, and which way it
// faces: along the circle, the way it's going (angles growing). Its height
// rises and falls a little as it goes round.
export function circling(center: THREE.Vector3, radius: number, angle: number, into = new THREE.Vector3()): { position: THREE.Vector3; heading: number } {
  into.set(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle * 0.7) * 0.3, center.z + Math.sin(angle) * radius)
  // Going round, it moves along (-sin, cos); heading 0 faces +x, and a
  // heading h faces (cos h, -sin h): so h = atan2(-cos, -sin).
  return { position: into, heading: Math.atan2(-Math.cos(angle), -Math.sin(angle)) }
}

export class WildlifeView {
  private group = new THREE.Group()
  private animals: Wild[] = []
  private eagles: Eagle[] = []
  private city: City
  // The shapes and the code that poses them (wildlifeModels.ts), once downloaded.
  private shapes: typeof Shapes | null = null
  private models: WildModels | null = null
  // One InstancedMesh for each shape: all the deer bodies, all the goat legs ...
  private parts = new Map<THREE.BufferGeometry, THREE.InstancedMesh>()
  // Resolves once the shapes are in (or couldn't be had): for tests.
  readonly ready: Promise<void>
  // What the camera sees (animals out of view aren't drawn).
  private view = new THREE.Frustum()
  private viewMatrix = new THREE.Matrix4()
  private sphere = new THREE.Sphere()

  constructor(scene: THREE.Scene, city: City) {
    this.city = city
    scene.add(this.group)
    this.rebuild()
    city.onChange((e) => e.kind === 'land' && this.rebuild())
    // Eagles over the three tallest peaks.
    for (const p of [...PEAKS].sort((a, b) => b.height - a.height).slice(0, 3)) {
      const center = tileToWorld({ x: Math.floor(p.x), z: Math.floor(p.z) }).setY(p.height + 1.5)
      this.eagles.push({ center, radius: 2.5 + p.radius * 0.4, angle: p.x, position: center.clone(), heading: 0, flap: EAGLE_FLIGHT.glide })
    }
    this.ready = import('./wildlifeModels')
      .then((shapes) => {
        this.shapes = shapes
        this.models = shapes.wildModels()
        this.makeParts(this.models)
      })
      .catch((err) => console.warn("Couldn't load the wild animals", err))
  }

  setVisible(visible: boolean) {
    this.group.visible = visible
  }

  // Wild land: not the town's, not sea, beach, river or mountain rock.
  private wild = (t: Tile) => inBounds(t) && !this.city.ownsTile(t) && !isRock(t) && !isRiver(t) && t.z < coastZ(t.x) - 2

  // Herds where they were before (the same random numbers each time), on
  // whatever's still wild.
  private rebuild() {
    this.animals = []
    const rand = seededRandom(31)
    const spot = (likes: (t: Tile) => boolean): Tile | null => {
      for (let i = 0; i < 40; i++) {
        const t = { x: Math.floor(rand() * GRID_SIZE), z: Math.floor(rand() * GRID_SIZE) }
        if (this.wild(t) && likes(t)) return t
      }
      return null
    }
    for (const { kind, groups, size, likes } of HERDS) {
      for (let g = 0; g < groups; g++) {
        const at = spot(likes)
        if (!at) continue
        for (let i = 0; i < size; i++) {
          const home = tileToWorld(at).add(new THREE.Vector3(rand() - 0.5, 0, rand() - 0.5).multiplyScalar(1.5))
          const heading = rand() * 6.3
          const wait = rand() * 5
          const stride = rand() * 6
          const pose = { position: home.clone(), heading, lift: 0, dip: 0, stride, walking: 0 }
          this.animals.push({ kind, stag: kind === 'deer' && i === 0, home, pose, target: null, wait })
        }
      }
    }
  }

  // One InstancedMesh for each shape, with room for as many copies as there
  // could ever be (every herd, in full).
  private makeParts(models: WildModels) {
    const room = new Map<THREE.BufferGeometry, number>()
    const need = (shape: THREE.BufferGeometry | null, copies: number) => shape && room.set(shape, (room.get(shape) ?? 0) + copies)
    for (const { kind, groups, size } of HERDS) {
      const model = models[kind]
      need(model.body, groups * size)
      need(model.head, groups * size)
      need(model.leg, groups * size * model.hips.length)
      if (kind === 'deer') need(models.stag.head, groups) // (the deer's body and legs are the stag's too)
    }
    need(models.eagle.body, this.eagles.length)
    need(models.eagle.wing, this.eagles.length * 2)
    for (const [shape, copies] of room) {
      const mesh = new THREE.InstancedMesh(shape, models.material, copies)
      // Animals cast shadows; the eagles, high over the peaks, don't.
      const eagle = shape === models.eagle.body || shape === models.eagle.wing
      mesh.castShadow = !eagle
      mesh.receiveShadow = true
      // three.js would only check whether the copies' first positions were in
      // view; draw() leaves out the ones that aren't, every frame, instead.
      mesh.frustumCulled = false
      mesh.count = 0
      this.parts.set(shape, mesh)
      this.group.add(mesh)
    }
  }

  update(dt: number, camera?: THREE.Camera) {
    if (!this.group.visible || !this.models) return
    const still = isStill()
    for (const a of this.animals) this.wander(a, dt, still)
    for (const e of this.eagles) this.soar(e, dt, still)
    this.draw(camera)
  }

  private wander(a: Wild, dt: number, still: boolean) {
    const pose = a.pose
    if (still) {
      // Reduce motion: standing where it is (if it was walking, it stops).
      a.target = null
      pose.walking = 0
      pose.lift = 0
      return
    }
    if (!a.target) {
      a.wait -= dt
      // Grazing: the head goes down to eat, and up to look around now and then.
      pose.dip = ease(pose.dip, Math.sin(a.wait * 1.3) > -0.3 ? this.models![a.kind].graze : 0, dt * 3)
      pose.walking = ease(pose.walking, 0, dt * 6)
      pose.lift = ease(pose.lift, 0, dt * 10)
      if (a.wait <= 0) {
        // Time to move on: somewhere near home that's still wild.
        const range = RANGE[a.kind]
        const to = a.home.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2 * range, 0, (Math.random() - 0.5) * 2 * range))
        const tile = worldToTile(to)
        if (tile && this.wild(tile)) a.target = to
        else a.wait = 1
      }
      return
    }
    // Walking (or hopping) there, head up.
    const to = a.target.clone().sub(pose.position).setY(0)
    const distance = to.length()
    if (distance < 0.05) {
      a.target = null
      a.wait = 3 + Math.random() * 6
      return
    }
    pose.dip = ease(pose.dip, 0, dt * 4)
    pose.walking = ease(pose.walking, 1, dt * 6)
    pose.heading = turnToward(pose.heading, Math.atan2(-to.z, to.x), 5, dt)
    pose.position.addScaledVector(to.normalize(), Math.min(distance, SPEED[a.kind] * dt))
    pose.stride += dt * STRIDE[a.kind]
    // Up and down with each step (twice in each cycle of the legs).
    pose.lift = Math.abs(Math.sin(pose.stride)) * LIFT[a.kind] * pose.walking
  }

  private soar(e: Eagle, dt: number, still: boolean) {
    if (!still) e.angle += EAGLE_FLIGHT.speed * dt
    e.heading = circling(e.center, e.radius, e.angle, e.position).heading
    // Mostly soaring, with a few slow flaps now and then; none with Reduce motion.
    const flapping = !still && Math.sin(e.angle * 3) > 0.7
    e.flap = flapping ? Math.sin(e.angle * 40) * 0.5 : EAGLE_FLIGHT.glide
  }

  // Can the camera see a ball of this size standing here? (No camera: yes.)
  private seen(at: THREE.Vector3, size: number, camera?: THREE.Camera): boolean {
    if (!camera) return true
    this.sphere.center.copy(at)
    this.sphere.center.y += size / 2
    this.sphere.radius = size
    return this.view.intersectsSphere(this.sphere)
  }

  // Fill each InstancedMesh with the copies the camera can see.
  private draw(camera?: THREE.Camera) {
    const shapes = this.shapes!
    const models = this.models!
    if (camera) {
      camera.updateMatrixWorld()
      this.view.setFromProjectionMatrix(this.viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    }
    for (const mesh of this.parts.values()) mesh.count = 0
    // The next copy of a shape goes at this place (setMatrixAt copies the matrix).
    const put = (shape: THREE.BufferGeometry, matrix: THREE.Matrix4) => {
      const mesh = this.parts.get(shape)
      if (mesh && mesh.count < mesh.instanceMatrix.count) mesh.setMatrixAt(mesh.count++, matrix)
    }
    for (const a of this.animals) {
      if (this.seen(a.pose.position, REACH[a.kind], camera)) shapes.placeAnimal(a.stag ? models.stag : models[a.kind], a.pose, put)
    }
    for (const e of this.eagles) {
      if (this.seen(e.position, REACH.eagle, camera)) shapes.placeEagle(models.eagle, e.position, e.heading, EAGLE_FLIGHT.bank, e.flap, put)
    }
    for (const mesh of this.parts.values()) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.visible = mesh.count > 0 // (no copies in view: nothing to draw)
    }
  }
}
