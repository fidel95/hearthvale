import * as THREE from 'three'
import type { Army } from './Army'
import { freeSkeletons, HEIGHT, loadCharacters, type Character } from './characters'
import { sizeOf, type City, type PlacedBuilding } from './City'
import { edgeTiles } from './communityRules'
import { footprintCenter, tileToWorld } from './grid'
import { GroundShadows } from './groundShadows'
import { isStill } from './liveState'
import { ownPart } from './modelLoading'
import { ARMY_BASE, PALETTE_GRIDS, repaintSwatches } from './models'
import { pathToFarthest, Polyline } from './routes'
import type * as Uniforms from './soldiers'
import type { Pose } from './soldiers'

// Life on the Army Base, for looks: a squad of six running through a daily
// drill on the parade ground; a flag that waves and is raised; a sentry
// scanning the horizon from the watchtower; and a helicopter that spins up,
// circles the town and lands. When the town holds a parade (Army.ts), the
// squad marches out along the roads behind a flag bearer and a drummer, and
// comes home when it's over.
//
// The soldiers are townspeople in uniform (soldiers.ts): animated characters
// that walk and run with their own animations, with arms posed by hand for
// the salute, the jumping jacks, the push-ups and the binoculars. Until the
// uniforms have loaded (with the townspeople, once a base is built), or if
// they can't, simple figures stand in.
// The helicopter is the Oil Refinery's (oil-refinery.helicopter.glb),
// painted olive.
//
// Everything is laid out in the base's own coordinates (ARMY_BASE, shared
// with the model) and turned and moved to where the base stands.

const OLIVE = '#5f6b3a'
const DARK_OLIVE = '#3b4226'
const SKIN = ['#f1c9a5', '#d9a47c', '#a86f4c', '#6b4430']
const up = new THREE.Vector3(0, 1, 0)

// How tall a soldier stands: a bit taller than the townspeople, so the
// drill reads from the town's camera (their big helmets hide a lot of them
// from above).
export const SOLDIER_HEIGHT = HEIGHT * 1.3
// The squad's spacing (world units): between ranks when they march, and
// either side of the middle (a soldier is about 0.3 wide, helmet and all);
// and between ranks on parade. They march two abreast round the parade
// ground, kept FILE_SIDE inside its edge so nobody walks into the barracks.
const MARCH_GAP = 0.28
const FILE_SIDE = 0.15
const PARADE_GAP = 0.32
// Where each stands in formation, in the base's own coordinates: three
// ranks of two (ranks along x, files across z), facing the flag (+x). The
// ranks are far enough apart that a push-up (about 0.33 long) doesn't land
// on the rank in front.
export const FORMATION = { ranks: [0.25, -0.15, -0.55], files: [-0.16, 0.16] }
// How fast the walk and run animations play, so feet keep pace with the
// ground (a character HEIGHT tall walks 0.41 a second at normal speed; a
// taller one strides further).
const MARCH_SPEED = 0.55
const RUN_SPEED = 1.1
const MARCH_ANIMATION = MARCH_SPEED / (0.41 * (SOLDIER_HEIGHT / HEIGHT))
const RUN_ANIMATION = RUN_SPEED / (0.7 * (SOLDIER_HEIGHT / HEIGHT))
// Push-ups: how far the body leans forward from upright (radians), down and
// up, and how high it's lifted then (a share of its height). The body
// tips over its feet, which pushes the front of the boots down: lifted this
// much, the boots' toes rest on the ground, and the helmet clears it.
export const PUSH_UP = { lean: [1.3, 1.1], lift: [-0.05, -0.098] }
// The smudge under each soldier's feet (groundShadows.ts): how wide, how dark.
const SHADOW = { size: SOLDIER_HEIGHT * 0.7, darkness: 0.4 }
const MAX_BASES = 4

// The daily drill, in order, with how long each part lasts (seconds).
const DRILL: { phase: Phase; seconds: number }[] = [
  { phase: 'march', seconds: 18 },
  { phase: 'formup', seconds: 3 },
  { phase: 'salute', seconds: 8 },
  { phase: 'jacks', seconds: 9 },
  { phase: 'pushups', seconds: 8 },
  { phase: 'run', seconds: 10 },
  { phase: 'atease', seconds: 6 },
]
type Phase = 'march' | 'formup' | 'salute' | 'jacks' | 'pushups' | 'run' | 'atease' | 'parade'

// ---- Shapes

const materials = new Map<string, THREE.MeshLambertMaterial>()
const material = (color: string) => {
  let m = materials.get(color)
  if (!m) materials.set(color, (m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })))
  return m
}
// The simple figure's shapes: 0.41 tall as made (shrunk to SOLDIER_HEIGHT).
const FIGURE_HEIGHT = 0.41
const GEO = {
  leg: new THREE.BoxGeometry(0.036, 0.13, 0.036).translate(0, -0.065, 0),
  arm: new THREE.BoxGeometry(0.03, 0.12, 0.03).translate(0, -0.06, 0),
  torso: new THREE.CylinderGeometry(0.06, 0.07, 0.15, 6).translate(0, 0.205, 0),
  head: new THREE.IcosahedronGeometry(0.055, 0).translate(0, 0.33, 0),
  helmet: new THREE.SphereGeometry(0.066, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.345, 0),
  drum: new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10).rotateX(Math.PI / 2).translate(0.07, 0.17, 0),
  pole: new THREE.CylinderGeometry(0.006, 0.006, 0.4, 4).translate(0.05, 0.3, 0.09),
  pennant: new THREE.PlaneGeometry(0.14, 0.09).translate(0.12, 0.44, 0.09),
}
// The parade props for a character soldier, in the character's own units
// (HEIGHT tall, facing +z; the soldier is then grown to SOLDIER_HEIGHT, props
// and all): a drum on a sling in front of its middle, and a flag on a tall
// pole held in the right hand, well above the helmets, streaming back.
const C = HEIGHT
const PROPS = {
  drum: new THREE.CylinderGeometry(C * 0.14, C * 0.14, C * 0.12, 12).rotateX(Math.PI / 2),
  pole: new THREE.CylinderGeometry(C * 0.014, C * 0.014, C * 1.6, 4).translate(0, C * 0.6, 0),
  // Made flat along x, then turned a quarter round so it runs back (-z) from the pole.
  pennant: new THREE.PlaneGeometry(C * 0.4, C * 0.24).translate(C * 0.2, C * 1.26, 0).rotateY(Math.PI / 2),
}

interface Soldier {
  root: THREE.Group // placed and turned by the drill; faces +x
  character: Character | null // the townsperson in uniform, once they've loaded
  figure: THREE.Group | null // the simple figure until then
  legs: [THREE.Object3D, THREE.Object3D] // the simple figure's (left, right)
  arms: [THREE.Object3D, THREE.Object3D]
  role: 'flag' | 'drum' | null // who carries what on parade
  props: THREE.Object3D[] // the parade flag or drum, shown only on parade
  from: { pos: THREE.Vector3; yaw: number } // where they were when the current part began
}

function pivot(geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number) {
  const p = new THREE.Group()
  p.position.set(x, y, z)
  const mesh = new THREE.Mesh(geometry, material(color))
  mesh.castShadow = true
  p.add(mesh)
  return p
}

// A simple figure built along +x, with arms and legs that swing on pivots.
function makeFigure(soldier: Soldier) {
  const figure = new THREE.Group()
  for (const [g, c] of [[GEO.torso, OLIVE], [GEO.head, SKIN[Math.floor(Math.random() * SKIN.length)]], [GEO.helmet, DARK_OLIVE]] as const) {
    const m = new THREE.Mesh(g, material(c))
    m.castShadow = true
    figure.add(m)
  }
  soldier.legs = [pivot(GEO.leg, DARK_OLIVE, 0, 0.13, -0.025), pivot(GEO.leg, DARK_OLIVE, 0, 0.13, 0.025)]
  soldier.arms = [pivot(GEO.arm, OLIVE, 0, 0.27, -0.078), pivot(GEO.arm, OLIVE, 0, 0.27, 0.078)]
  figure.add(...soldier.legs, ...soldier.arms)
  if (soldier.role === 'drum') soldier.props.push(new THREE.Mesh(GEO.drum, material('#c8463a')))
  if (soldier.role === 'flag') soldier.props.push(new THREE.Mesh(GEO.pole, material('#dddddd')), new THREE.Mesh(GEO.pennant, material('#2f7fe0')))
  for (const p of soldier.props) figure.add(p)
  figure.scale.setScalar(SOLDIER_HEIGHT / FIGURE_HEIGHT)
  soldier.figure = figure
  soldier.root.add(figure)
}

// A townsperson in uniform, turned a quarter round to face +x like the figure.
function dress(soldier: Soldier, character: Character) {
  if (soldier.figure) soldier.root.remove(soldier.figure)
  soldier.figure = null
  soldier.props = []
  character.root.rotation.y = Math.PI / 2
  character.root.scale.setScalar(SOLDIER_HEIGHT / HEIGHT)
  if (soldier.role) soldier.props.push(carry(character, soldier.role))
  soldier.character = character
  soldier.root.add(character.root)
}

// Give a soldier in uniform their parade prop: the drum or the flag. It hangs
// on a bone (characters.ts hold), so it moves with them.
export function carry(character: Character, role: 'flag' | 'drum'): THREE.Object3D {
  if (role === 'drum') {
    const drum = new THREE.Mesh(PROPS.drum, material('#c8463a'))
    // In front of the belly, from the hips' joint (the torso bone).
    drum.position.set(0, C * 0.12, C * 0.24)
    character.hold('torso', drum)
    return drum
  }
  // In the right hand (the end of the arm, 0.12 of the height below the
  // shoulder), turned back against the arm's raise (strikePose 'flag') so it
  // stands upright.
  const flag = new THREE.Group()
  flag.add(new THREE.Mesh(PROPS.pole, material('#dddddd')), new THREE.Mesh(PROPS.pennant, material('#2f7fe0')))
  flag.position.set(0, -C * 0.12, 0)
  flag.rotation.x = 1.3
  character.hold('arm-right', flag)
  return flag
}

// The uniforms (soldiers.ts) are a download of their own, fetched once
// there's a base and the townspeople have loaded (most towns have no army,
// so it stays out of the game's first download). Null until then.
let uniforms: typeof Uniforms | null = null
let fetching: Promise<void> | null = null
function fetchUniforms() {
  fetching ??= loadCharacters()
    .then(() => import('./soldiers'))
    .then((module) => {
      uniforms = module
    })
    .catch(() => {}) // (no uniforms: the simple figures stay)
}

// Pose a soldier in uniform (soldiers.ts strikePose).
function strike(c: Character, pose: Pose, amount = 0) {
  uniforms?.strikePose(c.bones, pose, amount)
}

// A new soldier: in uniform if the uniforms are in, else a simple figure.
function enlist(role: Soldier['role']): Soldier {
  const root = new THREE.Group()
  root.rotation.order = 'YZX' // face a way, then lean (for push-ups)
  const soldier: Soldier = { root, character: null, figure: null, legs: [root, root], arms: [root, root], role, props: [], from: { pos: new THREE.Vector3(), yaw: 0 } }
  const character = uniforms?.makeSoldier() ?? null
  if (character) dress(soldier, character)
  else makeFigure(soldier)
  return soldier
}

// ---- The helicopter

// The refinery's colors that become olive: 'hazard' (the body and the tail
// boom) and 'roofred' (the stripe and the tail fin). Our palette's swatches
// sit in the order of hv.py's COLORS, 16 to a row: 'hazard' is the 63rd
// (column 14, row 3), 'roofred' the 35th (column 2, row 2).
export const HELICOPTER_PAINT = [
  { name: 'hazard', swatch: { column: 14, row: 3 }, color: OLIVE },
  { name: 'roofred', swatch: { column: 2, row: 2 }, color: DARK_OLIVE },
]
// A third bigger than the refinery's: it fills the base's helipad.
const HELICOPTER_SIZE = 1.3

// The army's copy of a material of the model: painted from an olive copy of
// the palette. Made once for each material.
const olivePaint = new Map<THREE.Material, THREE.Material>()
function paintOlive(model: THREE.Object3D) {
  model.traverse((o) => {
    const mesh = o as THREE.Mesh
    const original = mesh.material as THREE.MeshStandardMaterial | undefined
    if (!mesh.isMesh || !original?.map) return
    let paint = olivePaint.get(original)
    if (!paint) {
      const copy = original.clone()
      copy.map = repaintSwatches(
        original.map,
        HELICOPTER_PAINT.map(({ swatch, color }) => ({ swatch, color, shading: true })),
        PALETTE_GRIDS.hearthvale,
      )
      olivePaint.set(original, (paint = copy))
    }
    mesh.material = paint
  })
}

// Our model is made nose to +z; this file flies it nose first along +x, so
// it's turned a quarter round inside. The rotors are its own (the model
// leaves them out): the main one on top turns about its up axis, the tail
// one about its x axis, at the refinery's spots.
function makeHelicopter() {
  const heli = new THREE.Group()
  heli.rotation.order = 'YZX'
  const model = new THREE.Group()
  model.rotation.y = Math.PI / 2
  model.scale.setScalar(HELICOPTER_SIZE)
  heli.add(model)
  const body = ownPart('oil-refinery.helicopter', () => {
    // If the model can't load: a few boxes in its place.
    const boxes = new THREE.Group()
    const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color))
      m.position.set(x, y, z)
      boxes.add(m)
    }
    for (const side of [-1, 1]) box(0.02, 0.015, 0.32, '#3a3f47', side * 0.09, 0, 0)
    box(0.2, 0.15, 0.3, OLIVE, 0, 0.13, 0.02)
    box(0.17, 0.09, 0.08, '#9fd3f0', 0, 0.15, 0.15)
    box(0.05, 0.05, 0.28, OLIVE, 0, 0.16, -0.26)
    box(0.02, 0.11, 0.06, DARK_OLIVE, 0, 0.17, -0.39)
    return boxes
  })
  ;(body.userData.ready as Promise<void>).then(() => paintOlive(body))
  model.add(body)
  const rotor = new THREE.Group()
  rotor.position.set(0, 0.23, 0.02)
  for (const [w, d] of [[0.62, 0.04], [0.04, 0.62]]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(w, 0.01, d), material('#2b2d33'))
    blade.castShadow = true
    rotor.add(blade)
  }
  const tail = new THREE.Group()
  tail.position.set(0.025, 0.17, -0.39)
  tail.add(new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.14, 0.025), material('#2b2d33')))
  model.add(rotor, tail)
  return { heli, rotor, tail }
}

// A flag on a pole, waving: a strip of cloth whose vertices ripple.
function makeFlag() {
  const geometry = new THREE.PlaneGeometry(0.34, 0.2, 10, 1).translate(0.17, 0, 0)
  const flag = new THREE.Mesh(geometry, material('#2f7fe0'))
  flag.castShadow = true
  return flag
}

const smooth = (t: number) => t * t * (3 - 2 * t)

// ---- One base and everything on it

class BaseLife {
  readonly base: PlacedBuilding
  soldiers: Soldier[]
  flag: THREE.Mesh
  sentry: Soldier
  heli: ReturnType<typeof makeHelicopter>
  group = new THREE.Group()
  drill = 0 // which part of the drill
  phaseTime = 0
  phase: Phase = 'march'
  s = 0 // distance round the parade ground (or along the parade route)
  step = 0 // the marching rhythm
  parade: { lines: Polyline[]; line: number; ending: boolean } | null = null
  heliTime = Math.random() * 20
  rotorSpeed = 0
  loop: Polyline

  constructor(base: PlacedBuilding) {
    this.base = base
    // The marching loop: round the parade ground, FILE_SIDE inside its edge.
    const { x0, x1, z0, z1 } = ARMY_BASE.ground
    const [left, right] = [x0 + FILE_SIDE, x1 - FILE_SIDE]
    const [back, front] = [z0 + FILE_SIDE, z1 - FILE_SIDE]
    const corners = [[left, back], [right, back], [right, front], [left, front], [left, back]]
    this.loop = new Polyline(corners.map(([x, z]) => this.toWorld(x, 0, z)).map((v) => ({ x: v.x, z: v.z })))
    this.soldiers = Array.from({ length: 6 }, (_, i) => enlist(i === 0 ? 'flag' : i === 1 ? 'drum' : null))
    this.sentry = enlist(null)
    this.sentry.root.position.copy(this.toWorld(ARMY_BASE.tower.x, ARMY_BASE.tower.floor, ARMY_BASE.tower.z))
    this.flag = makeFlag()
    this.heli = makeHelicopter()
    this.group.add(...this.soldiers.map((s) => s.root), this.sentry.root, this.flag, this.heli.heli)
  }

  get everyone(): Soldier[] {
    return [...this.soldiers, this.sentry]
  }

  // A point in the base's own coordinates, in the world.
  toWorld(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyAxisAngle(up, this.turn).add(footprintCenter(this.base.tile, sizeOf(this.base)))
  }
  get turn() {
    return (-this.base.rotation * Math.PI) / 2
  }
}

export class ArmyView {
  private scene: THREE.Scene
  private city: City
  private army: Army
  private bases: BaseLife[] = []
  private dirty = true
  private visible = true
  private time = 0
  // A soft smudge under every soldier's feet: like the townspeople, they
  // cast no sun shadow (a moving character is dear to draw twice).
  private shadows: GroundShadows
  // What the camera sees (soldiers out of view aren't drawn or animated).
  private view = new THREE.Frustum()
  private viewMatrix = new THREE.Matrix4()
  private reach = new THREE.Sphere()

  constructor(scene: THREE.Scene, city: City, army: Army) {
    this.scene = scene
    this.city = city
    this.army = army
    this.shadows = new GroundShadows(scene, MAX_BASES * 7, SHADOW.darkness)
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
    if (this.dirty) this.replan()
    this.time += dt
    if (camera) {
      camera.updateMatrixWorld()
      this.view.setFromProjectionMatrix(this.viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    }
    const parading = this.army.paradeUntil(Date.now()) !== null
    this.shadows.begin()
    for (const life of this.bases) {
      // The uniforms have come since this base was planned: into uniform.
      if (uniforms) for (const s of life.everyone) if (!s.character) this.dressUp(s)
      this.runSquad(life, dt, parading, camera)
      this.waveFlag(life)
      this.watch(life, dt, camera)
      this.fly(life, dt)
    }
    this.shadows.end()
  }

  private clear() {
    for (const life of this.bases) {
      this.scene.remove(life.group)
      freeSkeletons(life.group)
    }
    this.bases = []
  }

  private replan() {
    this.dirty = false
    // Keep bases that are still there (so the drill doesn't restart), add new ones.
    const built = [...this.city.all()].filter((b) => b.type.id === 'army-base' && this.city.isBuilt(b))
    for (const life of [...this.bases]) {
      const still = built.find((b) => b.id === life.base.id && b.tile.x === life.base.tile.x && b.tile.z === life.base.tile.z && b.rotation === life.base.rotation)
      if (!still) {
        this.scene.remove(life.group)
        freeSkeletons(life.group)
        this.bases.splice(this.bases.indexOf(life), 1)
      }
    }
    for (const b of built) {
      if (this.bases.some((l) => l.base.id === b.id)) continue
      fetchUniforms() // (once, for the first base)
      const life = new BaseLife(b)
      // Start in step on the parade ground (not sliding in from somewhere else).
      life.soldiers.forEach((s, i) => {
        const L = life.loop.length
        const p = life.loop.at((((-Math.floor(i / 2) * MARCH_GAP) % L) + L) % L, i % 2 === 0 ? -FILE_SIDE : FILE_SIDE)
        s.root.position.set(p.x, 0, p.z)
        s.root.rotation.y = p.angle
        s.from = { pos: s.root.position.clone(), yaw: p.angle }
      })
      this.scene.add(life.group)
      this.bases.push(life)
    }
  }

  // Swap a simple figure for a townsperson in uniform, where it stands.
  private dressUp(soldier: Soldier) {
    const character = uniforms?.makeSoldier()
    if (character) dress(soldier, character)
  }

  // Is this soldier in view? (A generous ball round them.) Out of view,
  // they're hidden and their animation waits.
  private inView(s: Soldier, camera?: THREE.Camera): boolean {
    if (!camera) return true
    this.reach.center.copy(s.root.position)
    this.reach.center.y += SOLDIER_HEIGHT / 2
    this.reach.radius = SOLDIER_HEIGHT * 1.5
    return this.view.intersectsSphere(this.reach)
  }

  // ---- The squad

  private setPhase(life: BaseLife, phase: Phase) {
    life.phase = phase
    life.phaseTime = 0
    for (const s of life.soldiers) s.from = { pos: s.root.position.clone(), yaw: s.root.rotation.y }
  }

  private runSquad(life: BaseLife, dt: number, parading: boolean, camera?: THREE.Camera) {
    life.phaseTime += dt
    // A parade starts: off they go, whatever the drill was doing.
    if (parading && !life.parade) {
      const start = edgeTiles(life.base).find(this.city.isRoad)
      const path = start && pathToFarthest(start, this.city.isRoad)
      if (path && path.length >= 3) {
        const points = path.map((t) => {
          const c = tileToWorld(t)
          return { x: c.x, z: c.z }
        })
        life.parade = { lines: [new Polyline(points), new Polyline([...points].reverse())], line: 0, ending: false }
        life.s = 0
        this.setPhase(life, 'parade')
      }
    }
    if (life.parade && !parading) life.parade.ending = true

    if (life.phase !== 'parade') {
      const current = DRILL[life.drill]
      if (life.phaseTime >= current.seconds) {
        life.drill = (life.drill + 1) % DRILL.length
        if (DRILL[life.drill].phase === 'march') life.s = 0
        this.setPhase(life, DRILL[life.drill].phase)
      }
    }

    const phase = life.phase
    const marching = phase === 'march' || phase === 'run' || phase === 'parade' || (phase === 'formup' && life.phaseTime < 2.5)
    life.step += dt * (phase === 'run' ? 15 : 9)
    if (phase === 'march' || phase === 'parade') life.s += dt * MARCH_SPEED
    if (phase === 'run') life.s += dt * RUN_SPEED

    life.soldiers.forEach((soldier, i) => {
      for (const p of soldier.props) p.visible = phase === 'parade'
      const row = Math.floor(i / 2)
      const side = i % 2 === 0 ? -FILE_SIDE : FILE_SIDE
      let target: { x: number; z: number; angle: number }
      if (phase === 'parade' && life.parade) {
        target = this.paradePose(life, row, side)
      } else if (phase === 'march' || phase === 'run') {
        const L = life.loop.length
        target = life.loop.at((((life.s - row * MARCH_GAP) % L) + L) % L, side)
      } else {
        // In ranks facing the flag (FORMATION): the pairs that marched
        // together stand side by side.
        const across = FORMATION.files.length
        const p = life.toWorld(FORMATION.ranks[Math.floor(i / across)], 0, FORMATION.files[i % across])
        target = { x: p.x, z: p.z, angle: life.turn }
      }
      // Ease from wherever they were into each new part of the drill.
      const blend = smooth(Math.min(1, life.phaseTime / 1.2))
      const pos = soldier.from.pos.clone().lerp(new THREE.Vector3(target.x, 0, target.z), blend)
      let turn = target.angle - soldier.from.yaw
      turn = Math.atan2(Math.sin(turn), Math.cos(turn))
      soldier.root.position.set(pos.x, 0, pos.z)
      soldier.root.rotation.set(0, soldier.from.yaw + turn * blend, 0)
      soldier.root.visible = this.inView(soldier, camera)
      if (soldier.root.visible) {
        this.pose(soldier, phase, marching, life.step, life.phaseTime, dt)
        this.shadows.add(pos.x, 0, pos.z, 0, SHADOW.size, SHADOW.size)
      }
    })

    // The parade's over and the squad is back where it started: back to drill.
    const back = life.parade && life.parade.line === 1 && life.s >= life.parade.lines[1].length
    if (life.parade && back && life.parade.ending) {
      life.parade = null
      life.drill = DRILL.length - 1 // stand at ease, then start the day again
      this.setPhase(life, 'atease')
    } else if (life.parade && life.s >= life.parade.lines[life.parade.line].length) {
      life.parade.line = (life.parade.line + 1) % 2
      life.s = 0
    }
  }

  private paradePose(life: BaseLife, row: number, side: number) {
    const parade = life.parade!
    const line = parade.lines[parade.line]
    return line.at(Math.max(0, life.s - row * PARADE_GAP), side)
  }

  // Arms and legs for each part of the drill.
  private pose(s: Soldier, phase: Phase, marching: boolean, step: number, t: number, dt: number) {
    s.root.position.y = 0
    s.root.rotation.z = 0
    if (s.character) this.poseCharacter(s, s.character, phase, marching, step, t, dt)
    else this.poseFigure(s, phase, marching, step, t)
  }

  // A townsperson in uniform: walking and running are its own animations
  // (sped up to keep pace); the rest is standing (the 'idle' animation)
  // with the arms posed by hand on top (soldiers.ts strikePose).
  private poseCharacter(s: Soldier, c: Character, phase: Phase, marching: boolean, step: number, t: number, dt: number) {
    const running = phase === 'run'
    c.play(marching ? (running ? 'sprint' : 'walk') : 'idle')
    c.mixer.timeScale = marching ? (running ? RUN_ANIMATION : MARCH_ANIMATION) : 1
    // The animation sets every bone; the poses below then change some, until the next frame.
    c.mixer.update(dt)
    if (marching) {
      if (phase === 'parade' && s.role === 'flag') strike(c, 'flag')
      if (phase === 'parade' && s.role === 'drum') strike(c, 'drum', Math.abs(Math.sin(step * 2)))
      return
    }
    switch (phase) {
      case 'salute':
        // Right hand up while the flag goes up (a moment after they've stopped).
        if (t > 0.6) strike(c, 'salute')
        break
      case 'jacks': {
        const open = (1 - Math.cos(t * 7)) / 2
        strike(c, 'jacks', open)
        s.root.position.y = Math.sin(open * Math.PI) * SOLDIER_HEIGHT * 0.06
        break
      }
      case 'pushups': {
        // Face down, arms straight down to the ground, pushing up and down.
        const push = (1 - Math.cos(t * 4)) / 2 // 0 down, 1 up
        const [downLean, upLean] = PUSH_UP.lean
        const [downLift, upLift] = PUSH_UP.lift
        const lean = downLean + (upLean - downLean) * push
        s.root.rotation.z = -lean
        s.root.position.y = SOLDIER_HEIGHT * (downLift + (upLift - downLift) * push)
        strike(c, 'pushup', lean)
        break
      }
    }
  }

  // The simple figure (until the uniforms load): arms and legs on pivots.
  private poseFigure(s: Soldier, phase: Phase, marching: boolean, step: number, t: number) {
    const [leftLeg, rightLeg] = s.legs
    const [leftArm, rightArm] = s.arms
    for (const limb of [leftLeg, rightLeg, leftArm, rightArm]) limb.rotation.set(0, 0, 0)
    // (Heights below are for the figure as made, 0.41 tall; the figure is shrunk.)
    const k = SOLDIER_HEIGHT / FIGURE_HEIGHT
    if (marching) {
      const swing = Math.sin(step) * (phase === 'run' ? 0.9 : 0.6)
      leftLeg.rotation.z = swing
      rightLeg.rotation.z = -swing
      leftArm.rotation.z = -swing * 0.8
      rightArm.rotation.z = swing * 0.8
      if (phase === 'parade') {
        // The flag bearer holds the flag up; the drummer beats the drum.
        if (s.role === 'flag') rightArm.rotation.z = 1.2
        if (s.role === 'drum') leftArm.rotation.z = rightArm.rotation.z = 1.0 + Math.abs(Math.sin(step * 2)) * 0.4
      }
      s.root.position.y = Math.abs(Math.sin(step)) * 0.015 * k
      return
    }
    switch (phase) {
      case 'salute':
        // Right hand to the brow while the flag goes up.
        rightArm.rotation.set(-0.5, 0, 2.5)
        break
      case 'jacks': {
        const open = (1 - Math.cos(t * 7)) / 2
        leftArm.rotation.x = open * 2.8
        rightArm.rotation.x = -open * 2.8
        leftLeg.rotation.x = open * 0.35
        rightLeg.rotation.x = -open * 0.35
        s.root.position.y = Math.sin(open * Math.PI) * 0.02 * k
        break
      }
      case 'pushups': {
        // Face down, arms straight to the ground, pushing up and down.
        const push = (1 - Math.cos(t * 4)) / 2
        s.root.rotation.z = -Math.PI / 2 + 0.25 + push * 0.12
        s.root.position.y = (0.06 + push * 0.035) * k
        leftArm.rotation.z = rightArm.rotation.z = Math.PI / 2 - 0.2
        break
      }
    }
  }

  // ---- The flag

  private waveFlag(life: BaseLife) {
    const { flag: spot } = ARMY_BASE
    // Lowered while the squad forms up; raised during the salute; flying otherwise.
    const { phase, phaseTime } = life
    const height =
      phase === 'formup'
        ? spot.top - (spot.top - spot.bottom) * smooth(Math.min(1, phaseTime / 2.5))
        : phase === 'salute'
          ? spot.bottom + (spot.top - spot.bottom) * smooth(Math.min(1, phaseTime / 6))
          : spot.top
    life.flag.position.copy(life.toWorld(spot.x + 0.025, height, spot.z))
    life.flag.rotation.y = life.turn
    const pos = life.flag.geometry.attributes.position as THREE.BufferAttribute
    // (With Reduce motion the cloth holds still, in one gentle ripple.)
    const time = isStill() ? 0 : this.time
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      pos.setZ(i, Math.sin(x * 18 - time * 6) * 0.03 * (x / 0.34))
    }
    pos.needsUpdate = true
  }

  // ---- The sentry in the watchtower: looking slowly round, now and then through binoculars.

  private watch(life: BaseLife, dt: number, camera?: THREE.Camera) {
    const s = life.sentry
    s.root.rotation.y = life.turn + Math.sin(this.time * 0.35) * 1.6
    s.root.visible = this.inView(s, camera)
    if (!s.root.visible) return
    const floor = ARMY_BASE.tower.floor
    this.shadows.add(s.root.position.x, floor, s.root.position.z, 0, SHADOW.size, SHADOW.size)
    const looking = Math.sin(this.time * 0.35) > 0.6 || Math.sin(this.time * 0.35) < -0.6
    if (s.character) {
      s.character.play('idle')
      s.character.mixer.update(dt)
      if (looking) strike(s.character, 'binoculars')
      return
    }
    s.arms[0].rotation.z = s.arms[1].rotation.z = looking ? 2.3 : 0
    s.arms[0].rotation.x = looking ? -0.4 : 0
    s.arms[1].rotation.x = looking ? 0.4 : 0
  }

  // ---- The helicopter: parked, spin up, lift off, a lap of the town, land, spin down.

  private fly(life: BaseLife, dt: number) {
    const PARKED = 25
    const SPIN = 4
    const LIFT = 4
    const CIRCUIT = 24
    const total = PARKED + SPIN + LIFT + CIRCUIT + LIFT + SPIN
    life.heliTime = (life.heliTime + dt) % total
    const t = life.heliTime
    const radius = 7
    const cruise = 2.6
    let height = 0
    let angle = 0 // round the circuit
    let bank = 0
    let rotorTarget = 0
    if (t < PARKED) rotorTarget = 0
    else if (t < PARKED + SPIN) rotorTarget = 30
    else if (t < PARKED + SPIN + LIFT) {
      rotorTarget = 30
      height = cruise * smooth((t - PARKED - SPIN) / LIFT)
    } else if (t < PARKED + SPIN + LIFT + CIRCUIT) {
      rotorTarget = 30
      const u = (t - PARKED - SPIN - LIFT) / CIRCUIT
      angle = u * Math.PI * 2
      height = cruise + Math.sin(u * Math.PI) * 1.4
      bank = 0.35 * Math.sin(Math.min(1, u * 8) * Math.PI / 2) * Math.sin(Math.min(1, (1 - u) * 8) * Math.PI / 2)
    } else if (t < PARKED + SPIN + LIFT + CIRCUIT + LIFT) {
      rotorTarget = 30
      height = cruise * (1 - smooth((t - PARKED - SPIN - LIFT - CIRCUIT) / LIFT))
    } else rotorTarget = 0
    life.rotorSpeed += (rotorTarget - life.rotorSpeed) * Math.min(1, dt * 0.8)
    life.heli.rotor.rotation.y += life.rotorSpeed * dt
    life.heli.tail.rotation.x += life.rotorSpeed * dt * 1.5
    // The circuit: a circle that starts and ends over the pad, heading away from the base.
    const local = new THREE.Vector3(ARMY_BASE.pad.x + radius * (1 - Math.cos(angle)), 0.05 + height, ARMY_BASE.pad.z - radius * Math.sin(angle))
    const heading = new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle))
    this.placeHeli(life, local, heading, bank)
  }

  private placeHeli(life: BaseLife, local: THREE.Vector3, heading: THREE.Vector3, bank: number) {
    const world = life.toWorld(local.x, local.y, local.z)
    const h = heading.clone().applyAxisAngle(up, life.turn)
    life.heli.heli.position.copy(world)
    life.heli.heli.rotation.set(-bank, Math.atan2(-h.z, h.x), local.y > 0.3 ? -0.08 : 0)
  }
}
