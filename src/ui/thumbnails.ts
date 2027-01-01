import * as THREE from 'three'
import { BUILDING_TYPES, type BuildingType } from '../game/buildings'
import { TownLights } from '../game/lighting'
import { setWindowGlow, windowGlow } from '../game/windowGlow'
import { createBuildingObject } from '../game/models'
import type { City, PlacedBuilding } from '../game/City'
import type { Tile } from '../game/grid'
import { harborPicture } from '../game/PortView'
import { RoadView } from '../game/RoadView'

// Pictures of buildings for the build menu, drawn by three.js itself: one
// small offscreen renderer draws each building once, from the same isometric
// angle as the game, and keeps the image as a data URL. So the menu always
// matches the real models, and adding a building needs no new artwork.

const WIDTH = 160
const HEIGHT = 120

let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene
const cache = new Map<string, Promise<string>>()

function setUp() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(WIDTH, HEIGHT)
  scene = new THREE.Scene()
  // The same lights as the town (lighting.ts), from the same side, so the
  // pictures match what you'll see. The camera looks from (1, 1, 1), which is
  // the game's own angle before the view is turned.
  new TownLights(scene, 0).aim(new THREE.Vector3(0, 0, 0))
}

export function thumbnail(type: BuildingType): Promise<string> {
  let url = cache.get(type.id)
  if (!url) {
    url = draw(type)
    cache.set(type.id, url)
  }
  return url
}

async function draw(type: BuildingType): Promise<string> {
  if (!renderer) setUp()
  const object = await pictureOf(type)

  // Frame the object: an orthographic camera looking from the game's angle,
  // fitted closely round it, so big and small buildings both fill the picture.
  const box = new THREE.Box3().setFromObject(object)
  const center = box.getCenter(new THREE.Vector3())
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100)
  camera.position.copy(center).add(new THREE.Vector3(1, 1, 1))
  camera.lookAt(center)
  camera.updateMatrixWorld()
  // See where each of the eight corners of the box round the object lands in
  // the camera's view: the farthest ones say how big the picture must be.
  let halfWidth = 0.25
  let halfHeight = 0.25
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z]) {
        const corner = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse)
        halfWidth = Math.max(halfWidth, Math.abs(corner.x))
        halfHeight = Math.max(halfHeight, Math.abs(corner.y))
      }
  const aspect = WIDTH / HEIGHT
  const half = Math.max(halfHeight, halfWidth / aspect) * 1.03 // a hair of room
  camera.left = -half * aspect
  camera.right = half * aspect
  camera.top = half
  camera.bottom = -half
  camera.updateProjectionMatrix()

  scene.add(object)
  // Pictures are always of a sunny day: windows unlit, even if it's night in town.
  const glow = windowGlow()
  setWindowGlow(0)
  renderer!.render(scene, camera)
  setWindowGlow(glow)
  scene.remove(object)
  // A road's picture was made for this one drawing: free its shapes and
  // paints. (A building's are shared with the town, and stay.)
  if (object.userData.ownShapes) {
    object.traverse((o) => {
      // (The avenue's lamps are copies of the town's lamp model: they free
      // only their list of places, not the model's shape.)
      if (o instanceof THREE.InstancedMesh) return o.dispose()
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    })
  }
  return renderer!.domElement.toDataURL('image/png')
}

// What a card's picture shows: the building, as the town draws it. A few
// things aren't one model of their own, and alone they'd be a plain square
// or slab, so their picture is a little scene:
// - a road: a short straight stretch, three tiles long, drawn by the town's
//   own RoadView, markings, sidewalks, lamps and all;
// - the Stone Path: three of its tiles in a row, a path;
// - the Dock: its quay with the crane, containers and office that PortView
//   puts on it in town, and the sea alongside.
export async function pictureOf(type: BuildingType): Promise<THREE.Object3D> {
  if (type.category === 'road' && type.road) return roadPicture(type)
  // Each home's card shows a different color scheme, as in town.
  const object = createBuildingObject(type, undefined, BUILDING_TYPES.indexOf(type))
  await object.userData.ready
  if (type.id === 'stone-path') {
    const path = new THREE.Group()
    for (const x of [-1, 0, 1]) {
      const tile = x === 0 ? object : createBuildingObject(type)
      await tile.userData.ready
      tile.position.x = x
      path.add(tile)
    }
    return path
  }
  if (type.id === 'dock') {
    // The sea on the dock's +x side: the quay's seaward edge is at x = w / 2.
    const harbor = harborPicture(type.size.x, type.size.z)
    harbor.object.position.x = type.size.x / 2
    object.add(harbor.object)
    await harbor.ready
  }
  return object
}

// The tiles a road's picture is drawn on: three in a row along x, the middle
// one where the town puts a street lamp, a lantern, an avenue's double lamp,
// a highway light and a sign gantry (they go by the tile's x + z: 12 here).
export const ROAD_PICTURE_TILES: Tile[] = [
  { x: 5, z: 6 },
  { x: 6, z: 6 },
  { x: 7, z: 6 },
]

// A straight stretch of road. RoadView draws roads from the town (each tile's
// shape depends on its neighbors), so it gets a pretend town holding just
// these three tiles: no rails, no river, nothing else.
async function roadPicture(type: BuildingType): Promise<THREE.Object3D> {
  const placed = ROAD_PICTURE_TILES.map((tile, id) => ({ id, type, tile, rotation: 0 }) as unknown as PlacedBuilding)
  const at = (t: Tile) => placed.find((b) => b.tile.x === t.x && b.tile.z === t.z)
  const town = { all: () => placed, isRoad: (t: Tile) => !!at(t), buildingAt: at, isRail: () => false, onChange: () => {} } as unknown as City
  // RoadView adds its meshes to a scene: a scene of its own, emptied into the picture.
  const stage = new THREE.Scene()
  const view = new RoadView(stage, town)
  await view.ready // (the avenue's lamps)
  view.update()
  const picture = new THREE.Group()
  picture.userData.ownShapes = true
  for (const o of [...stage.children]) {
    // The road's own meshes, not the lamps' night glow (see-through, added light).
    const lit = o instanceof THREE.Mesh && (o.material as THREE.Material).blending !== THREE.AdditiveBlending
    if (lit) picture.add(o)
  }
  return picture
}
