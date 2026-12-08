import * as THREE from 'three'
import { BUILDING_TYPES, type BuildingType } from '../game/buildings'
import { TownLights } from '../game/lighting'
import { setWindowGlow, windowGlow } from '../game/windowGlow'
import { createBuildingObject } from '../game/models'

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
  // Each home's card shows a different color scheme, as in town.
  const object = createBuildingObject(type, undefined, BUILDING_TYPES.indexOf(type))
  await object.userData.ready

  // Frame the object: an orthographic camera looking from the game's angle,
  // sized to the object's bounding sphere so big and small buildings both fill the picture.
  const sphere = new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere())
  const r = Math.max(sphere.radius, 0.5)
  const aspect = WIDTH / HEIGHT
  const camera = new THREE.OrthographicCamera(-r * aspect, r * aspect, r, -r, -100, 100)
  camera.position.copy(sphere.center).add(new THREE.Vector3(1, 1, 1))
  camera.lookAt(sphere.center)

  scene.add(object)
  // Pictures are always of a sunny day: windows unlit, even if it's night in town.
  const glow = windowGlow()
  setWindowGlow(0)
  renderer!.render(scene, camera)
  setWindowGlow(glow)
  scene.remove(object)
  return renderer!.domElement.toDataURL('image/png')
}
