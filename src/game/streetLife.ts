import * as THREE from 'three'
import type { BuildingType } from './buildings'
import { HEIGHT, charactersReady, makeCharacter, type Character } from './characters'
import { clockHour, isStill, seasonOnShow } from './liveState'
import type { Season } from './seasons'
import { yardKind } from './yards'

// Life around the houses, shops and town buildings:
//   - shopkeepers who step out now and then: a baker sweeping the pavement,
//     a florist watering the buckets, a waiter going round the café tables,
//   - pets: a cat on the doorstep, flicking its tail; a dog trotting about
//     the front yard,
//   - washing on a line beside some houses, flapping in the breeze,
//   - flags waving over the town's public buildings,
//   - the season on the doorstep: tulips in spring, a paddling pool in
//     summer, pumpkins in fall, a snowman in winter.
//
// Like the clock hands and ducks (liveParts.ts), these move, so they're made
// fresh for every building (each needs its own animate function), not shared
// like a yard. Their shapes and paints ARE shared: a building only adds a few
// small objects of its own.
//
// Everything is placed in the building's own coordinates: the lot's middle
// is (0, 0), +z is the front, toward the street. `box` is where the building
// itself stands on its lot (measured from its model: models.ts).

// Which public buildings fly a flag, and its colors (the field, then the stripe).
const FLAGS: Record<string, [string, string]> = {
  'town-hall': ['#2f6fd0', '#ffd23f'],
  school: ['#d6402f', '#f4f6f8'],
  'police-station': ['#1f3f8a', '#f4f6f8'],
  'fire-station': ['#c8261f', '#ffd23f'],
  hospital: ['#f4f6f8', '#d6402f'],
  library: ['#3f8f3a', '#f4f6f8'],
}

// What each shop's keeper does out front (anyone not listed sweeps).
type Chore = 'sweep' | 'water' | 'serve'
const CHORES: Record<string, Chore> = {
  cafe: 'serve',
  restaurant: 'serve',
  'flower-shop': 'water',
}

// Does this building get any street life?
export function hasStreetLife(type: BuildingType): boolean {
  return yardKind(type) !== null || type.id in FLAGS
}

// The moving parts for one building (null if it gets none).
// variant: a whole number that differs between buildings (their id), to vary them.
export function createStreetLife(type: BuildingType, box: THREE.Box3, variant: number): THREE.Group | null {
  const kind = yardKind(type)
  const hx = type.size.x / 2
  const hz = type.size.z / 2
  const group = new THREE.Group()
  group.name = 'street-life'
  const animations: ((seconds: number) => void)[] = []
  const look = Math.abs(variant) % 3 // the same look number the yard uses (yards.ts)

  if (kind === 'home') {
    const front = box.max.z
    const frontRoom = hz - front
    // The flower bed's side of the path (yards.ts): the decorations go on the other.
    const side = look === 2 ? 1 : -1
    const pet = Math.abs(variant) % 3
    if (pet === 0) animations.push(addCat(group, 0.1 * -side, front + 0.045, variant))
    else if (pet === 1 && frontRoom > 0.16) animations.push(addDog(group, front + frontRoom * 0.5, Math.min(0.3, hx - 0.25), variant))
    // Washing on a line, at the house's right side (the side the camera sees).
    const rightRoom = hx - box.max.x
    if (Math.abs(variant) % 4 === 1 && rightRoom > 0.13) {
      const z0 = Math.max(box.min.z + 0.2, -hz + 0.4)
      const z1 = front - 0.02
      if (z1 - z0 > 0.22) animations.push(addWashing(group, box.max.x + rightRoom / 2, z0, z1, variant))
    }
    animations.push(addSeasonal(group, side, front, frontRoom, variant))
  }

  if (kind === 'shop') {
    const front = box.max.z
    const middle = (box.min.x + box.max.x) / 2
    animations.push(addShopkeeper(group, CHORES[type.id] ?? 'sweep', middle, front + 0.05, Math.min(0.4, (box.max.x - box.min.x) / 2 - 0.1), variant))
  }

  const flag = FLAGS[type.id]
  if (flag) animations.push(addFlag(group, hx - 0.1, hz - 0.1, flag))

  group.userData.animate = (seconds: number) => {
    for (const animate of animations) animate(seconds)
  }
  return group
}

// ---- Shared shapes and paints (made once)

const paints = new Map<string, THREE.MeshStandardMaterial>()
function paint(color: string): THREE.MeshStandardMaterial {
  let material = paints.get(color)
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true })
    paints.set(color, material)
  }
  return material
}
const shapes = new Map<string, THREE.BufferGeometry>()
function shape(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geometry = shapes.get(key)
  if (!geometry) {
    geometry = make()
    shapes.set(key, geometry)
  }
  return geometry
}
// A mesh of a shared shape and paint, at (x, y, z) inside `parent`.
function piece(parent: THREE.Object3D, key: string, make: () => THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(shape(key, make), paint(color))
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  parent.add(mesh)
  return mesh
}
const ball = (r: number) => () => new THREE.IcosahedronGeometry(r, 1)
const block = (w: number, h: number, d: number) => () => new THREE.BoxGeometry(w, h, d)
const rod = (r: number, h: number) => () => new THREE.CylinderGeometry(r, r, h, 6)

// Is it daytime (when shopkeepers are out and dogs play outside)?
const daytime = () => {
  const h = clockHour()
  return h >= 7 && h < 20.5
}

// A smooth number from 0 to 1 that eases in and out.
const ease = (t: number) => t * t * (3 - 2 * t)

// ---- Shopkeepers

// A shopkeeper's round: out of the door, along the shop front stopping at
// a few spots to do their chore, and back in. Every CYCLE seconds; the
// round takes about a third of that. Each leg is LEG seconds: WALK walking,
// then the chore.
const CYCLE = 48
// Shopkeepers stand a little taller than the walkers, to be seen from up high.
const KEEPER_SIZE = 1.35
const LEG = 3.8
const WALK = 1.3

function addShopkeeper(group: THREE.Group, chore: Chore, middle: number, z: number, reach: number, variant: number) {
  const holder = new THREE.Group()
  holder.visible = false
  group.add(holder)
  // Where they stop: a few spots along the front, then back to the door.
  const spots = [-0.7, 0.1, 0.8, -0.2].map((k) => middle + k * reach)
  const path = [middle, ...spots, middle]
  const legs = path.length - 1
  const offset = (variant * 7.3) % CYCLE
  let keeper: Character | null = null
  let tool: THREE.Object3D | null = null
  let last = 0

  return (seconds: number) => {
    const dt = Math.min(0.1, Math.max(0, seconds - last))
    last = seconds
    const t = (seconds + offset) % CYCLE
    const out = t < legs * LEG && daytime() && !isStill()
    holder.visible = out
    if (!out) return
    // The people are downloaded with the walkers (PeopleView); until then, nobody.
    if (!keeper) {
      if (!charactersReady()) return
      keeper = makeCharacter({ outfit: Math.abs(variant) % 7 })
      if (!keeper) return
      holder.add(keeper.root)
      tool = makeTool(chore)
      keeper.root.add(tool)
    }
    const leg = Math.floor(t / LEG)
    const within = t - leg * LEG
    const from = path[leg]
    const to = path[leg + 1]
    const walking = within < WALK
    const k = walking ? ease(within / WALK) : 1
    holder.position.set(from + (to - from) * k, 0, z)
    // Coming out of the door and going back in: they grow out of (and back
    // into) the doorway rather than popping up.
    const first = leg === 0 && within < 0.5
    const lastLeg = leg === legs - 1 && within > LEG - 0.5
    holder.scale.setScalar((first ? within / 0.5 : lastLeg ? (LEG - within) / 0.5 : 1) * KEEPER_SIZE)
    // Facing the way they walk, or out toward the street for the chore.
    const facing = walking && Math.abs(to - from) > 0.01 ? (to > from ? Math.PI / 2 : -Math.PI / 2) : 0
    holder.rotation.y += (facing - holder.rotation.y) * Math.min(1, dt * 10)
    keeper.play(walking ? 'walk' : 'idle')
    keeper.mixer.update(dt)
    // The chore: a broom swishing, a watering can tipping, a tray held out.
    if (tool) {
      const doing = walking ? 0 : 1
      if (chore === 'sweep') tool.rotation.z = doing * Math.sin(seconds * 7) * 0.45
      else if (chore === 'water') tool.rotation.x = doing * (0.5 + Math.sin(seconds * 2) * 0.15)
      else tool.position.y = HEIGHT * (0.55 + doing * 0.04 * Math.sin(seconds * 3))
    }
  }
}

// What a shopkeeper holds (in their own units: HEIGHT tall, facing +z).
function makeTool(chore: Chore): THREE.Object3D {
  const tool = new THREE.Group()
  if (chore === 'sweep') {
    // A broom, its top in the hands, its bristles on the ground in front.
    tool.position.set(0.03, HEIGHT * 0.5, 0.05)
    const stick = piece(tool, 'broom-stick', rod(0.008, HEIGHT * 0.55), '#b5824a', 0, -HEIGHT * 0.22, 0)
    stick.rotation.x = 0.35
    piece(tool, 'broom-head', block(0.05, 0.025, 0.02), '#e8c55a', 0, -HEIGHT * 0.48, 0.09)
  } else if (chore === 'water') {
    // A green watering can, held out in front.
    tool.position.set(0.03, HEIGHT * 0.42, 0.06)
    piece(tool, 'can', rod(0.018, 0.035), '#3f8f3a')
    const spout = piece(tool, 'spout', rod(0.004, 0.04), '#3f8f3a', 0, 0.01, 0.025)
    spout.rotation.x = 1.0
  } else {
    // A tray with two cups.
    tool.position.set(0.04, HEIGHT * 0.55, 0.05)
    piece(tool, 'tray', () => new THREE.CylinderGeometry(0.028, 0.028, 0.004, 10), '#c8d0d8')
    piece(tool, 'cup', rod(0.007, 0.012), '#f4f6f8', -0.01, 0.008, 0)
    piece(tool, 'cup', rod(0.007, 0.012), '#f4f6f8', 0.012, 0.008, 0.006)
  }
  return tool
}

// ---- Pets

// Pets and doorstep things are drawn a little bigger than life, to read from up high.
const PET_SIZE = 2
const DECOR_SIZE = 2.1

const CAT_COATS = ['#e08a3c', '#2b2b30', '#9a9aa2', '#f4efe6']
const DOG_COATS = ['#a8703c', '#f0e6d2', '#3a3230', '#d9a55a']

// A cat sitting on the doorstep, flicking its tail and now and then turning
// its head to watch the street.
function addCat(group: THREE.Group, x: number, z: number, variant: number) {
  const coat = CAT_COATS[Math.abs(variant >> 2) % CAT_COATS.length]
  const cat = new THREE.Group()
  cat.position.set(x, 0, z)
  cat.rotation.y = 0.5 - (variant % 2)
  cat.scale.setScalar(PET_SIZE)
  piece(cat, 'cat-body', () => new THREE.IcosahedronGeometry(0.024, 1).scale(1, 1.25, 1.1), coat, 0, 0.028, 0)
  const head = new THREE.Group()
  head.position.set(0, 0.062, 0.01)
  cat.add(head)
  piece(head, 'cat-head', ball(0.017), coat)
  for (const side of [-1, 1]) {
    const ear = piece(head, 'cat-ear', () => new THREE.ConeGeometry(0.007, 0.014, 4), coat, side * 0.009, 0.016, 0)
    ear.rotation.z = -side * 0.3
  }
  const tail = new THREE.Group()
  tail.position.set(0, 0.008, -0.022)
  cat.add(tail)
  const t = piece(tail, 'cat-tail', () => new THREE.CylinderGeometry(0.004, 0.005, 0.05, 5).translate(0, 0.025, 0), coat)
  t.rotation.x = -1.1
  group.add(cat)
  const offset = variant * 3.1
  return (seconds: number) => {
    if (isStill()) return
    const s = seconds + offset
    tail.rotation.y = Math.sin(s * 2.2) * 0.6
    // Every so often it turns to look at something, then back.
    const glance = Math.max(0, Math.sin(s * 0.35)) ** 6
    head.rotation.y = glance * 0.9
  }
}

// A dog trotting back and forth across the front yard, stopping to sit and
// wag its tail. It goes indoors at night.
function addDog(group: THREE.Group, z: number, range: number, variant: number) {
  const coat = DOG_COATS[Math.abs(variant >> 2) % DOG_COATS.length]
  const dog = new THREE.Group()
  dog.position.set(0, 0, z)
  dog.scale.setScalar(PET_SIZE)
  const body = new THREE.Group()
  dog.add(body)
  // Built facing +x (the way it trots to start with).
  piece(body, 'dog-body', block(0.07, 0.035, 0.032), coat, 0, 0.045, 0)
  piece(body, 'dog-head', block(0.03, 0.03, 0.028), coat, 0.043, 0.07, 0)
  piece(body, 'dog-nose', block(0.016, 0.014, 0.016), '#2b2b30', 0.063, 0.064, 0)
  for (const side of [-1, 1]) piece(body, 'dog-ear', block(0.012, 0.018, 0.006), '#5a3a22', 0.04, 0.08, side * 0.016)
  const legs: THREE.Mesh[] = []
  for (const [lx, lz] of [[0.025, 0.011], [0.025, -0.011], [-0.025, 0.011], [-0.025, -0.011]]) {
    legs.push(piece(body, 'dog-leg', () => new THREE.BoxGeometry(0.01, 0.03, 0.01).translate(0, -0.015, 0), coat, lx, 0.03, lz))
  }
  const tail = new THREE.Group()
  tail.position.set(-0.035, 0.058, 0)
  body.add(tail)
  piece(tail, 'dog-tail', () => new THREE.BoxGeometry(0.006, 0.028, 0.006).translate(0, 0.014, 0), coat).rotation.z = 0.6
  group.add(dog)
  const offset = variant * 5.7
  return (seconds: number) => {
    dog.visible = daytime()
    if (!dog.visible || isStill()) return
    // A 16-second routine: trot right (5 s), sit (3 s), trot back left (5 s), sit (3 s).
    const t = (seconds + offset) % 16
    const trotting = t < 5 || (t >= 8 && t < 13)
    const goingRight = t < 8
    const k = t < 5 ? t / 5 : t < 8 ? 1 : t < 13 ? 1 - (t - 8) / 5 : 0
    dog.position.x = -range + 2 * range * ease(k)
    dog.rotation.y = goingRight ? 0 : Math.PI
    if (!trotting) dog.rotation.y += goingRight ? -1.2 : 1.2 // sits turned toward the street
    // Legs swinging and a little bounce while trotting; sitting, the back end drops.
    const step = Math.sin(seconds * 16)
    legs.forEach((leg, i) => (leg.rotation.z = trotting ? step * 0.6 * (i % 2 ? 1 : -1) * (i < 2 ? 1 : -1) : 0))
    body.position.y = trotting ? Math.abs(step) * 0.006 : 0
    body.rotation.z = trotting ? 0 : 0.35
    tail.rotation.x = Math.sin(seconds * (trotting ? 10 : 18)) * 0.6
  }
}

// ---- Washing on the line

const WASHING = ['#f4f6f8', '#7fb8e8', '#ff8a8a', '#ffd23f', '#9be08a']

function addWashing(group: THREE.Group, x: number, z0: number, z1: number, variant: number) {
  const line = new THREE.Group()
  const top = 0.2
  for (const z of [z0, z1]) piece(line, 'line-post', () => new THREE.BoxGeometry(0.012, top, 0.012).translate(0, top / 2, 0), '#8a6a4a', x, 0, z)
  const rope = piece(line, `rope-${(z1 - z0).toFixed(2)}`, () => new THREE.BoxGeometry(0.003, 0.003, z1 - z0), '#e8e2d4', x, top - 0.01, (z0 + z1) / 2)
  rope.castShadow = false
  // The clothes: each hangs from the line and swings on it.
  const clothes: THREE.Group[] = []
  const count = Math.max(2, Math.min(5, Math.floor((z1 - z0) / 0.07)))
  for (let i = 0; i < count; i++) {
    const hanger = new THREE.Group()
    hanger.position.set(x, top - 0.01, z0 + ((i + 0.5) / count) * (z1 - z0))
    const tall = i % 2 ? 0.06 : 0.045
    piece(hanger, `cloth-${tall}`, () => new THREE.BoxGeometry(0.004, tall, 0.045).translate(0, -tall / 2, 0), WASHING[(i + variant) % WASHING.length])
    line.add(hanger)
    clothes.push(hanger)
  }
  group.add(line)
  return (seconds: number) => {
    // Washing isn't hung out in winter.
    line.visible = seasonOnShow() !== 'winter'
    if (!line.visible || isStill()) return
    clothes.forEach((c, i) => (c.rotation.z = 0.15 + Math.sin(seconds * 2.4 + i * 0.9) * 0.22))
  }
}

// ---- Flags

function addFlag(group: THREE.Group, x: number, z: number, [field, stripe]: [string, string]) {
  const top = 0.95
  piece(group, 'flagpole', () => new THREE.CylinderGeometry(0.008, 0.01, top, 6).translate(0, top / 2, 0), '#d9dde2', x, 0, z)
  piece(group, 'flag-knob', ball(0.014), '#e8b84a', x, top + 0.01, z)
  // The flag: a row of thin strips, each swinging a little later than the
  // one before it, so a wave runs along the cloth.
  const strips: THREE.Mesh[] = []
  const count = 6
  const length = 0.24
  const high = 0.15
  for (let i = 0; i < count; i++) {
    const color = i === 1 || i === 2 ? stripe : field
    const strip = piece(group, 'flag-strip', block(length / count + 0.002, high, 0.006), color, x - 0.01 - (i + 0.5) * (length / count), top - 0.02 - high / 2, z)
    strips.push(strip)
  }
  return (seconds: number) => {
    if (isStill()) return
    strips.forEach((strip, i) => {
      const k = (i + 1) / count // the free end moves the most
      strip.position.z = z + Math.sin(seconds * 4 - i * 0.9) * 0.025 * k
      strip.rotation.y = Math.cos(seconds * 4 - i * 0.9) * 0.5 * k
    })
  }
}

// ---- The season on the doorstep

function addSeasonal(group: THREE.Group, side: number, front: number, frontRoom: number, variant: number) {
  const sets: Partial<Record<Season, THREE.Group>> = {}
  const make = (season: Season) => {
    const g = new THREE.Group()
    g.visible = false
    group.add(g)
    sets[season] = g
    return g
  }
  // Spring: tulips in pots by the door.
  const spring = make('spring')
  for (const [i, dx] of [0.08, 0.15].entries()) {
    piece(spring, 'pot', () => new THREE.CylinderGeometry(0.018, 0.013, 0.025, 8).translate(0, 0.0125, 0), '#c8703c', -side * dx, 0, front + 0.035)
    for (const [fx, fz] of [[-0.006, 0], [0.006, 0.004], [0, -0.006]]) {
      piece(spring, 'stem', rod(0.0018, 0.03), '#3f8f3a', -side * dx + fx, 0.04, front + 0.035 + fz)
      piece(spring, 'tulip', ball(0.007), i === 0 ? '#ff5c8a' : '#ffd23f', -side * dx + fx, 0.058, front + 0.035 + fz)
    }
  }
  // Summer: a paddling pool on the lawn, at every other house with room.
  const summer = make('summer')
  if (variant % 2 === 0 && frontRoom > 0.22) {
    const pool = new THREE.Group()
    pool.position.set(-side * 0.3, 0, Math.min(front + frontRoom * 0.5, front + frontRoom - 0.17)) // (kept inside the lot)
    pool.scale.setScalar(DECOR_SIZE)
    summer.add(pool)
    piece(pool, 'pool-rim', () => new THREE.TorusGeometry(0.06, 0.014, 6, 14).rotateX(Math.PI / 2), '#4fb8f0', 0, 0.014, 0)
    piece(pool, 'pool-water', () => new THREE.CylinderGeometry(0.058, 0.058, 0.02, 14), '#9fe0f8', 0, 0.01, 0)
    piece(pool, 'beach-ball', ball(0.014), '#ff5c8a', 0.085, 0.014, 0.03)
  }
  // Fall: pumpkins on the step.
  const fall = make('fall')
  for (const [dx, r] of [[0.085, 0.02], [0.13, 0.014]]) {
    piece(fall, `pumpkin-${r}`, () => new THREE.IcosahedronGeometry(r, 1).scale(1.2, 0.85, 1.2), '#f08a24', -side * dx, r * 0.8, front + 0.04)
    piece(fall, 'pumpkin-stem', rod(0.003, 0.01), '#5a7a2a', -side * dx, r * 1.65, front + 0.04)
  }
  // Winter: a snowman in the front yard, with a carrot nose and a hat.
  const winter = make('winter')
  if (frontRoom > 0.2) {
    const snowman = new THREE.Group()
    snowman.position.set(-side * 0.3, 0, Math.min(front + frontRoom * 0.5, front + frontRoom - 0.1))
    snowman.scale.setScalar(DECOR_SIZE)
    winter.add(snowman)
    const sx = 0
    const sz = 0
    piece(snowman, 'snow-low', ball(0.04), '#f8fafc', sx, 0.035, sz)
    piece(snowman, 'snow-mid', ball(0.03), '#f8fafc', sx, 0.09, sz)
    piece(snowman, 'snow-head', ball(0.021), '#f8fafc', sx, 0.135, sz)
    piece(snowman, 'carrot', () => new THREE.ConeGeometry(0.005, 0.025, 5).rotateX(Math.PI / 2), '#f08a24', sx, 0.135, sz + 0.03)
    piece(snowman, 'hat', rod(0.016, 0.025), '#2b2b30', sx, 0.162, sz)
    piece(snowman, 'scarf', () => new THREE.TorusGeometry(0.021, 0.006, 5, 10).rotateX(Math.PI / 2), '#d6402f', sx, 0.113, sz)
  }
  let shown: Season | null = null
  return () => {
    const season = seasonOnShow()
    if (season === shown) return
    for (const [name, g] of Object.entries(sets)) g!.visible = name === season
    shown = season
  }
}
