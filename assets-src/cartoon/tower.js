// A glossy cartoon office tower, seen from the classic city-builder angle (2:1 isometric).
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const W = 500, H = 1000
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(2)
renderer.setSize(W, H)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.body.append(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color('#8ab955')
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.35

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o })
const stone = mat('#93b09f'), stoneDark = mat('#5f7b72'), trim = mat('#d9ddcd')
const roof = mat('#4f9c86', { roughness: 0.35, metalness: 0.2 }), dark = mat('#3d4b52')
const gold = mat('#f1c04a', { roughness: 0.25, metalness: 0.6 })

// Window glass with a painted sky reflection, darker at the bottom, one streak across.
function glassTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')
  const grad = g.createLinearGradient(0, 0, 0, 64)
  grad.addColorStop(0, '#b9e2f7'); grad.addColorStop(0.5, '#5f9ccc'); grad.addColorStop(1, '#2f5d8c')
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64)
  g.fillStyle = 'rgba(255,255,255,.35)'
  g.beginPath(); g.moveTo(8, 64); g.lineTo(34, 0); g.lineTo(48, 0); g.lineTo(22, 64); g.fill()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
const glass = mat('#ffffff', { map: glassTexture(), roughness: 0.12, metalness: 0.15 })

function add(geo, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(geo, material)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}
const box = (w, h, d, material, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent)

// A round-topped panel: straight sides, half circle on top. Its bottom sits at y.
function arch(w, h, depth, material, x, y, z, parent) {
  const r = w / 2, s = new THREE.Shape()
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI); s.lineTo(-r, 0)
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 24 })
  if (material.map) { // stretch the painted glass over the whole pane
    const p = geo.attributes.position, uv = geo.attributes.uv
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h)
  }
  return add(geo, material, x, y, z, parent)
}
function archWindow(w, h, x, y, z, parent) {
  arch(w + 0.14, h + 0.07, 0.06, trim, x, y, z, parent)
  arch(w, h, 0.09, glass, x, y + 0.02, z, parent)
  box(0.03, h - 0.04, 0.02, trim, x, y + h / 2, z + 0.1, parent)
  for (const f of [0.32, h - w / 2 > 0.45 ? 0.6 : 0.32]) box(w, 0.03, 0.02, trim, x, y + h * f, z + 0.1, parent)
}
// The same decoration on all four walls; inside fn, +z points out of the wall.
function faces(fn) {
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group(); g.rotation.y = (i * Math.PI) / 2; scene.add(g); fn(g)
  }
}
// A square slab with a light lip, used as a cornice.
const ledge = (half, y, h = 0.12, material = trim) => box(half * 2, h, half * 2, material, 0, y, 0)

// ---- Base: two storeys with shop windows, awnings and a corner pavilion at each corner. ----
const B = 1.45
box(B * 2 + 0.5, 0.14, B * 2 + 0.5, mat('#d9d3c2'), 0, 0.07, 0) // pavement
box(B * 2, 1.75, B * 2, stone, 0, 1.0, 0)
ledge(B + 0.07, 1.02); ledge(B + 0.09, 1.9, 0.16); ledge(B + 0.02, 0.22, 0.16, stoneDark)
faces((g) => {
  // grand entrance in the middle
  archWindow(0.82, 1.55, 0, 0.14, B, g)
  const canopy = box(1.2, 0.07, 0.55, roof, 0, 0.93, B + 0.27, g); canopy.rotation.x = 0.28
  box(1.2, 0.09, 0.04, gold, 0, 0.83, B + 0.54, g)
  for (const x of [-0.72, 0.72]) {
    box(0.42, 0.62, 0.05, trim, x, 0.58, B, g); box(0.34, 0.54, 0.08, glass, x, 0.58, B, g)
    archWindow(0.36, 0.66, x, 1.14, B, g)
    const awn = box(0.52, 0.05, 0.3, mat('#d8614f'), x, 0.95, B + 0.15, g); awn.rotation.x = 0.4
    box(0.5, 0.14, 0.16, mat('#8a5a3a'), x, 0.22, B + 0.12, g)
    for (let i = 0; i < 6; i++)
      add(new THREE.SphereGeometry(0.065, 10, 8), mat(['#ffcf3a', '#4f9d3a', '#ff7aa2'][i % 3]), x - 0.2 + i * 0.08, 0.32, B + 0.13, g)
  }
})
for (const x of [-B + 0.12, B - 0.12]) for (const z of [-B + 0.12, B - 0.12]) {
  box(0.66, 2.2, 0.66, stone, x, 1.2, z)
  box(0.76, 0.1, 0.76, trim, x, 2.3, z); box(0.74, 0.1, 0.74, trim, x, 1.02, z)
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g)
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group(); f.rotation.y = (i * Math.PI) / 2; g.add(f)
    archWindow(0.34, 0.66, 0, 0.26, 0.33, f); archWindow(0.34, 0.92, 0, 1.18, 0.33, f)
  }
  add(new THREE.SphereGeometry(0.34, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), roof, x, 2.34, z)
  add(new THREE.SphereGeometry(0.06, 12, 8), gold, x, 2.72, z)
}

// ---- Shaft: rows of windows between upright stone ribs. ----
const S = 1.0, y0 = 1.98, floor = 0.43, floors = 12, y1 = y0 + floor * floors
box(S * 2, y1 - y0, S * 2, stone, 0, (y0 + y1) / 2, 0)
faces((g) => {
  for (let f = 0; f < floors; f++) {
    const y = y0 + floor * f + floor * 0.55
    for (const x of [-0.69, -0.23, 0.23, 0.69]) {
      box(0.38, 0.33, 0.05, trim, x, y, S, g)
      box(0.32, 0.27, 0.08, glass, x, y, S, g)
      box(0.025, 0.27, 0.02, trim, x, y, S + 0.045, g)
    }
    box(1.86, 0.05, 0.08, stoneDark, 0, y0 + floor * f + 0.05, S, g)
  }
  for (const x of [-0.46, 0, 0.46]) box(0.09, y1 - y0, 0.13, x ? stoneDark : trim, x, (y0 + y1) / 2, S, g)
})
for (const x of [-S, S]) for (const z of [-S, S]) {
  box(0.3, y1 - y0, 0.3, stoneDark, x, (y0 + y1) / 2, z)
  for (let f = 0; f < floors; f++) box(0.4, floor * 0.7, 0.4, stone, x, y0 + floor * (f + 0.5), z)
}

// ---- Crown: a great arch on every side, then a lantern, a dome and a spire. ----
ledge(S + 0.2, y1 + 0.06, 0.14); ledge(S + 0.08, y1 + 0.2, 0.14, stoneDark)
box(1.9, 0.8, 1.9, stone, 0, y1 + 0.65, 0)
faces((g) => {
  arch(1.76, 1.44, 0.05, stone, 0, y1 + 0.24, 0.95, g)
  arch(1.56, 1.34, 0.08, trim, 0, y1 + 0.24, 0.95, g)
  arch(1.36, 1.22, 0.12, stoneDark, 0, y1 + 0.24, 0.95, g)
  arch(1.14, 1.08, 0.15, glass, 0, y1 + 0.27, 0.95, g)
  for (let i = -3; i <= 3; i++) { // sunburst bars
    const bar = box(0.03, 0.55, 0.03, trim, 0, 0, 1.12, g)
    const a = (i * Math.PI) / 8
    bar.position.set(Math.sin(a) * 0.28, y1 + 0.78 + Math.cos(a) * 0.28, 1.11)
    bar.rotation.z = -a
  }
  box(1.14, 0.04, 0.04, trim, 0, y1 + 0.78, 1.11, g)
})
for (const x of [-0.95, 0.95]) for (const z of [-0.95, 0.95]) {
  box(0.24, 1.2, 0.24, stone, x, y1 + 0.82, z)
  add(new THREE.ConeGeometry(0.19, 0.42, 4), roof, x, y1 + 1.62, z).rotation.y = Math.PI / 4
}
const t = y1 + 1.55
ledge(0.82, t, 0.14)
for (let i = 0; i < 9; i++) { // railing
  const p = -0.76 + i * 0.19
  for (const [x, z] of [[p, 0.76], [0.76, p], [p, -0.76], [-0.76, p]]) box(0.03, 0.2, 0.03, trim, x, t + 0.17, z)
}
for (const [w, d, x, z] of [[1.56, 0.04, 0, 0.76], [1.56, 0.04, 0, -0.76], [0.04, 1.56, 0.76, 0], [0.04, 1.56, -0.76, 0]])
  box(w, 0.04, d, trim, x, t + 0.28, z)
add(new THREE.CylinderGeometry(0.52, 0.55, 0.75, 8), stone, 0, t + 0.44, 0)
for (let i = 0; i < 8; i++) {
  const g = new THREE.Group(); g.rotation.y = (i * Math.PI) / 4 + Math.PI / 8; scene.add(g)
  archWindow(0.22, 0.52, 0, t + 0.18, 0.47, g)
}
add(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 8), trim, 0, t + 0.86, 0)
add(new THREE.SphereGeometry(0.55, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), roof, 0, t + 0.9, 0).scale.y = 1.15
add(new THREE.SphereGeometry(0.11, 16, 12), gold, 0, t + 1.58, 0)
add(new THREE.CylinderGeometry(0.012, 0.035, 0.7, 8), gold, 0, t + 1.95, 0)

// A few round shrubs by the doors.
const leaf = mat('#5a9a35', { flatShading: true })
for (const [x, z] of [[-0.75, 2.0], [0.75, 2.0], [2.0, -0.75], [2.0, 0.75]]) {
  add(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 12), mat('#b5734a'), x, 0.08, z)
  add(new THREE.IcosahedronGeometry(0.17, 1), leaf, x, 0.29, z)
}

const ground = add(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.26 }), 0, 0.001, 0)
ground.rotation.x = -Math.PI / 2
ground.castShadow = false

scene.add(new THREE.HemisphereLight('#dcecff', '#6f6448', 0.95))
const sun = new THREE.DirectionalLight('#ffeac4', 2.4)
sun.position.set(-4, 11, 9)
sun.castShadow = true
sun.shadow.mapSize.set(4096, 4096)
sun.shadow.radius = 4
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, far: 40 })
sun.shadow.bias = -0.0004
sun.shadow.normalBias = 0.02
scene.add(sun)

const VIEW = 11.8
const camera = new THREE.OrthographicCamera((-VIEW * W) / H / 2, (VIEW * W) / H / 2, VIEW / 2, -VIEW / 2, 0.1, 100)
const el = Math.PI / 6, az = Math.PI / 4, target = new THREE.Vector3(0, 4.55, 0)
camera.position.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).multiplyScalar(30).add(target)
camera.lookAt(target)
renderer.render(scene, camera)
document.body.dataset.ready = '1'

// Save the building as a game model: one mesh for each material, without the ground.
const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
const { mergeGeometries, mergeVertices } = await import('three/addons/utils/BufferGeometryUtils.js')
window.exportModel = async () => {
  scene.updateMatrixWorld(true)
  const byLook = new Map()
  scene.traverse((o) => {
    if (!o.isMesh || o.material.isShadowMaterial) return
    const m = o.material
    const key = [m.color.getHexString(), m.map?.uuid, m.roughness, m.metalness, m.emissive.getHexString(), m.flatShading].join()
    if (!byLook.has(key)) byLook.set(key, { material: m, parts: [] })
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    g.clearGroups()
    byLook.get(key).parts.push(g.applyMatrix4(o.matrixWorld))
  })
  const out = new THREE.Group()
  for (const { material, parts } of byLook.values()) out.add(new THREE.Mesh(mergeVertices(mergeGeometries(parts)), material))
  const bytes = new Uint8Array(await new GLTFExporter().parseAsync(out, { binary: true }))
  let s = ''
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(s)
}
