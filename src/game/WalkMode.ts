import * as THREE from 'three'
import { sizeOf, type City, type PlacedBuilding } from './City'
import { isPlot, isTrack } from './buildings'
import { roadLift } from './bridges'
import { GRID_SIZE, worldToTile, type Tile } from './grid'
import { groundHeight } from './roadSurface'
import { RIVER_HALF_WIDTH, isRock, isWater, riverDistance } from './terrain'
import { EYE, KNEE, LOOK_SPEED, RUN_SPEED, WALK_SPEED, clampPitch, moveWithWalls, walkDirection } from './walkRules'
import type { Wilds } from './wilds'

// Walking about town in first person: you're one of the residents, seeing
// the town from the sidewalk. WalkControls (src/ui) turns the stick, the
// keys and dragging into `input`; this file moves you, keeps you out of
// walls, and places the camera at your eyes. Game draws the town through
// `camera` instead of the usual one while walking.
//
// What's a wall? Every model is a different shape, so we find out the same
// way the holiday lights find roofs (HolidayLights.ts): poke straight down
// at a grid of spots over a building and note how high each poke hits
// something. Where it's higher than your knee, it's in the way (a wall, a
// tree, a bench, a fence); where it's lower, you can walk there, standing on
// whatever it hit (a lawn, a path). Each kind of model is poked once, the
// first time you come near one, and remembered.
//
// Besides buildings, the sea, the river, the mountains, the trees and rocks
// on your land (wilds.ts) and the edge of the world are in the way. Cars and
// people are not: you pass through them, like a ghost.

// How finely a building is poked: spots this far apart (world units).
const CELL = 0.06
// The camera's field of view (degrees, top to bottom) and how far it sees.
const FOV = 70
const NEAR = 0.02
const FAR = 70
// The haze that hides where the drawing stops: it starts this far away and
// is complete at FAR (the town view's own haze is set back on the way out).
const HAZE_FROM = 18
// How fast the head bobs (bobs per world unit walked), and how far.
const BOB_RATE = 9
const BOB_SIZE = 0.006
// How close a tree or rock on your land lets you come (from its middle).
const WILD_RADIUS = 0.22
// How far the world's edge is from its middle, less a step.
const EDGE = GRID_SIZE / 2 - 0.2

// A building's grid of pokes, in the model's own coordinates: for each spot,
// whether it's in the way, and how high the ground is there if it isn't.
interface Solidity {
  minX: number
  minZ: number
  across: number
  down: number
  solid: Uint8Array
  floor: Float32Array
}

export interface WalkInput {
  forward: number // -1 (back) to 1 (ahead)
  right: number // -1 (left) to 1 (right)
  run: boolean
  look: { x: number; y: number } // pixels dragged since the last frame (taken and cleared each frame)
}

export class WalkMode {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, NEAR, FAR)
  readonly input: WalkInput = { forward: 0, right: 0, run: false, look: { x: 0, y: 0 } }
  // Head bobbing stops with Reduce motion (Game sets it).
  still = false
  private city: City
  private wilds: Wilds
  private objectOf: (id: number) => THREE.Object3D | undefined
  private scene: THREE.Scene
  private position: THREE.Vector3
  private yaw: number
  private pitch = -0.08 // looking a touch below level, at the street
  private walked = 0
  private shapes = new Map<string, Solidity>()
  private haze: { near: number; far: number } | null = null

  // Start standing at `at` (on the ground), facing `facing` (a model's
  // rotation.y: 0 faces +z, the way the residents' models do).
  constructor(scene: THREE.Scene, city: City, wilds: Wilds, objectOf: (id: number) => THREE.Object3D | undefined, at: THREE.Vector3, facing: number) {
    this.scene = scene
    this.city = city
    this.wilds = wilds
    this.objectOf = objectOf
    this.position = new THREE.Vector3(at.x, 0, at.z)
    // The camera looks toward -z at yaw 0; a model at rotation 0 faces +z.
    this.yaw = facing + Math.PI
    this.camera.rotation.order = 'YXZ' // turn left and right first, then tilt up and down
    // Pull the town's haze in, so the town fades away where the drawing stops.
    const fog = scene.fog
    if (fog instanceof THREE.Fog) {
      this.haze = { near: fog.near, far: fog.far }
      fog.near = HAZE_FROM
      fog.far = FAR
    }
    this.place()
  }

  // Where you're standing (on the ground), for the sun's shadows and for
  // the town view to come back to.
  get feet(): THREE.Vector3 {
    return this.position
  }

  // Which way you're facing, as the town view's turn would have it (for the sun).
  get heading(): number {
    return this.yaw
  }

  resize(width: number, height: number) {
    this.camera.aspect = width / Math.max(1, height)
    this.camera.updateProjectionMatrix()
  }

  // Called every frame with the seconds since the last one.
  update(dt: number) {
    const { input } = this
    // Looking about: dragging right turns right, dragging up looks up.
    this.yaw -= input.look.x * LOOK_SPEED
    this.pitch = clampPitch(this.pitch - input.look.y * LOOK_SPEED)
    input.look.x = input.look.y = 0
    // Walking: the way you face, at walking or running pace.
    const direction = walkDirection(this.yaw, input.forward, input.right)
    const speed = input.run ? RUN_SPEED : WALK_SPEED
    const from = this.position.clone()
    const to = moveWithWalls(from.x, from.z, direction.x * speed * dt, direction.z * speed * dt, this.solidAt)
    this.position.set(to.x, 0, to.z)
    this.walked += Math.hypot(to.x - from.x, to.z - from.z)
    this.place()
  }

  // Put the camera at your eyes: the ground under you, plus your height,
  // bobbing a little as you walk.
  private place() {
    const ground = this.groundAt(this.position.x, this.position.z)
    this.position.y = ground
    const bob = this.still ? 0 : Math.sin(this.walked * BOB_RATE * Math.PI) * BOB_SIZE
    this.camera.position.set(this.position.x, ground + EYE + bob, this.position.z)
    this.camera.rotation.set(this.pitch, this.yaw, 0)
    this.camera.updateMatrixWorld()
  }

  // Back to the town view: the haze as it was.
  dispose() {
    const fog = this.scene.fog
    if (this.haze && fog instanceof THREE.Fog) {
      fog.near = this.haze.near
      fog.far = this.haze.far
    }
  }

  // ---- What's in the way, and what you stand on

  // Is anything in the way at this point (world units)? (An arrow function,
  // so it can be handed to moveWithWalls as it is.)
  private solidAt = (x: number, z: number): boolean => {
    if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) return true
    const tile = worldToTile(new THREE.Vector3(x, 0, z))
    if (!tile) return true
    if (isWater(tile) || isRock(tile)) return true
    const b = this.city.buildingAt(tile)
    // Roads and bridges cross the river; elsewhere, its water is in the way.
    if (!b && riverDistance(x + GRID_SIZE / 2, z + GRID_SIZE / 2) < RIVER_HALF_WIDTH) return true
    if (!b) return this.wildInTheWay(tile, x, z)
    if (walkable(b)) return false
    const cell = this.cellAt(b, x, z)
    return cell ? cell.solid : false
  }

  // How high the ground is under a point: a road's sidewalk or a bridge's
  // deck, the lawn or path of a building's grounds, or plain grass (0).
  private groundAt(x: number, z: number): number {
    const tile = worldToTile(new THREE.Vector3(x, 0, z))
    const b = tile && this.city.buildingAt(tile)
    if (!b) return 0
    if (b.type.category === 'road' || isTrack(b.type)) return roadLift(this.city, x, z) + groundHeight(this.city, x, z)
    const cell = this.cellAt(b, x, z)
    return cell && !cell.solid ? cell.floor : 0
  }

  // A tree, boulder or bush on your land: a small round obstacle in its tile.
  private wildInTheWay(tile: Tile, x: number, z: number): boolean {
    if (!this.wilds.at(tile)) return false
    const cx = tile.x - GRID_SIZE / 2 + 0.5
    const cz = tile.z - GRID_SIZE / 2 + 0.5
    return Math.hypot(x - cx, z - cz) < WILD_RADIUS
  }

  // The poke under a point of a building: in the way or not, and how high
  // its ground is. Null where its model doesn't reach (open grass on its lot).
  private cellAt(b: PlacedBuilding, x: number, z: number): { solid: boolean; floor: number } | null {
    const obj = this.objectOf(b.id)
    // A building still loading (or under construction, which keeps changing
    // look): its whole lot is in the way, a little in from the edges.
    if (!obj || b.construction || !loaded(obj)) return lotCell(b, x, z)
    // Which kind of model it is, worked out once per building (it walks every part).
    obj.userData.walkKey ??= modelKey(b, obj)
    const shape = this.shapeOf(obj.userData.walkKey, obj)
    // Into the model's own coordinates: undo its place, turn and size.
    obj.updateMatrixWorld(true)
    const local = new THREE.Vector3(x, 0, z).applyMatrix4(obj.matrixWorld.clone().invert())
    const u = Math.floor((local.x - shape.minX) / CELL)
    const v = Math.floor((local.z - shape.minZ) / CELL)
    if (u < 0 || v < 0 || u >= shape.across || v >= shape.down) return null
    const i = v * shape.across + u
    // The floor's height, back into the world (a building upgraded a level stands a little taller).
    return { solid: shape.solid[i] === 1, floor: shape.floor[i] * obj.scale.y }
  }

  // Poke down over a kind of model, once (see the top of this file).
  private shapeOf(key: string, obj: THREE.Object3D): Solidity {
    const known = this.shapes.get(key)
    if (known) return known
    // Measured in the model's own coordinates: a copy standing at the
    // middle of the world, unturned and at its own size.
    const copy = new THREE.Group()
    for (const child of obj.children) copy.add(child.clone())
    copy.updateMatrixWorld(true)
    const meshes: THREE.Mesh[] = []
    copy.traverse((o) => o instanceof THREE.Mesh && o.visible && !o.userData.flies && !o.userData.offshore && meshes.push(o))
    const box = new THREE.Box3()
    for (const m of meshes) box.expandByObject(m)
    const shape: Solidity = { minX: 0, minZ: 0, across: 0, down: 0, solid: new Uint8Array(), floor: new Float32Array() }
    if (!box.isEmpty()) {
      shape.minX = box.min.x
      shape.minZ = box.min.z
      shape.across = Math.max(1, Math.ceil((box.max.x - box.min.x) / CELL))
      shape.down = Math.max(1, Math.ceil((box.max.z - box.min.z) / CELL))
      shape.solid = new Uint8Array(shape.across * shape.down)
      shape.floor = new Float32Array(shape.across * shape.down)
      const ray = new THREE.Raycaster()
      const down = new THREE.Vector3(0, -1, 0)
      const from = new THREE.Vector3()
      for (let v = 0; v < shape.down; v++) {
        for (let u = 0; u < shape.across; u++) {
          from.set(box.min.x + (u + 0.5) * CELL, box.max.y + 1, box.min.z + (v + 0.5) * CELL)
          ray.set(from, down)
          const top = ray.intersectObjects(meshes, false)[0]?.point.y ?? 0
          const i = v * shape.across + u
          // Higher than a knee: in the way. Lower: something to stand on.
          shape.solid[i] = top > KNEE ? 1 : 0
          shape.floor[i] = top > KNEE ? 0 : Math.max(0, top)
        }
      }
    }
    this.shapes.set(key, shape)
    return shape
  }
}

// What you walk on or across freely, without poking: roads, paths, track,
// fields and flower beds.
function walkable(b: PlacedBuilding): boolean {
  return b.type.category === 'road' || isTrack(b.type) || isPlot(b.type) || b.type.id === 'stone-path' || b.type.id === 'flower-bed'
}

// Whether a building's model has arrived (until then it's a stand-in shape).
// Models load in the background (models.ts): `userData.ready` is a promise,
// so we note when it's kept, the first time we ask.
function loaded(obj: THREE.Object3D): boolean {
  const ready = obj.userData.ready
  if (!(ready instanceof Promise)) return true
  if (!obj.userData.walkWaiting) {
    obj.userData.walkWaiting = true
    ready.then(() => (obj.userData.walkLoaded = true))
  }
  return obj.userData.walkLoaded === true
}

// A building's lot, a little in from its edges, as one solid block.
function lotCell(b: PlacedBuilding, x: number, z: number): { solid: boolean; floor: number } | null {
  const { x: w, z: d } = sizeOf(b)
  const x0 = b.tile.x - GRID_SIZE / 2 + 0.1
  const z0 = b.tile.z - GRID_SIZE / 2 + 0.1
  const inside = x > x0 && x < x0 + w - 0.2 && z > z0 && z < z0 + d - 0.2
  return inside ? { solid: true, floor: 0 } : null
}

// What a building's model is: its kind and the shapes it's made of (copies
// of one model share their shapes, so the same names mean the same model).
function modelKey(b: PlacedBuilding, obj: THREE.Object3D): string {
  const parts: string[] = [b.type.id]
  obj.traverse((o) => o instanceof THREE.Mesh && parts.push(o.geometry.uuid))
  return parts.join(':')
}
