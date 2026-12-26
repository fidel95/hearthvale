import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { charactersReady, freeSkeletons, HEIGHT, loadCharacters, makeCharacter, type Character } from './characters'
import { sizeOf, type City, type PlacedBuilding } from './City'
import { SEA_LEVEL } from './coast'
import { edgeTiles } from './communityRules'
import { footprintCenter, tileToWorld } from './grid'
import { GroundShadows } from './groundShadows'
import { isStill } from './liveState'
import { BEACH, SKI_LIFT, SKI_SLOPE, slopeHeight } from './models'
import { isWater } from './terrain'

// People enjoying themselves, for looks only: sunbathers on the towels and
// swimmers bobbing just off each Public Beach (everyone goes home when it
// rains), and skiers at the Ski Resort, zigzagging down the slope and riding
// the chairlift back up. Worked out again whenever buildings change.
//
// They're the townspeople (characters.ts), posed: lying on their backs,
// treading water up to their shoulders, standing on skis leaning into the
// turns, sitting on the lift's chairs. Until the townspeople have loaded
// (or if they can't), simple figures stand in.

const SKIN = ['#f1c9a5', '#d9a47c', '#a86f4c', '#6b4430']
const BRIGHT = ['#ff5c8a', '#2f7fe0', '#ffd23f', '#3fae6b', '#ff7043', '#b46cf0', '#2bb3b1']
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)]
const materials = new Map<string, THREE.MeshLambertMaterial>()
const material = (color: string) => {
  let m = materials.get(color)
  if (!m) materials.set(color, (m = new THREE.MeshLambertMaterial({ color })))
  return m
}
// The simple figures' shapes: 0.385 tall as made (shrunk to HEIGHT).
const FIGURE_HEIGHT = 0.385
const SHAPES = {
  legs: new THREE.BoxGeometry(0.08, 0.12, 0.06).translate(0, 0.06, 0),
  body: new THREE.CylinderGeometry(0.06, 0.07, 0.15, 6).translate(0, 0.195, 0),
  head: new THREE.IcosahedronGeometry(0.055, 0).translate(0, 0.32, 0),
  cap: new THREE.SphereGeometry(0.06, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.33, 0),
  shoulders: new THREE.CylinderGeometry(0.07, 0.07, 0.06, 8).translate(0, 0.24, 0),
}
// A pair of skis, and a chair of the lift (a seat on a hanger up to the
// cable), in the townspeople's units: HEIGHT tall, facing +z.
const H = HEIGHT
// (The two skis are joined into one shape: one draw for both.)
const SKIS = mergeGeometries([-1, 1].map((side) => new THREE.BoxGeometry(H * 0.06, H * 0.02, H * 0.62).translate(side * H * 0.06, H * 0.01, H * 0.06)))
// The chairlift (all in world units):
// - cable: how high its cable runs over the snow;
// - up: how high the chairs' seats ride over it;
// - seat: where the seat's top is, from a sitting person's feet. The 'sit'
//   animation sits a person on their own feet's level (their legs hang
//   below it), so 0;
// - back: how far behind the rider the hanger rises from a bar off the
//   seat, to clear the back of everyone's head and hair (half their height).
export const LIFT_CHAIR = { cable: 0.45, up: 0.2, seat: 0, back: H * 0.5 }
// A chair: the seat, the bar back and the hanger up to the cable, as one
// shape (one draw). (Boxes are made round their middles, then moved.)
const { cable, up: chairUp, seat, back } = LIFT_CHAIR
const CHAIR = mergeGeometries([
  new THREE.BoxGeometry(H * 0.42, H * 0.04, H * 0.22).translate(0, seat - H * 0.02, -H * 0.02),
  new THREE.BoxGeometry(H * 0.03, H * 0.03, back).translate(0, seat - H * 0.02, -back / 2),
  new THREE.BoxGeometry(H * 0.03, cable - chairUp, H * 0.03).translate(0, seat + (cable - chairUp) / 2, -back),
])
// Swimmers tread water with their shoulders a little above the sea's
// resting height (the waves rise and fall 0.03 about it): their feet are
// this far down (Kenney's characters' shoulders are about 0.4 of their height up).
export const SWIMMER = { shoulders: SEA_LEVEL + 0.015, feet: SEA_LEVEL + 0.015 - H * 0.4 }
// How high a sunbather's middle (from front to back) is over the beach: the
// towel's top is at 0.04, and the back of the big head pushes them up a little.
const LYING = 0.07

// Lay a person (or a figure) on a towel of the beach, in the beach's own
// coordinates (BEACH in models.ts): on their back, face up, head on the
// pillow. As made, a person stands on their origin, facing +z.
export function lieOnTowel(person: THREE.Object3D, umbrella: { x: number; z: number }) {
  const { towel } = BEACH
  // Along the towel, toward the pillow.
  const along = new THREE.Vector3(Math.sin(towel.turn), 0, Math.cos(towel.turn))
  // Tipped back a quarter turn (about x: head to -z, face up), then turned
  // round (half a turn and the towel's turn) so the head points along the
  // towel to the pillow. ('YXZ': the x turn happens first, then the y turn.)
  person.rotation.order = 'YXZ'
  person.rotation.set(-Math.PI / 2, Math.PI + towel.turn, 0)
  // Their feet half their height back from the towel's middle, so they lie centered on it.
  const middle = new THREE.Vector3(umbrella.x + towel.dx, LYING, umbrella.z + towel.dz)
  person.position.copy(middle).addScaledVector(along, -HEIGHT / 2)
}
// The smudge under a skier.
const SHADOW = { size: 0.17, darkness: 0.35 }

function figure(parts: [THREE.BufferGeometry, string][]): THREE.Group {
  const g = new THREE.Group()
  for (const [shape, color] of parts) {
    const mesh = new THREE.Mesh(shape, material(color))
    mesh.castShadow = true
    g.add(mesh)
  }
  g.scale.setScalar(HEIGHT / FIGURE_HEIGHT)
  return g
}

const up = new THREE.Vector3(0, 1, 0)

interface Swimmer {
  object: THREE.Group
  base: THREE.Vector3
  along: THREE.Vector3
  phase: number
}

interface Skier {
  object: THREE.Group // placed and turned (it faces +z)
  person: THREE.Object3D // the character's root (leans into turns), or the figure
  character: Character | null
  skis: THREE.Object3D | null
  chair: THREE.Object3D | null
  resort: PlacedBuilding
  t: number // seconds into this skier's run: down the slope, then up the lift
  start: number // which way down the mountain this skier takes
  riding: boolean | null // posed on the lift (sitting) or skiing; null until first posed
}

const DOWN_SECONDS = 7
const LIFT_SECONDS = 9

export class LeisureView {
  private scene: THREE.Scene
  private city: City
  private dirty = true
  private visible = true
  private dressed = false // planned with the townspeople (once they'd loaded)
  private beachGroup = new THREE.Group() // sunbathers and swimmers, hidden in the rain
  private swimmers: Swimmer[] = []
  private skiers: Skier[] = []
  private extras: THREE.Object3D[] = [] // lift cables
  private time = 0
  private shadows: GroundShadows
  // What the camera sees (people out of view aren't drawn).
  private view = new THREE.Frustum()
  private viewMatrix = new THREE.Matrix4()
  private reach = new THREE.Sphere()
  raining = false

  constructor(scene: THREE.Scene, city: City) {
    this.scene = scene
    this.city = city
    scene.add(this.beachGroup)
    this.shadows = new GroundShadows(scene, 40, SHADOW.darkness)
    loadCharacters().catch(() => {})
    city.onChange((e) => {
      if (['added', 'removed', 'moved', 'finished', 'stored', 'restored'].includes(e.kind)) this.dirty = true
    })
  }

  setVisible(visible: boolean) {
    this.visible = visible
    this.dirty = true
    this.shadows.setVisible(visible)
    if (!visible) this.clear()
  }

  update(dt: number, camera?: THREE.Camera) {
    if (!this.visible) return
    // The townspeople have loaded: plan again, with them instead of figures.
    if (!this.dressed && charactersReady()) this.dirty = this.dressed = true
    if (this.dirty) this.replan()
    this.time += dt
    if (camera) {
      camera.updateMatrixWorld()
      this.view.setFromProjectionMatrix(this.viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    }
    this.beachGroup.visible = !this.raining
    for (const person of this.beachGroup.children) person.visible = this.inView(person, camera)
    for (const s of this.swimmers) {
      // Bobbing in the waves and drifting slowly along the shore (with Reduce
      // motion the sea is calm, and they float still).
      const time = isStill() ? 0 : this.time
      const drift = Math.sin(time * 0.3 + s.phase) * 0.35
      s.object.position.copy(s.base).addScaledVector(s.along, drift)
      s.object.position.y = s.base.y + Math.sin(time * 2 + s.phase) * 0.012
    }
    this.shadows.begin()
    for (const s of this.skiers) this.moveSkier(s, dt, camera)
    this.shadows.end()
  }

  private clear() {
    freeSkeletons(this.beachGroup)
    this.beachGroup.clear()
    this.swimmers = []
    for (const s of this.skiers) {
      this.scene.remove(s.object)
      freeSkeletons(s.object)
    }
    this.skiers = []
    for (const e of this.extras) this.scene.remove(e)
    this.extras = []
  }

  private replan() {
    this.dirty = false
    this.clear()
    for (const b of this.city.all()) {
      if (!this.city.isBuilt(b)) continue
      if (b.type.id === 'public-beach') this.planBeach(b)
      if (b.type.id === 'ski-resort') this.planResort(b)
    }
  }

  // Is this in view of the camera? (A generous ball round a person.)
  private inView(object: THREE.Object3D, camera?: THREE.Camera): boolean {
    if (!camera) return true
    this.reach.center.copy(object.position)
    this.reach.radius = HEIGHT * 1.5
    return this.view.intersectsSphere(this.reach)
  }

  // A point in a building's own coordinates (center at the origin), in the world.
  private toWorld(b: PlacedBuilding, x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyAxisAngle(up, (-b.rotation * Math.PI) / 2).add(footprintCenter(b.tile, sizeOf(b)))
  }

  // ---- The beach

  private planBeach(b: PlacedBuilding) {
    // Sunbathers lie on the towels, heads on the pillows: laid in the
    // beach's own coordinates, then moved (and turned) to where it stands.
    const beach = new THREE.Matrix4().makeRotationY((-b.rotation * Math.PI) / 2).setPosition(footprintCenter(b.tile, sizeOf(b)))
    for (const umbrella of BEACH.umbrellas) {
      const person = makeCharacter()
      let lying: THREE.Object3D
      if (person) {
        // Holding still, arms a little out from the sides.
        person.play('idle', 0)
        person.mixer.update(0)
        person.bones['arm-left']?.rotation.set(0, 0, 0.35)
        person.bones['arm-right']?.rotation.set(0, 0, -0.35)
        lying = person.root
      } else lying = figure([[SHAPES.legs, pick(BRIGHT)], [SHAPES.body, pick(BRIGHT)], [SHAPES.head, pick(SKIN)]])
      lieOnTowel(lying, umbrella)
      lying.applyMatrix4(beach)
      this.beachGroup.add(lying)
    }
    // Swimmers out in the water, off whichever side of the beach faces the sea.
    const center = footprintCenter(b.tile, sizeOf(b))
    const water = edgeTiles(b).filter(isWater).map(tileToWorld)
    const out = water.length > 0 ? water.reduce((sum, w) => sum.add(w), new THREE.Vector3()).divideScalar(water.length).sub(center).setY(0) : new THREE.Vector3(0, 0, 1)
    const reach = out.length()
    out.normalize()
    const along = new THREE.Vector3(-out.z, 0, out.x)
    for (let i = 0; i < 4; i++) {
      const base = center.clone().addScaledVector(out, reach + 0.4 + Math.random() * 1.6).addScaledVector(along, (Math.random() - 0.5) * 2.4)
      const person = makeCharacter()
      let swimmer: THREE.Group
      if (person) {
        // Treading water: arms out, facing any way, the sea at the shoulders.
        person.play('idle', 0)
        person.mixer.update(Math.random())
        person.bones['arm-left']?.rotation.set(-0.3, 0, 1.2)
        person.bones['arm-right']?.rotation.set(-0.3, 0, -1.2)
        swimmer = person.root
        swimmer.rotation.y = Math.random() * Math.PI * 2
        base.y = SWIMMER.feet
      } else {
        // (The figure's shoulders are 0.6 of its height up.)
        swimmer = figure([[SHAPES.shoulders, pick(SKIN)], [SHAPES.head, pick(SKIN)], [SHAPES.cap, pick(BRIGHT)]])
        base.y = SWIMMER.shoulders - HEIGHT * 0.6
      }
      swimmer.position.copy(base)
      this.beachGroup.add(swimmer)
      this.swimmers.push({ object: swimmer, base, along, phase: Math.random() * Math.PI * 2 })
    }
  }

  // ---- The ski resort

  private planResort(b: PlacedBuilding) {
    // The lift cable, from the bottom tower to the top one.
    const from = this.toWorld(b, SKI_LIFT.from.x, slopeHeight(SKI_LIFT.from.x, SKI_LIFT.from.z) + LIFT_CHAIR.cable, SKI_LIFT.from.z)
    const to = this.toWorld(b, SKI_LIFT.to.x, slopeHeight(SKI_LIFT.to.x, SKI_LIFT.to.z) + LIFT_CHAIR.cable, SKI_LIFT.to.z)
    const cable = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), new THREE.LineBasicMaterial({ color: '#2b2d33' }))
    this.scene.add(cable)
    this.extras.push(cable)
    for (let i = 0; i < 5; i++) {
      const object = new THREE.Group()
      const character = makeCharacter()
      let person: THREE.Object3D
      let skis: THREE.Object3D | null = null
      let chair: THREE.Object3D | null = null
      if (character) {
        person = character.root
        // Skis under the feet, in a bright color, and the lift's chair (shown on the lift).
        skis = new THREE.Mesh(SKIS, material(pick(BRIGHT)))
        chair = new THREE.Mesh(CHAIR, material('#2b2d33'))
        object.add(skis, chair)
      } else {
        person = figure([[SHAPES.legs, '#2b3a4a'], [SHAPES.body, pick(BRIGHT)], [SHAPES.head, pick(SKIN)], [SHAPES.cap, pick(BRIGHT)]])
      }
      object.add(person)
      this.scene.add(object)
      this.skiers.push({ object, person, character, skis, chair, resort: b, t: (i * (DOWN_SECONDS + LIFT_SECONDS)) / 5, start: (i % 3) - 1, riding: null })
    }
  }

  // The snow's height under a chair, as the straight cable sees it: from the
  // bottom tower's to the top tower's, evenly, over the ride.
  private cableGround(t: number): number {
    const u = (t - DOWN_SECONDS) / LIFT_SECONDS
    const bottom = slopeHeight(SKI_LIFT.from.x, SKI_LIFT.from.z)
    const top = slopeHeight(SKI_LIFT.to.x, SKI_LIFT.to.z)
    return bottom + (top - bottom) * u
  }

  private moveSkier(s: Skier, dt: number, camera?: THREE.Camera) {
    s.t = (s.t + dt) % (DOWN_SECONDS + LIFT_SECONDS)
    const { cx, cz, radius } = SKI_SLOPE
    let x: number
    let z: number
    let lift = 0
    let lean = 0
    let heading: THREE.Vector3
    const riding = s.t >= DOWN_SECONDS
    if (!riding) {
      // Down the slope toward the front, swinging from side to side.
      const u = s.t / DOWN_SECONDS
      const r = 0.2 + u * (radius - 0.25)
      const angle = Math.PI / 4 + s.start * 0.45 + Math.sin(u * Math.PI * 5) * 0.4
      const ahead = Math.min(1, u + 0.02)
      const ra = 0.2 + ahead * (radius - 0.25)
      const aa = Math.PI / 4 + s.start * 0.45 + Math.sin(ahead * Math.PI * 5) * 0.4
      x = cx + Math.cos(angle) * r
      z = cz + Math.sin(angle) * r
      heading = new THREE.Vector3(cx + Math.cos(aa) * ra - x, 0, cz + Math.sin(aa) * ra - z)
      // Leaning into each turn: the way the swing is turning them.
      lean = Math.cos(u * Math.PI * 5) * 0.3
    } else {
      // Up the chairlift, sitting still above the snow.
      const u = (s.t - DOWN_SECONDS) / LIFT_SECONDS
      x = SKI_LIFT.from.x + (SKI_LIFT.to.x - SKI_LIFT.from.x) * u
      z = SKI_LIFT.from.z + (SKI_LIFT.to.z - SKI_LIFT.from.z) * u
      // A character sits on a chair, its seat LIFT_CHAIR.up above the snow,
      // just ahead of the cable (its hanger, behind them, is on it); a
      // figure just hangs, its head under the cable.
      heading = new THREE.Vector3(SKI_LIFT.to.x - SKI_LIFT.from.x, 0, SKI_LIFT.to.z - SKI_LIFT.from.z)
      if (s.character) {
        lift = LIFT_CHAIR.up - LIFT_CHAIR.seat
        const ahead = heading.clone().setLength(LIFT_CHAIR.back)
        x += ahead.x
        z += ahead.z
      } else lift = LIFT_CHAIR.cable - HEIGHT * 0.95
    }
    const b = s.resort
    // On the lift, the snow under the cable's line as the cable sees it: a
    // straight line between the towers, so the chairs hang right on it (the
    // mountain bulges a little above that line in the middle).
    const ground = riding ? this.cableGround(s.t) : slopeHeight(x, z)
    s.object.position.copy(this.toWorld(b, x, ground + lift, z))
    // Facing the way they go (the characters, and so the skis, face +z).
    const h = heading.applyAxisAngle(up, (-b.rotation * Math.PI) / 2)
    s.object.rotation.y = Math.atan2(h.x, h.z)
    s.object.visible = this.inView(s.object, camera)
    if (!s.object.visible) return
    this.shadows.add(s.object.position.x, s.object.position.y - lift, s.object.position.z, 0, SHADOW.size, SHADOW.size)
    if (!s.character) return
    if (riding !== s.riding) {
      // On or off the lift (or seen for the first time): sitting, or
      // standing on skis (held still: a pose, not an animation, so nothing
      // to play each frame). Bones the new pose's animation doesn't move
      // (the legs, for 'idle') go back to how they were made.
      s.riding = riding
      s.character.play(riding ? 'sit' : 'idle', 0)
      s.character.mixer.update(0)
      if (!riding) {
        // Knees can't bend, so: arms forward as if holding poles.
        s.character.bones['arm-left']?.rotation.set(-0.5, 0, 0.15)
        s.character.bones['arm-right']?.rotation.set(-0.5, 0, -0.15)
      }
      s.skis!.visible = !riding
      s.chair!.visible = riding
    }
    // Leaning into the turns (and forward, down the hill); upright on the lift.
    s.person.rotation.set(riding ? 0 : 0.2, 0, riding ? 0 : lean)
  }
}
