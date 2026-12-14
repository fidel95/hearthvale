import * as THREE from 'three'
import type { City, PlacedBuilding } from './City'
import { footprint } from './buildings'
import { shown } from './CityView'
import { footprintCenter } from './grid'
import { FERRY, HULL_Y, MARINA, PIER } from './harbor'
import { isSharedGeometry, kitModel, modelCopy } from './modelLoading'

// Life in the harbor: each Fishing Pier's boat goes out and comes back with
// the catch, the Marina's yachts bob in their slips (and now and then one
// goes out for a sail), and the ferry comes and goes at the Ferry Terminal.
// Purely for looks: nothing here changes the game or is saved.
//
// Each of these buildings gets a frame at its footprint's center, turned like
// the building (CityView), so a boat's place in it is in the building's own
// coordinates (harbor.ts): x across, z out to sea. A boat's bow points along
// its +z, so a heading h turns it toward (sin h, cos h), like ShipView's.
//
// Where a boat is depends only on the time (for a fishing boat, its pier's
// catch timer), so it's in the right place whenever you look: a boat is out
// fishing while the catch is on its way, and back at the pier once it's in.

// Kenney's Watercraft Kit (CC0), at a fifth of its size, like ShipView's boats.
const watercraft = (name: string) => `${import.meta.env.BASE_URL}models/watercraft/${name}.glb`
const SCALE = 0.2

const BOAT_SPEED = 0.55 // a fishing boat under way, tiles per second
const FERRY_ROUND = 150 // seconds from one sailing of the ferry to the next
const FERRY_FAR = 16 // how far out the ferry goes before it's out of sight
const SAIL_ROUND = 180 // seconds from one of a yacht's outings to the next
const SAIL_OUT = 70 // how long an outing lasts

interface Point {
  x: number
  z: number
}

// Where a boat is in its frame, and which way its bow points.
interface Pose extends Point {
  heading: number
  underWay?: boolean // moving (a yacht heels over)
  hidden?: boolean // out of sight, far out at sea
}

// A stretch of a trip: how long it takes, and where the boat is a share
// (0–1) of the way through it.
interface Leg {
  seconds: number
  at: (share: number) => Pose
}

// Where a boat is `t` seconds into a trip made of these legs.
function poseOf(legs: Leg[], t: number): Pose {
  for (const leg of legs) {
    if (t < leg.seconds) return leg.at(t / leg.seconds)
    t -= leg.seconds
  }
  return legs[legs.length - 1].at(1)
}

const tripLength = (legs: Leg[]) => legs.reduce((sum, leg) => sum + leg.seconds, 0)
const ease = (s: number) => THREE.MathUtils.smoothstep(s, 0, 1)
const lerp = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k })

// ---- The kinds of leg

// Backing straight out from a to b, the bow still pointing the way it was.
function reverse(a: Point, b: Point, heading: number, seconds: number): Leg {
  return { seconds, at: (s) => ({ ...lerp(a, b, ease(s)), heading, underWay: true }) }
}

// Turning on the spot from one heading to another (drifting a little, from a to b).
function pivot(a: Point, b: Point, from: number, to: number, seconds: number): Leg {
  return { seconds, at: (s) => ({ ...lerp(a, b, ease(s)), heading: from + (to - from) * ease(s), underWay: true }) }
}

// Under way, bow first, along a smooth curve through the points. 'both'
// starts and ends at a standstill; 'in' gathers speed; 'out' slows to a stop.
// A curve's length is in tiles, so seconds can come from a speed.
function sail(points: Point[], seconds: number | { speed: number }, pace: 'both' | 'in' | 'out' = 'both'): Leg {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p.x, 0, p.z)), false, 'centripetal')
  const point = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  return {
    seconds: typeof seconds === 'number' ? seconds : curve.getLength() / seconds.speed,
    at: (s) => {
      const u = pace === 'in' ? s * s : pace === 'out' ? 1 - (1 - s) * (1 - s) : ease(s)
      curve.getPointAt(u, point)
      curve.getTangentAt(u, tangent)
      return { x: point.x, z: point.z, heading: Math.atan2(tangent.x, tangent.z), underWay: true }
    },
  }
}

// Trawling: slowly round a circle (radius r) beside the boat, from `at`
// with its bow along `heading`, one and a half times, so it ends on the
// far side heading back the other way. (A heading h points along
// (sin h, cos h); going round, the boat's place about the center is at
// angle h − π/2, measured the same way.)
function trawl(at: Point, heading: number, r: number): Leg & { end: Pose } {
  const center = { x: at.x + Math.cos(heading) * r, z: at.z - Math.sin(heading) * r }
  const start = heading - Math.PI / 2
  const pose = (s: number): Pose => {
    const a = start + s * Math.PI * 3
    return { x: center.x + Math.sin(a) * r, z: center.z + Math.cos(a) * r, heading: a + Math.PI / 2, underWay: true }
  }
  return { seconds: 0, at: pose, end: pose(1) }
}

// Out of sight.
function away(seconds: number): Leg {
  return { seconds, at: () => ({ x: 0, z: 0, heading: 0, hidden: true }) }
}

// ---- The trips

// The fishing boat's trip, from casting off to tying up again, taking the
// pier's catch timer (`seconds`): back out of the berth, turn, head out to
// the fishing grounds, trawl round, and come home. `sea` is the way to the
// open sea (south) in the pier's frame.
function fishingTrip(sea: Point, seconds: number): Leg[] {
  const berth = PIER.berth
  const backed = { x: berth.x, z: berth.z + 1.4 }
  const turned = { x: berth.x + 0.15, z: berth.z + 1.5 }
  const side = { x: sea.z, z: -sea.x } // across the way out, to vary the course
  const clear = { x: turned.x, z: turned.z + 1.2 }
  const grounds = { x: clear.x + sea.x * 5 + side.x * 1.5, z: clear.z + sea.z * 5 + side.z * 1.5 }
  const out = sail([turned, clear, lerp(clear, grounds, 0.5), grounds], { speed: BOAT_SPEED })
  const round = trawl(grounds, out.at(1).heading, 0.55)
  const homeward = { x: round.end.x + Math.sin(round.end.heading), z: round.end.z + Math.cos(round.end.heading) }
  const approach = { x: berth.x, z: berth.z + 3.2 }
  const home = sail([round.end, homeward, approach, { x: berth.x, z: berth.z + 1.6 }, berth], { speed: BOAT_SPEED })
  const legs = [reverse(berth, backed, Math.PI, 4), pivot(backed, turned, Math.PI, 0, 3), out, round, home]
  // The trawling fills the time left; on a short timer, everything's quicker.
  const rest = tripLength(legs)
  round.seconds = Math.max(6, seconds - rest)
  const scale = seconds / tripLength(legs)
  if (scale < 1) for (const leg of legs) leg.seconds *= scale
  return legs
}

// One of the Marina's yachts out for a sail from its slip: back out past
// the finger piers, turn out to sea, sail a loop out on its own side of the
// marina, and come back into the slip.
function outing(berth: (typeof MARINA.berths)[number]): Leg[] {
  const s = berth.side
  const tied = (-s * Math.PI) / 2 // bow in toward the pontoon
  const mouth = { x: berth.x + s * 0.9, z: berth.z }
  const turned = { x: mouth.x, z: mouth.z + 0.1 }
  const loop = [
    turned,
    { x: mouth.x, z: mouth.z + 1 },
    { x: mouth.x + s * 0.3, z: 4.5 },
    { x: mouth.x + s * 1.2, z: 6 },
    { x: mouth.x + s * 2.2, z: 5.6 },
    { x: mouth.x + s * 2.4, z: 4.3 },
    { x: mouth.x + s * 1.6, z: 3.3 },
    { x: mouth.x + s * 0.6, z: berth.z + 0.1 },
    mouth,
    berth,
  ]
  return [reverse(berth, mouth, tied, 3.5), pivot(mouth, turned, tied, 0, 2.5), sail(loop, SAIL_OUT - 6)]
}

// The ferry's round, from casting off: back away from the landing stage,
// turn, sail out of sight, stay away a while, and come back in.
function ferryRound(sea: Point): Leg[] {
  const berth = { x: 0, z: FERRY.landing + FERRY.length / 2 }
  const backed = { x: 0, z: berth.z + 1.3 }
  const turned = { x: 0.2, z: berth.z + 1.45 }
  const side = { x: sea.z, z: -sea.x }
  const clear = { x: turned.x, z: turned.z + 1.5 }
  const far = { x: clear.x + sea.x * FERRY_FAR + side.x * 2, z: clear.z + sea.z * FERRY_FAR + side.z * 2 }
  const farBack = { x: far.x - side.x * 5, z: far.z - side.z * 5 }
  const approach = { x: 0, z: berth.z + 3 }
  const legs = [
    reverse(berth, backed, Math.PI, 6),
    pivot(backed, turned, Math.PI, 0, 6),
    sail([turned, clear, lerp(clear, far, 0.5), far], 28, 'in'),
    sail([farBack, lerp(farBack, approach, 0.5), approach, { x: 0, z: berth.z + 1.2 }, berth], 34, 'out'),
  ]
  legs.splice(3, 0, away(FERRY_ROUND - 50 - tripLength(legs)))
  return legs
}

// ---- The boats

interface Boat {
  object: THREE.Group
  tied: Pose // where it is while it's tied up
  trip: Leg[]
  // Seconds into its trip at this moment, or null while it's tied up.
  tripTime: (now: number) => number | null
  yacht: boolean
  phase: number // so boats don't bob in step
}

interface Harbor {
  building: PlacedBuilding
  frame: THREE.Group
  boats: Boat[]
  spot: string // where the building stood and which way it faced when its boats were set up
}

const spotOf = (b: PlacedBuilding) => `${b.tile.x},${b.tile.z},${b.rotation}`

const materials = new Map<string, THREE.MeshStandardMaterial>()
function material(color: string) {
  let m = materials.get(color)
  if (!m) materials.set(color, (m = new THREE.MeshStandardMaterial({ color, flatShading: true })))
  return m
}

// Simple shapes for a boat whose model couldn't load: a hull and a cabin (or a sail).
function plainBoat(length: number, width: number, top: string, sail = false): THREE.Object3D {
  const g = new THREE.Group()
  const hull = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, length).translate(0, 0.06, 0), material('#f4f1ea'))
  const cabin = sail
    ? new THREE.Mesh(new THREE.ConeGeometry(length * 0.3, length * 0.9, 3).translate(0, 0.12 + length * 0.45, 0), material(top))
    : new THREE.Mesh(new THREE.BoxGeometry(width * 0.7, 0.12, length * 0.4).translate(0, 0.18, -length * 0.1), material(top))
  g.add(hull, cabin)
  return g
}

function boat(model: THREE.Group, tied: Pose, trip: Leg[], tripTime: Boat['tripTime'], yacht = false): Boat {
  const object = new THREE.Group()
  object.rotation.order = 'YXZ' // turn to its heading, then pitch and roll about its own axes
  object.add(model)
  return { object, tied, trip, tripTime, yacht, phase: Math.random() * Math.PI * 2 }
}

export class HarborView {
  private scene: THREE.Scene
  private city: City
  private harbors = new Map<number, Harbor>()
  private dirty = true
  private world = new THREE.Vector3()

  constructor(scene: THREE.Scene, city: City) {
    this.scene = scene
    this.city = city
    city.onChange((e) => {
      if (['added', 'removed', 'moved', 'finished', 'stored', 'restored'].includes(e.kind)) this.dirty = true
    })
  }

  // Called every frame with the time so far (for the swell) and the clock
  // time (for the trips).
  update(seconds: number, now: number) {
    if (this.dirty) this.refresh()
    for (const harbor of this.harbors.values()) {
      // A boat stays tied up while its building isn't working (damaged, or cut off from the road).
      const working = this.city.isOperating(harbor.building)
      for (const b of harbor.boats) {
        const t = working ? b.tripTime(now) : null
        this.pose(harbor, b, t === null ? b.tied : poseOf(b.trip, t), seconds)
      }
    }
  }

  // The building whose boat a ray hits first (they're out on the water, so
  // a tap on one wouldn't otherwise find the building).
  hit(ray: THREE.Raycaster): { id: number; distance: number } | null {
    let best: { id: number; distance: number } | null = null
    for (const [id, harbor] of this.harbors) {
      const first = ray.intersectObject(harbor.frame, true).find((h) => shown(h.object))
      if (first && (!best || first.distance < best.distance)) best = { id, distance: first.distance }
    }
    return best
  }

  // Piers, marinas and terminals built, moved or gone: set up, move or remove their boats.
  private refresh() {
    this.dirty = false
    const wanted = [...this.city.all()].filter((b) => HAS_BOATS.has(b.type.id) && this.city.isBuilt(b))
    for (const [id, harbor] of this.harbors) {
      if (!wanted.includes(harbor.building)) this.remove(id)
    }
    for (const b of wanted) {
      const old = this.harbors.get(b.id)
      if (old?.spot === spotOf(b)) continue
      if (old) this.remove(b.id) // moved: its trips start from somewhere else now
      this.harbors.set(b.id, this.create(b))
    }
  }

  private create(building: PlacedBuilding): Harbor {
    const frame = new THREE.Group()
    frame.position.copy(footprintCenter(building.tile, footprint(building.type, building.rotation)))
    frame.rotation.y = (-building.rotation * Math.PI) / 2
    frame.updateMatrixWorld()
    // The way to the open sea (south) in the frame: the world's +z turned back by the frame's turn.
    const r = (building.rotation * Math.PI) / 2
    const sea = { x: Math.sin(r), z: Math.cos(r) }
    const boats: Boat[] = []
    const id = building.type.id
    if (id === 'fishing-pier') {
      const seconds = building.type.income?.seconds ?? 90
      const model = modelCopy(watercraft('boat-fishing-small'), SCALE, () => plainBoat(0.75, 0.34, '#cf534f'))
      boats.push(
        boat(model, { ...PIER.berth, heading: Math.PI }, fishingTrip(sea, seconds), (now) => {
          // Out while the next catch is on its way; back once it's in.
          const start = building.readyAt - seconds * 1000
          return now >= start && now < building.readyAt ? (now - start) / 1000 : null
        }),
      )
    } else if (id === 'marina') {
      MARINA.berths.forEach((berth, i) => {
        const model = modelCopy(watercraft(i % 2 ? 'boat-sail-b' : 'boat-sail-a'), SCALE, () => plainBoat(0.75, 0.34, '#f8f4e8', true))
        // The two outer yachts take turns going out (the inner ones can't get past them).
        const goes = i >= 2
        const offset = building.id * 41 + (i === 3 ? 0 : SAIL_ROUND / 2)
        boats.push(
          boat(model, { x: berth.x, z: berth.z, heading: (-berth.side * Math.PI) / 2 }, goes ? outing(berth) : [], (now) => {
            if (!goes) return null
            const t = (now / 1000 + offset) % SAIL_ROUND
            return t < SAIL_OUT ? t : null
          }, true),
        )
      })
    } else if (id === 'ferry-terminal') {
      const model = modelCopy(kitModel('ferry'), 1, () => plainBoat(FERRY.length, 0.5, '#3f6fc4'))
      const trip = ferryRound(sea)
      const length = tripLength(trip)
      boats.push(
        boat(model, { x: 0, z: FERRY.landing + FERRY.length / 2, heading: Math.PI }, trip, (now) => {
          // Tied up at the landing stage for the rest of its round.
          const t = (now / 1000 + building.id * 23) % FERRY_ROUND
          return t < length ? t : null
        }),
      )
    }
    for (const b of boats) frame.add(b.object)
    this.scene.add(frame)
    return { building, frame, boats, spot: spotOf(building) }
  }

  // Put a boat where its pose says, riding the same swell as the sea (coast.ts),
  // rocking a little, and heeling over if it's a yacht under sail.
  private pose(harbor: Harbor, b: Boat, pose: Pose, seconds: number) {
    const o = b.object
    o.visible = !pose.hidden
    if (pose.hidden) return
    const world = this.world.set(pose.x, 0, pose.z).applyMatrix4(harbor.frame.matrixWorld)
    o.position.set(pose.x, HULL_Y + 0.03 * Math.sin(seconds * 1.2 + world.x * 0.6 + world.z * 0.4), pose.z)
    const heel = b.yacht && pose.underWay ? 0.1 : 0
    o.rotation.set(0.015 * Math.sin(seconds * 1.3 + b.phase), pose.heading, heel + 0.03 * Math.sin(seconds * 1.7 + b.phase))
  }

  private remove(id: number) {
    const harbor = this.harbors.get(id)!
    this.scene.remove(harbor.frame)
    harbor.frame.traverse((o) => {
      // The models' shapes are shared with every copy; only a stand-in's are our own.
      if (o instanceof THREE.Mesh && !isSharedGeometry(o.geometry)) o.geometry.dispose()
    })
    this.harbors.delete(id)
  }
}

// The buildings with boats of their own.
const HAS_BOATS = new Set(['fishing-pier', 'marina', 'ferry-terminal'])
