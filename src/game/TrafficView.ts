import * as THREE from 'three'
import type { City, PlacedBuilding } from './City'
import { edgeTiles } from './communityRules'
import { tileToWorld, type Tile } from './grid'
import { findPath } from './pathfinding'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { construction, DUMP_TRUCK_TURN, modelCopy, modelFitted, polyfork } from './models'
import { easeShare, turnToward } from './motion'
import { nextTile, pathToFarthest, Polyline, trainRoute } from './routes'
import { lightFor, signalJunctions, type Light } from './signals'
import { PRIORITY, type RoadSpace } from './roadSpace'
import { liftVehicle } from './bridges'
import { ownPart } from './modelLoading'
import { GroundShadows } from './groundShadows'
import { VehicleLights, type LampSpots } from './vehicleLights'

// Everything that moves along roads and track: cars, buses, trains, and the
// army's marching squad and patrol jeep. Purely for looks, like PeopleView:
// nothing here changes the game or is saved, and the whole fleet is worked
// out again from the town whenever roads, track or stops change.
//
// - Cars: about one for every five residents. They wander the roads, keeping
//   to the right, and only turn back at a dead end. They stop at red lights
//   (signals.ts) and keep their distance from whatever's in front (roadSpace.ts):
//   they never drive through another vehicle. Held up a long while (in a
//   jam, or behind a fire engine at work), a car turns back the way it came.
// - Buses: one per bus stop (up to two), looping from stop to stop and
//   pausing at each; with a single stop, out to the far end and back.
// - Trains: from the station to the far end of the line and back, pausing at
//   each end; the locomotive pulls going out and pushes coming back. On a
//   loop of track through the station it goes round and round instead,
//   stopping at the station each time; out to a loop at the end of a branch,
//   it goes round that and back. A station partway along a line is a stop.
// - Army: a jeep patrols the roads (the base's own life is ArmyView).
// - Construction trucks: while a building is going up, a truck comes in from
//   the far end of the road to the site, waits while it unloads, drives off,
//   and comes back with the next load (up to MAX_SITE_TRUCKS sites at once).
// - Delivery vans: the same, to the town's shops (planDeliveries).
// - Semis: with a highway, tractor-trailers come in from its far end to the
//   town's factories, warehouses, barns and docks, stop to unload, and head
//   back out (one per SEMI.perTiles highway tiles, up to SEMI.max). The
//   trailer hangs off the tractor's fifth wheel and swings round behind it.

const MAX_CARS = 16
const MAX_SITE_TRUCKS = 3
// Delivery vans: one for every `perShops` shops, up to `max`.
const DELIVERIES = { perShops: 4, max: 3 }
const STOP_LINE = 0.3 // how far toward a junction (0 to 1 between tile middles) cars wait at a red light
const TURN_BACK = 6 // seconds held up behind a vehicle before a car turns back
const HALF_LENGTH = { car: 0.2, bus: 0.42, truck: 0.3, semi: 0.2, trailer: 0.34 }
// How each kind of vehicle looks on the road: the soft smudge on the ground
// under it (groundShadows.ts: how long and wide, and how far forward of the
// vehicle's own middle its middle is), and where its lamps are after dark
// (vehicleLights.ts). A semi's trailer hangs forward from its rear axles.
const ON_ROAD: Record<'car' | 'bus' | 'truck' | 'tractor' | 'trailer', { smudge: [number, number, number]; lamps: LampSpots }> = {
  car: { smudge: [0.5, 0.27, 0], lamps: { front: 0.19, back: 0.19, side: 0.06, height: 0.055 } },
  bus: { smudge: [0.95, 0.34, 0], lamps: { front: 0.41, back: 0.41, side: 0.08, height: 0.07 } },
  truck: { smudge: [0.58, 0.3, 0], lamps: { front: 0.23, back: 0.23, side: 0.07, height: 0.07 } },
  tractor: { smudge: [0.44, 0.24, 0.06], lamps: { front: 0.24, back: 0, side: 0.06, height: 0.08, taillights: false } },
  trailer: { smudge: [0.76, 0.25, 0.23], lamps: { front: 0, back: 0.1, side: 0.07, height: 0.06, headlights: false } },
}
// How dark the middle of a vehicle's smudge is (they cast the sun's shadow too).
const SMUDGE_DARKNESS = 0.32
// Room for every vehicle's smudge and lights at once.
const MOST_VEHICLES = 64
const LIGHT_COLORS: Record<Light, string> = { green: '#3fdc63', amber: '#ffb238', red: '#ff4b3a' }
const LANE = 0.17 // how far right of the middle of the road vehicles drive
const SPEED = { car: 1.8, bus: 1.3, train: 2.2, truck: 1.4, semi: 1.5 } // tiles per second (at Game's PACE)
const CORNERING = 7 // how quickly cars settle into a new lane and heading
const PAUSE = { bus: 2.5, train: 3, truck: 6, semi: 4 } // seconds stopped at each stop or end
// Semis: from the fifth wheel back to the trailer's rear axles (the models,
// assets-src/blender/models/semi.py, are made to it); how many there can be.
const SEMI = { kingpin: 0.5, max: 4, perTiles: 6 }
const HIGHWAY_CREWS = { max: 3, perTiles: 8 } // heavy site vehicles driving in along a highway
const TRAILERS = ['container-red', 'container-blue', 'tanker', 'logs', 'pipes', 'box']
const CAR_COLORS = ['#e0453a', '#2f7fe0', '#f2c230', '#f5f5f5', '#3fae6b', '#8a56d6', '#f08a24', '#2b2d33', '#e85d9b']
const OLIVE = '#5f6b3a'

// ---- Shapes: one set of geometries shared by every vehicle; built along +x.

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)
const GEOMETRY = {
  wheel: new THREE.CylinderGeometry(0.04, 0.04, 0.03, 8).rotateX(Math.PI / 2),
  carBody: box(0.38, 0.1, 0.2, 0, 0.03),
  carCabin: box(0.2, 0.09, 0.18, -0.03, 0.13),
  busBody: box(0.8, 0.11, 0.24, 0, 0.035),
  busStripe: box(0.8, 0.012, 0.243, 0, 0.1),
  busWindows: box(0.74, 0.085, 0.236, 0.01, 0.145),
  busPillars: (() => {
    // Thin pillars between the side windows, both sides at once.
    const parts: THREE.BufferGeometry[] = []
    for (let x = -0.33; x <= 0.3; x += 0.11) parts.push(box(0.014, 0.085, 0.244, x, 0.145))
    return mergeGeometries(parts)!
  })(),
  busRoof: box(0.8, 0.03, 0.24, 0, 0.23),
  busRoofUnit: box(0.24, 0.03, 0.14, -0.12, 0.26),
  busWindshield: box(0.012, 0.11, 0.22, 0.396, 0.115),
  busSign: box(0.014, 0.026, 0.16, 0.398, 0.2),
  busBumpers: box(0.83, 0.03, 0.245, 0, 0.025),
  busLights: (() => {
    const parts = [-0.08, 0.08].map((z) => box(0.012, 0.022, 0.035, 0.405, 0.06, z))
    return mergeGeometries(parts)!
  })(),
  busDoor: box(0.09, 0.14, 0.006, 0.26, 0.04, 0.122), // on the right, the kerb side
  jeepBody: box(0.36, 0.1, 0.2, 0, 0.03),
  jeepBar: box(0.03, 0.1, 0.2, -0.05, 0.13),
  locoBody: box(0.72, 0.18, 0.22, 0, 0.06),
  locoCab: box(0.24, 0.12, 0.22, -0.22, 0.24),
  locoChimney: new THREE.CylinderGeometry(0.04, 0.05, 0.12, 8).translate(0.24, 0.3, 0),
  carriage: box(0.72, 0.2, 0.22, 0, 0.06),
  carriageWindows: box(0.6, 0.06, 0.226, 0, 0.16),
}
const materials = new Map<string, THREE.MeshLambertMaterial>()
function material(color: string) {
  let m = materials.get(color)
  if (!m) materials.set(color, (m = new THREE.MeshLambertMaterial({ color })))
  return m
}
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)]

function build(parts: [THREE.BufferGeometry, string][], wheelsAt: number[] = []): THREE.Group {
  const g = new THREE.Group()
  for (const [geometry, color] of parts) {
    const mesh = new THREE.Mesh(geometry, material(color))
    mesh.castShadow = true
    g.add(mesh)
  }
  for (const x of wheelsAt) {
    for (const z of [-0.1, 0.1]) {
      const wheel = new THREE.Mesh(GEOMETRY.wheel, material('#222222'))
      wheel.position.set(x, 0.04, z)
      g.add(wheel)
    }
  }
  return g
}

const makeCar = (color: string) => build([[GEOMETRY.carBody, color], [GEOMETRY.carCabin, color]], [-0.12, 0.12])

// Cars from Kenney's Car Kit (CC0), with the simple car above if one can't load.
// The kit's cars point along +z with their wheels' middles at the origin.
const carKit = (name: string) => `${import.meta.env.BASE_URL}models/cars/${name}.glb`
const CAR_SCALE = 0.15
export function makeKitCar(name: string): THREE.Group {
  const g = new THREE.Group()
  // (Merged into one mesh: a car is drawn with one draw call, not five.)
  const model = modelCopy(
    carKit(name),
    CAR_SCALE,
    () => {
      const fallback = makeCar(pick(CAR_COLORS))
      fallback.rotation.y = -Math.PI / 2 // undone below
      return fallback
    },
    true,
  )
  model.rotation.y = Math.PI / 2 // face +x, like every vehicle here
  model.position.y = 0.3 * CAR_SCALE
  g.add(model)
  return g
}
// Trains from Kenney's Train Kit (CC0): a steam locomotive and its coaches,
// pointing along +z with their rails' top at the origin's height (wheels below).
const trainKit = (name: string) => `${import.meta.env.BASE_URL}models/trains/${name}.glb`
const TRAIN_SCALE = 0.27
function makeKitTrain(name: string, fallback: () => THREE.Group): THREE.Group {
  const g = new THREE.Group()
  const model = modelCopy(trainKit(name), TRAIN_SCALE, () => {
    const simple = fallback()
    simple.rotation.y = -Math.PI / 2 // undone below
    return simple
  })
  model.rotation.y = Math.PI / 2 // face +x, like every vehicle here
  model.position.y = 0.36 * TRAIN_SCALE + 0.02
  g.add(model)
  return g
}
const LOCOMOTIVES = ['train-locomotive-a', 'train-locomotive-b', 'train-locomotive-c']
const COACHES = ['train-locomotive-passenger-a', 'train-locomotive-passenger-b'] // the pack's passenger coaches
const WAGONS = ['train-carriage-container-red', 'train-carriage-container-blue', 'train-carriage-lumber', 'train-carriage-tank', 'train-carriage-coal']

const CAR_MODELS = ['sedan', 'suv', 'hatchback-sports', 'van', 'taxi', 'suv-luxury', 'sedan-sports', 'truck', 'sedan', 'suv']
// Service vehicles join the traffic once the town has where they work from.
const SERVICE_VEHICLES: [(id: string, category: string) => boolean, string][] = [
  [(id) => id === 'police-station', 'police'],
  [(id) => id === 'hospital', 'ambulance'],
  [(id) => id === 'fire-station', 'firetruck'],
  [(id) => id === 'recycling-center', 'garbage-truck'],
  [(id, category) => category === 'industry' || id === 'warehouse' || id === 'supermarket', 'delivery'],
]
const makeJeep = () => build([[GEOMETRY.jeepBody, OLIVE], [GEOMETRY.jeepBar, '#3b4226']], [-0.12, 0.12])
const makeBus = () =>
  build(
    [
      [GEOMETRY.busBody, '#f2c230'],
      [GEOMETRY.busStripe, '#ffffff'],
      [GEOMETRY.busWindows, '#2b3a4a'],
      [GEOMETRY.busPillars, '#f2c230'],
      [GEOMETRY.busRoof, '#f7f2e6'],
      [GEOMETRY.busRoofUnit, '#c9ccd2'],
      [GEOMETRY.busWindshield, '#2b3a4a'],
      [GEOMETRY.busSign, '#ffb238'],
      [GEOMETRY.busBumpers, '#3a3d42'],
      [GEOMETRY.busLights, '#fff6d6'],
      [GEOMETRY.busDoor, '#3a4a5a'],
    ],
    [-0.26, 0.24],
  )
// A construction vehicle (Polyfork's, or the kit's dump truck, or the Car Kit's lorry), facing +x.
// Polyfork's site vehicles (they face +z as modelled) and how long each is drawn.
const SITE_VEHICLES: [string, number][] = [
  ['rigid-site-dumper', 0.44], ['concrete-mixer-truck', 0.46], ['flatbed-delivery-lorry', 0.48],
  ['wheeled-loader', 0.4], ['backhoe-loader', 0.4], ['tandem-road-roller', 0.38],
]
// What drives in along a highway to work in town: the heavier site vehicles.
const HIGHWAY_VEHICLES: [string, number][] = [
  ['articulated-dump-truck', 0.52], ['concrete-mixer-truck', 0.46], ['flatbed-delivery-lorry', 0.48],
  ['rigid-site-dumper', 0.44], ['backhoe-loader', 0.4],
]
function makeHighwayCrew(i: number): THREE.Group {
  const [name, length] = HIGHWAY_VEHICLES[i % HIGHWAY_VEHICLES.length]
  const g = new THREE.Group()
  g.add(modelFitted(polyfork(name), length, { turn: Math.PI / 2 }, () => makeJeep()))
  return g
}
function makeSiteTruck(): THREE.Group {
  const roll = Math.random()
  if (roll < 0.15) return makeKitCar('truck')
  const g = new THREE.Group()
  if (roll < 0.7) {
    const [name, length] = SITE_VEHICLES[Math.floor(Math.random() * SITE_VEHICLES.length)]
    g.add(modelFitted(polyfork(name), length, { turn: Math.PI / 2 }, () => makeJeep()))
    return g
  }
  const model = modelFitted(construction('dump-truck'), 0.46, { turn: DUMP_TRUCK_TURN }, () => makeJeep())
  model.rotation.y = Math.PI / 2
  g.add(model)
  return g
}
// A semi's tractor and trailer: our Blender models, or simple boxes.
const makeTractor = (i: number) => {
  const g = new THREE.Group()
  const color = ['#c8463a', '#2f7fe0', '#f4f6f8', '#ffd23f'][i % 4]
  g.add(ownPart(`semi.tractor-${i % 4}`, () => build([[box(0.36, 0.17, 0.17, 0.06, 0.04), color]], [-0.08, 0.2])))
  return g
}
const makeTrailer = (kind: string) => {
  const g = new THREE.Group()
  g.add(ownPart(`semi.trailer-${kind}`, () => build([[box(0.66, 0.17, 0.17, 0.23, 0.09), '#d8dce4']], [-0.04, 0.04])))
  return g
}
const makeLoco = () => build([[GEOMETRY.locoBody, '#d23c32'], [GEOMETRY.locoCab, '#8f2a24'], [GEOMETRY.locoChimney, '#2b2d33']], [-0.22, 0.22])
const makeCarriage = (color: string) => build([[GEOMETRY.carriage, color], [GEOMETRY.carriageWindows, '#fff4d6']], [-0.22, 0.22])

const center = (t: Tile) => {
  const c = tileToWorld(t)
  return { x: c.x, z: c.z }
}
const place = (obj: THREE.Object3D, pose: { x: number; z: number; angle: number }, y = 0) => {
  obj.position.set(pose.x, y, pose.z)
  obj.rotation.y = pose.angle
}

// ---- The movers

interface Wanderer {
  object: THREE.Group
  placed?: boolean // shown at least once (from then on it eases round corners)
  from: Tile | null
  at: Tile
  to: Tile
  t: number
  speed: number
  waited: number // seconds held up behind another vehicle (after a while it turns back)
  turning?: number // seconds left swinging round after turning back
}

// Something going round a fixed route (bus, train, squad): distance along
// the line, and where along it to stop and wait.
interface Shuttle {
  objects: THREE.Group[]
  lines: Polyline[] // a bus: one loop; a train or squad: out, then back
  line: number
  s: number
  stops: number[][] // per line, the distances at which to pause
  nextStop: number
  pause: number
  pauseFor: number
  speed: number
  spacing: number // distance between the train's carriages, or the squad's rows
  kind: 'bus' | 'train' | 'truck' | 'semi'
  phase: number
  loop?: boolean // a train going round a loop: it carries on round, rather than starting the line over
}

export class TrafficView {
  private scene: THREE.Scene
  private city: City
  private cars: Wanderer[] = []
  private shuttles: Shuttle[] = []
  private dirty = true
  private visible = true
  private spawnTimer = 0
  private wantCars = 0
  private wantJeep = false
  private carModels = CAR_MODELS
  // Traffic lights: the junctions that have them, the clock they run on, and
  // their lamps (one material per way, recolored as the lights change).
  private signals = new Set<string>()
  // Junctions (road tiles with three or more roads beside them), and which
  // car is in each right now: one car at a time, so cars turning through
  // never cross paths.
  private junctions = new Set<string>()
  private inJunction = new Map<string, Wanderer>()
  private signalTime = 0
  private signalMeshes: THREE.Mesh[] = []
  private lamps = {
    x: new THREE.MeshStandardMaterial({ color: LIGHT_COLORS.green, emissive: LIGHT_COLORS.green, emissiveIntensity: 0.8 }),
    z: new THREE.MeshStandardMaterial({ color: LIGHT_COLORS.red, emissive: LIGHT_COLORS.red, emissiveIntensity: 0.8 }),
  }

  private space: RoadSpace
  private shadows: GroundShadows
  private lights: VehicleLights

  constructor(scene: THREE.Scene, city: City, space: RoadSpace) {
    this.scene = scene
    this.city = city
    this.space = space
    this.shadows = new GroundShadows(scene, MOST_VEHICLES, SMUDGE_DARKNESS)
    this.lights = new VehicleLights(scene, MOST_VEHICLES)
    city.onChange((e) => {
      if (['added', 'removed', 'moved', 'finished', 'stored', 'restored'].includes(e.kind)) this.dirty = true
    })
  }

  // Turned off in Settings: every vehicle leaves at once.
  setVisible(visible: boolean) {
    this.visible = visible
    this.dirty = true
    if (!visible) {
      this.clearAll()
      // Nothing left to shade or light.
      this.shadows.begin()
      this.shadows.end()
      this.lights.begin()
      this.lights.end()
    }
  }

  // How dark it is, for the vehicles' lights: 0 (by day) to 1 (at night).
  setGlow(amount: number) {
    this.lights.setGlow(amount)
  }

  // Wet roads: headlights reflect in them (wetRoads.ts).
  setWet(amount: number) {
    this.lights.setWet(amount)
  }

  update(dt: number) {
    if (!this.visible) return
    if (this.dirty) this.replan()
    this.signalTime += dt
    for (const axis of ['x', 'z'] as const) {
      const color = LIGHT_COLORS[lightFor(axis, this.signalTime)]
      this.lamps[axis].color.set(color)
      this.lamps[axis].emissive.set(color)
    }
    this.spawnTimer -= dt
    if (this.spawnTimer <= 0 && (this.cars.length < this.wantCars + (this.wantJeep ? 1 : 0))) {
      this.spawnTimer = 0.7
      this.spawnCar(this.wantJeep && !this.cars.some((c) => c.object.userData.jeep))
    }
    this.inJunction.clear()
    for (const car of this.cars) {
      const inside = this.junctionOf(car)
      if (inside) this.inJunction.set(inside, car)
    }
    for (const car of [...this.cars]) this.driveCar(car, dt)
    for (const s of this.shuttles) this.runShuttle(s, dt)
    // Each vehicle's smudge on the road, and its lights after dark.
    this.shadows.begin()
    this.lights.begin()
    for (const car of this.cars) this.onRoad(car.object, 'car')
    for (const s of this.shuttles) {
      if (s.kind === 'bus' || s.kind === 'truck') this.onRoad(s.objects[0], s.kind)
      else if (s.kind === 'semi') {
        this.onRoad(s.objects[0], 'tractor')
        this.onRoad(s.objects[1], 'trailer')
      }
    }
    this.shadows.end()
    this.lights.end()
  }

  private onRoad(vehicle: THREE.Object3D, kind: keyof typeof ON_ROAD) {
    const { smudge, lamps } = ON_ROAD[kind]
    const [length, width, forward] = smudge
    const p = vehicle.position
    const heading = vehicle.rotation.y
    // (Its position is on the road: liftVehicle puts it there.)
    this.shadows.add(p.x + Math.cos(heading) * forward, p.y, p.z - Math.sin(heading) * forward, heading, length, width)
    this.lights.add(vehicle, lamps)
  }

  // Work out the fleet from the town as it is now.
  private replan() {
    this.dirty = false
    const all = [...this.city.all()]
    const roads = all.filter((b) => b.type.category === 'road').length
    const residents = all.reduce((sum, b) => sum + (this.city.isBuilt(b) ? (b.type.residents ?? 0) : 0), 0)
    const base = all.find((b) => b.type.id === 'army-base' && this.city.isBuilt(b))
    this.wantCars = roads >= 3 ? Math.min(MAX_CARS, Math.floor(residents / 5)) : 0
    this.wantJeep = base !== undefined && this.city.isOperating(base) // the jeep needs a road out
    const built = all.filter((b) => this.city.isBuilt(b))
    this.carModels = [...CAR_MODELS, ...SERVICE_VEHICLES.filter(([has]) => built.some((b) => has(b.type.id, b.type.category))).map(([, name]) => name)]
    // Cars that lost their road leave; too many cars, the extras leave.
    for (const car of [...this.cars]) if (!this.city.isRoad(car.at) || !this.city.isRoad(car.to)) this.removeCar(car)
    while (this.cars.length > this.wantCars + (this.wantJeep ? 1 : 0)) this.removeCar(this.cars[this.cars.length - 1])
    if (!this.wantJeep) for (const car of [...this.cars]) if (car.object.userData.jeep) this.removeCar(car)

    // Buses, trains and the squad follow routes, so they start over on new ones.
    this.dropShuttles()
    this.planBuses(all)
    this.planTrain(all)
    this.planSiteTrucks(all)
    this.planDeliveries(all)
    this.planSemis(all)
    this.planHighwayCrews(all)
    // Buses and trucks share the road with the cars (a semi's trailer too).
    for (const s of this.shuttles) {
      if (s.kind === 'train') continue
      this.space.add(s.objects[0], HALF_LENGTH[s.kind], PRIORITY.heavy)
      if (s.kind === 'semi') this.space.add(s.objects[1], HALF_LENGTH.trailer, PRIORITY.heavy)
    }
    this.planSignals()
    this.junctions = new Set(
      all
        .filter((b) => b.type.category === 'road' && [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => this.city.isRoad({ x: b.tile.x + dx, z: b.tile.z + dz })).length >= 3)
        .map((b) => `${b.tile.x},${b.tile.z}`),
    )
  }

  // The junction a car is in (or has pulled into, past the stop line), if any.
  private junctionOf(car: Wanderer): string | null {
    const to = `${car.to.x},${car.to.z}`
    if (car.t > STOP_LINE && this.junctions.has(to)) return to
    const at = `${car.at.x},${car.at.z}`
    if (car.t < 0.5 && this.junctions.has(at)) return at
    return null
  }

  // A post on two opposite corners of each junction, each with a lamp facing
  // each way.
  private planSignals() {
    for (const m of this.signalMeshes) {
      m.removeFromParent()
      m.geometry.dispose()
    }
    this.signalMeshes = []
    const junctions = signalJunctions(this.city)
    this.signals = new Set(junctions.map((t) => `${t.x},${t.z}`))
    if (junctions.length === 0) return
    const posts: THREE.BufferGeometry[] = []
    const lamps = { x: [] as THREE.BufferGeometry[], z: [] as THREE.BufferGeometry[] }
    for (const tile of junctions) {
      const c = center(tile)
      for (const corner of [-1, 1]) {
        const x = c.x + corner * 0.44
        const z = c.z + corner * 0.44
        posts.push(new THREE.CylinderGeometry(0.016, 0.02, 0.5, 6).translate(x, 0.25, z))
        posts.push(new THREE.BoxGeometry(0.09, 0.13, 0.09).translate(x, 0.52, z))
        // Each lamp looks back down the road at the traffic coming in.
        lamps.x.push(new THREE.SphereGeometry(0.032, 8, 6).translate(x - corner * 0.047, 0.52, z))
        lamps.z.push(new THREE.SphereGeometry(0.032, 8, 6).translate(x, 0.52, z - corner * 0.047))
      }
    }
    const mesh = (parts: THREE.BufferGeometry[], m: THREE.Material) => {
      const merged = new THREE.Mesh(mergeGeometries(parts), m)
      for (const g of parts) g.dispose()
      merged.castShadow = true
      this.scene.add(merged)
      this.signalMeshes.push(merged)
    }
    mesh(posts, material('#3b3f46'))
    mesh(lamps.x, this.lamps.x)
    mesh(lamps.z, this.lamps.z)
  }

  // Should this car wait where it is? At a red (or amber) light ahead, or
  // with a vehicle in the way.
  private held(car: Wanderer): 'light' | 'traffic' | null {
    if (car.placed && this.signals.has(`${car.to.x},${car.to.z}`) && car.t <= STOP_LINE) {
      const light = lightFor(car.to.x !== car.at.x ? 'x' : 'z', this.signalTime)
      if (light === 'red' || (light === 'amber' && car.t < STOP_LINE - 0.08)) return 'light'
    }
    if (!car.placed) return null
    // A junction ahead with another car in it: wait at the stop line.
    const to = `${car.to.x},${car.to.z}`
    if (car.t <= STOP_LINE && this.junctions.has(to)) {
      const inside = this.inJunction.get(to)
      if (inside && inside !== car) return 'traffic'
    }
    // Turning round, it looks the way it's turning to.
    const a = center(car.at)
    const b = center(car.to)
    const heading = car.turning ? Math.atan2(-(b.z - a.z), b.x - a.x) : car.object.rotation.y
    return this.space.blocked(car.object, 0, heading) ? 'traffic' : null
  }

  private clearAll() {
    for (const car of [...this.cars]) this.removeCar(car)
    this.dropShuttles()
  }

  private dropShuttles() {
    for (const s of this.shuttles) {
      for (const o of s.objects) {
        this.scene.remove(o)
        this.space.remove(o)
      }
    }
    this.shuttles = []
  }

  // ---- Cars (and the jeep)

  private spawnCar(jeep: boolean) {
    const roads = [...this.city.all()].filter((b) => b.type.category === 'road')
    if (roads.length === 0) return
    const at = pick(roads).tile
    const to = nextTile(null, at, this.city.isRoad)
    if (!to) return
    // Not on top of anything already there.
    const c = center(at)
    if (this.space.occupied(c.x, c.z, 0.6)) return
    const object = jeep ? makeJeep() : makeKitCar(pick(this.carModels))
    object.userData.jeep = jeep
    this.scene.add(object)
    this.space.add(object, HALF_LENGTH.car)
    this.cars.push({ object, from: null, at, to, t: 0, speed: SPEED.car * (0.85 + Math.random() * 0.3), waited: 0 })
  }

  private removeCar(car: Wanderer) {
    this.scene.remove(car.object)
    this.space.remove(car.object)
    this.cars.splice(this.cars.indexOf(car), 1)
  }

  private driveCar(car: Wanderer, dt: number) {
    car.turning = Math.max(0, (car.turning ?? 0) - dt)
    let held = this.held(car)
    if (held === 'traffic' && car.waited > TURN_BACK) {
      // Stuck: turn back the way it came (it swings across into the other lane).
      ;[car.at, car.to] = [car.to, car.at]
      car.from = null
      car.t = 1 - car.t
      car.waited = 0
      car.turning = 1
      held = null
    } else if (held) car.waited += dt
    else {
      car.waited = 0
      car.t += car.speed * dt
      // Pulling into a junction: it's this car's until it's through.
      const junction = this.junctionOf(car)
      if (junction) this.inJunction.set(junction, car)
    }
    while (car.t >= 1) {
      car.t -= 1
      const next = nextTile(car.at, car.to, this.city.isRoad)
      if (!next) return this.removeCar(car)
      car.from = car.at
      car.at = car.to
      car.to = next
    }
    // Between two tile centers, in the right-hand lane (no new objects each frame).
    const a = center(car.at)
    const b = center(car.to)
    const dx = b.x - a.x
    const dz = b.z - a.z
    // Eased toward that spot and heading, so at a corner it swings round
    // into the new lane rather than jumping across.
    const x = a.x + dx * car.t - dz * LANE
    const z = a.z + dz * car.t + dx * LANE
    const heading = Math.atan2(-dz, dx)
    if (!car.placed) {
      car.object.position.set(x, 0, z)
      car.object.rotation.y = heading
      liftVehicle(this.city, car.object)
      car.placed = true
      return
    }
    // Held up, it stops where it is: easing on toward its spot would carry it
    // into whatever it's waiting for.
    if (held) return
    const share = easeShare(CORNERING, dt)
    car.object.position.x += (x - car.object.position.x) * share
    car.object.position.z += (z - car.object.position.z) * share
    car.object.rotation.y = turnToward(car.object.rotation.y, heading, CORNERING, dt)
    // Up and over a road bridge.
    liftVehicle(this.city, car.object)
  }

  // ---- Buses

  private planBuses(all: PlacedBuilding[]) {
    const stops = all
      .filter((b) => b.type.id === 'bus-stop' && this.city.isOperating(b))
      .map((b) => edgeTiles(b).find(this.city.isRoad))
      .filter((t): t is Tile => t !== undefined)
    if (stops.length === 0) return
    // Visit the stops nearest-first, then back to the first: one loop.
    const order = [stops[0]]
    const left = stops.slice(1)
    while (left.length > 0) {
      const last = order[order.length - 1]
      left.sort((a, b) => Math.hypot(a.x - last.x, a.z - last.z) - Math.hypot(b.x - last.x, b.z - last.z))
      order.push(left.shift()!)
    }
    // With one stop, the bus goes out to the far end of the road and back.
    if (order.length === 1) order.push(pathToFarthest(order[0], this.city.isRoad).at(-1)!)
    const tiles: Tile[] = [order[0]]
    const stopIndexes = [0]
    for (let i = 0; i < order.length; i++) {
      const leg = findPath(order[i], order[(i + 1) % order.length], this.city.isRoad)
      if (!leg) return // not all on one road network: no bus
      tiles.push(...leg.slice(1))
      stopIndexes.push(tiles.length - 1)
    }
    if (tiles.length < 3) return
    const line = new Polyline(tiles.map(center))
    // Where each stop is along the loop. The loop ends back at the first stop,
    // so its start isn't counted again (or the bus would wait there twice).
    const stopDistances = stopIndexes.slice(1).map((i) => new Polyline(tiles.slice(0, i + 1).map(center)).length)
    const buses = Math.min(2, stops.length)
    for (let i = 0; i < buses; i++) {
      const object = makeBus()
      this.scene.add(object)
      const s = (line.length * i) / buses
      this.shuttles.push({
        kind: 'bus', objects: [object], lines: [line], line: 0, s,
        stops: [stopDistances], nextStop: stopDistances.findIndex((d) => d >= s), pause: 0, pauseFor: PAUSE.bus,
        speed: SPEED.bus, spacing: 0, phase: 0,
      })
    }
  }

  // ---- Trains

  private planTrain(all: PlacedBuilding[]) {
    const station = all.find((b) => b.type.id === 'train-station' && this.city.isOperating(b))
    const start = station && edgeTiles(station).find(this.city.isRail)
    if (!start) return
    const route = trainRoute(start, this.city.isRail)
    const path = route.tiles
    if (path.length < 3) return
    const out = new Polyline(path.map(center))
    const back = new Polyline([...path].reverse().map(center))
    // How far along the run the station is (where it stops on the way).
    const atStation = new Polyline(path.slice(0, route.station + 1).map(center)).length
    const spacing = 0.8
    const carriages = Math.max(1, Math.min(3, Math.floor(out.length / spacing) - 1))
    // Coaches behind the engine, and now and then a goods wagon at the end.
    const cars = Array.from({ length: carriages }, (_, i) => (i === carriages - 1 && carriages > 1 && Math.random() < 0.5 ? pick(WAGONS) : pick(COACHES)))
    const objects = [
      makeKitTrain(pick(LOCOMOTIVES), makeLoco),
      ...cars.map((name, i) => makeKitTrain(name, () => makeCarriage(['#3f8f5c', '#2f6fbf', '#3f8f5c'][i]))),
    ]
    for (const o of objects) this.scene.add(o)
    const length = spacing * (objects.length - 1)
    if (route.loop) {
      // Round and round, from the station, stopping there each time.
      this.shuttles.push({
        kind: 'train', objects, lines: [out], line: 0, s: 0, loop: true,
        stops: [[out.length]], nextStop: 0, pause: PAUSE.train, pauseFor: PAUSE.train,
        speed: SPEED.train, spacing, phase: 0,
      })
      return
    }
    const midway = atStation > 0.5 && atStation < out.length - 0.5
    const s = Math.max(length, atStation)
    const stops = midway ? [[atStation, out.length], [back.length - atStation, back.length]] : [[out.length], [back.length]]
    this.shuttles.push({
      kind: 'train', objects, lines: [out, back], line: 0, s,
      stops, nextStop: stops[0].findIndex((d) => d > s), pause: PAUSE.train, pauseFor: PAUSE.train,
      speed: SPEED.train, spacing, phase: 0,
    })
  }

  // ---- Construction trucks

  private planSiteTrucks(all: PlacedBuilding[]) {
    const sites = all.filter((b) => !this.city.isBuilt(b) && b.type.category !== 'road' && b.type.category !== 'rail')
    let trucks = 0
    for (const site of sites) {
      if (trucks >= MAX_SITE_TRUCKS) return
      const kerb = edgeTiles(site).find(this.city.isRoad)
      if (!kerb) continue
      // In from the far end of the road to the site, and back out.
      const path = pathToFarthest(kerb, this.city.isRoad)
      if (path.length < 4) continue
      const out = new Polyline([...path].reverse().map(center))
      const back = new Polyline(path.map(center))
      const object = makeSiteTruck()
      this.scene.add(object)
      trucks++
      this.shuttles.push({
        kind: 'truck', objects: [object], lines: [out, back], line: 0, s: Math.random() * out.length * 0.6,
        stops: [[out.length], [back.length]], nextStop: 0, pause: 0, pauseFor: PAUSE.truck,
        speed: SPEED.truck, spacing: 0, phase: 0,
      })
    }
  }

  // Delivery vans: a van comes in from the far end of the road to a shop,
  // stops outside while it unloads, and drives off for the next load (one
  // van for every few shops, up to DELIVERIES.max).
  private planDeliveries(all: PlacedBuilding[]) {
    const shops = all.filter((b) => this.city.isBuilt(b) && b.type.model?.includes('/models/commercial/'))
    const count = Math.min(DELIVERIES.max, Math.ceil(shops.length / DELIVERIES.perShops))
    // Shuffled, so it's not always the same shops that get deliveries.
    const order = [...shops].sort(() => Math.random() - 0.5)
    let vans = 0
    for (const shop of order) {
      if (vans >= count) return
      const kerb = edgeTiles(shop).find(this.city.isRoad)
      if (!kerb) continue
      const path = pathToFarthest(kerb, this.city.isRoad)
      if (path.length < 4) continue
      // In from the far end of the road to the shop, and back out.
      const out = new Polyline([...path].reverse().map(center))
      const back = new Polyline(path.map(center))
      const object = makeKitCar(vans % 2 ? 'van' : 'delivery')
      this.scene.add(object)
      vans++
      this.shuttles.push({
        kind: 'truck', objects: [object], lines: [out, back], line: 0,
        s: Math.random() * out.length * 0.6, stops: [[out.length], [back.length]], nextStop: 0, pause: 0, pauseFor: PAUSE.truck,
        speed: SPEED.truck, spacing: 0, phase: 0,
      })
    }
  }

  // Where traffic comes in along a highway: the loose ends of it (a tile with one
  // road beside it); a highway with no loose end, at its tile farthest from the town.
  private highwayEntries(all: PlacedBuilding[], highways: PlacedBuilding[]): Tile[] {
    const isRoad = this.city.isRoad
    const roadsBeside = (t: Tile) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => isRoad({ x: t.x + dx, z: t.z + dz })).length
    const entries = highways.filter((h) => roadsBeside(h.tile) === 1).map((h) => h.tile)
    if (entries.length > 0) return entries
    const mid = all.reduce((m, b) => ({ x: m.x + b.tile.x / all.length, z: m.z + b.tile.z / all.length }), { x: 0, z: 0 })
    return [highways.reduce((far, h) => (Math.hypot(h.tile.x - mid.x, h.tile.z - mid.z) > Math.hypot(far.tile.x - mid.x, far.tile.z - mid.z) ? h : far)).tile]
  }

  // ---- Highway crews

  // With a highway, heavy site vehicles (a dumper, a mixer, a lorry...)
  // drive in from its far end to the middle of town, stop a while, and head back.
  private planHighwayCrews(all: PlacedBuilding[]) {
    const highways = all.filter((b) => b.type.road?.style === 'highway')
    if (highways.length < 3) return
    const entries = this.highwayEntries(all, highways)
    const count = Math.min(HIGHWAY_CREWS.max, Math.ceil(highways.length / HIGHWAY_CREWS.perTiles))
    for (let i = 0; i < count; i++) {
      const path = pathToFarthest(entries[i % entries.length], this.city.isRoad)
      if (path.length < 4) continue
      const out = new Polyline(path.map(center))
      const back = new Polyline([...path].reverse().map(center))
      const object = makeHighwayCrew(i)
      this.scene.add(object)
      this.shuttles.push({
        kind: 'truck', objects: [object], lines: [out, back], line: 0, s: Math.random() * out.length * 0.6,
        stops: [[out.length], [back.length]], nextStop: 0, pause: 0, pauseFor: PAUSE.truck,
        speed: SPEED.truck, spacing: 0, phase: 0,
      })
    }
  }

  // ---- Semis

  private planSemis(all: PlacedBuilding[]) {
    const highways = all.filter((b) => b.type.road?.style === 'highway')
    if (highways.length < 3) return
    const isRoad = this.city.isRoad
    const entries = this.highwayEntries(all, highways)
    // Where they deliver: the kerb outside each factory, warehouse, barn or dock.
    const deliveries = all
      .filter((b) => ['industry', 'storage', 'port'].includes(b.type.category) && this.city.isOperating(b))
      .map((b) => edgeTiles(b).find(isRoad))
      .filter((t): t is Tile => t !== undefined)
    const count = Math.min(SEMI.max, Math.ceil(highways.length / SEMI.perTiles))
    for (let i = 0; i < count; i++) {
      const from = entries[i % entries.length]
      let path = deliveries.length ? findPath(from, deliveries[i % deliveries.length], isRoad) : null
      if (!path || path.length < 4) path = pathToFarthest(from, isRoad)
      if (path.length < 4) continue
      const out = new Polyline(path.map(center))
      const back = new Polyline([...path].reverse().map(center))
      const objects = [makeTractor(i), makeTrailer(pick(TRAILERS))]
      for (const o of objects) this.scene.add(o)
      this.shuttles.push({
        kind: 'semi', objects, lines: [out, back], line: 0, s: SEMI.kingpin + Math.random() * out.length * 0.5,
        stops: [[out.length], [back.length]], nextStop: 0, pause: 0, pauseFor: PAUSE.semi,
        speed: SPEED.semi, spacing: SEMI.kingpin, phase: 0,
      })
    }
  }

  // The tractor on the road, and its trailer hanging off the fifth wheel,
  // pointing from its rear axles (back along the road) up to the tractor.
  private placeSemi(s: Shuttle, line: Polyline) {
    const [tractor, trailer] = s.objects
    const front = line.at(s.s, LANE)
    place(tractor, front)
    const rear = line.at(Math.max(0, s.s - SEMI.kingpin), LANE)
    let dx = front.x - rear.x
    let dz = front.z - rear.z
    const length = Math.hypot(dx, dz)
    if (length < 0.05) {
      // At the very start of the road: straight out behind the tractor.
      dx = Math.cos(front.angle)
      dz = -Math.sin(front.angle)
    } else {
      dx /= length
      dz /= length
    }
    trailer.position.set(front.x - dx * SEMI.kingpin, 0, front.z - dz * SEMI.kingpin)
    trailer.rotation.y = Math.atan2(-dz, dx)
    liftVehicle(this.city, tractor)
    liftVehicle(this.city, trailer)
  }

  // ---- The army

  // ---- Moving along a route

  private runShuttle(s: Shuttle, dt: number) {
    if (s.pause > 0) {
      s.pause -= dt
    } else if (s.kind !== 'train' && this.space.blocked(s.objects[0])) {
      // Something in the way: wait for it.
    } else {
      s.s += s.speed * dt
      s.phase += dt * 9
      const stops = s.stops[s.line]
      const stopAt = stops[s.nextStop]
      if (stopAt !== undefined && s.s >= stopAt) {
        s.s = stopAt
        s.pause = s.pauseFor
        s.nextStop++
      }
      const line = s.lines[s.line]
      if (s.s >= line.length && s.pause <= 0) {
        if (s.loop) {
          // Round the loop again (the carriages behind are still coming round).
          s.s -= line.length
          s.nextStop = 0
        } else {
          // End of the line: a bus loop starts over; out-and-back turns around.
          s.line = (s.line + 1) % s.lines.length
          s.s = s.kind === 'train' || s.kind === 'semi' ? s.spacing * (s.objects.length - 1) : 0
          // Stops it's already past (the train's own length in) don't count.
          const ahead = s.stops[s.line].findIndex((d) => d > s.s)
          s.nextStop = ahead < 0 ? s.stops[s.line].length : ahead
        }
      }
    }
    const line = s.lines[s.line]
    if (s.kind === 'semi') return this.placeSemi(s, line)
    if (s.kind === 'bus' || s.kind === 'truck') {
      place(s.objects[0], line.at(s.s, LANE))
      return liftVehicle(this.city, s.objects[0])
    }
    if (s.kind === 'train') {
      // Out, the locomotive leads; back, it pushes from the rear.
      const n = s.objects.length
      for (let i = 0; i < n; i++) {
        const object = s.line === 0 ? s.objects[i] : s.objects[n - 1 - i]
        const d = s.s - i * s.spacing
        place(object, line.at(s.loop ? ((d % line.length) + line.length) % line.length : d))
      }
    }
  }
}
