// Draws every model on one sheet, and saves each as a game model (export.cjs).
import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
export function show(catalog, COLS = 8) {
const CELL = 220
const ids = Object.keys(catalog)
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true })
renderer.setSize(CELL * 2, CELL * 2)
renderer.shadowMap.enabled = true
const sheet = document.createElement('canvas')
sheet.width = CELL * 2 * COLS
sheet.height = CELL * 2 * Math.ceil(ids.length / COLS)
sheet.style.width = `${sheet.width / 2}px`
document.body.append(sheet)
const g = sheet.getContext('2d')

ids.forEach((id, i) => {
  const scene = new THREE.Scene()
  const model = catalog[id]().build()
  model.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true))
  scene.add(model, new THREE.HemisphereLight('#dcecff', '#6f6448', 1.4))
  const sun = new THREE.DirectionalLight('#ffeac4', 2.2)
  sun.position.set(-4, 9, 7)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 })
  sun.shadow.normalBias = 0.02
  scene.add(sun)
  const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3())
  const half = Math.max((size.x + size.z) * 0.38, (size.y * 0.87 + (size.x + size.z) * 0.36) / 2) * 1.06
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 100)
  const target = box.getCenter(new THREE.Vector3())
  cam.position.set(20, 16.33, 20).add(target)
  cam.lookAt(target)
  renderer.render(scene, cam)
  const x = (i % COLS) * CELL * 2, y = Math.floor(i / COLS) * CELL * 2
  g.drawImage(renderer.domElement, x, y)
  g.fillStyle = '#000'
  g.font = '26px sans-serif'
  g.fillText(id, x + 10, y + 30)
})

window.ids = ids
window.exportModel = async (id) => {
  const built = catalog[id]().build()
  const bytes = new Uint8Array(await new GLTFExporter().parseAsync(built, { binary: true, animations: built.animations }))
  let s = ''
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(s)
}
}
