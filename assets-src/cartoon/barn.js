// One glossy cartoon barn, seen from the classic city-builder angle (2:1 isometric).
import * as THREE from 'three'

const W = 600, H = 580
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(2)
renderer.setSize(W, H)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.body.append(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color('#8ab955')

// A small drawing turned into a repeating texture: planks, shingles, stones.
function paint(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(rx, ry)
  t.anisotropy = 8
  return t
}
const planks = (base, light, dark) => (g, w, h) => {
  for (let i = 0; i < 4; i++) {
    const x = (i * w) / 4
    g.fillStyle = i % 2 ? base : light; g.fillRect(x, 0, w / 4, h)
    g.fillStyle = dark; g.fillRect(x, 0, 3, h)
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 3, 0, 2, h)
  }
}
const shingles = (g, w, h) => {
  g.fillStyle = '#8c5a55'; g.fillRect(0, 0, w, h)
  for (let row = 0; row < 4; row++) for (let i = -1; i < 5; i++) {
    const x = (i + (row % 2) / 2) * (w / 4), y = (row * h) / 4
    g.fillStyle = ['#996560', '#8a5752', '#a16d66'][(row * 7 + i + 5) % 3]
    g.beginPath(); g.roundRect(x + 1, y, w / 4 - 2, h / 4 - 2, [0, 0, 7, 7]); g.fill()
    g.fillStyle = '#6a403e'; g.fillRect(x, y + h / 4 - 3, w / 4, 3)
  }
}
const stones = (g, w, h) => {
  g.fillStyle = '#8f8a80'; g.fillRect(0, 0, w, h)
  for (let row = 0; row < 2; row++) for (let i = -1; i < 4; i++) {
    g.fillStyle = (i + row) % 2 ? '#cfc8b8' : '#beb7a6'
    g.beginPath(); g.roundRect((i + row / 2) * (w / 3) + 2, row * (h / 2) + 2, w / 3 - 4, h / 2 - 4, 6); g.fill()
  }
}

const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, ...o })
const red = mat({ map: paint(128, 128, planks('#b0342b', '#bd3d31', '#7e211d'), 1.6, 1.6) })
const redBox = mat({ map: paint(128, 128, planks('#b0342b', '#bd3d31', '#7e211d'), 1, 1) })
const white = mat({ color: '#ffffff', emissive: '#3a3a36', roughness: 0.4 })
const trimShade = mat({ color: '#d8d0bd' })
const roof = mat({ map: paint(128, 128, shingles, 2.2, 2.2), roughness: 0.5 })
const stone = mat({ map: paint(128, 64, stones, 3, 1) })
const dark = mat({ color: '#3a2a24' })
const glass = mat({ color: '#4d7fae', roughness: 0.15 })
const hay = mat({ color: '#e8b93d' })
const hayDark = mat({ color: '#c4952a' })

function add(geo, material, x = 0, y = 0, z = 0, parent = scene) {
  const m = new THREE.Mesh(geo, material)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}
const box = (w, h, d, material, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent)
// A flat bar from one point to another, lying on a wall that faces +z.
function bar(x1, y1, x2, y2, z, t = 0.11, material = white, parent = scene) {
  const m = box(Math.hypot(x2 - x1, y2 - y1) + t * 0.6, t, 0.08, material, (x1 + x2) / 2, (y1 + y2) / 2, z, parent)
  m.rotation.z = Math.atan2(y2 - y1, x2 - x1)
  return m
}

// ---- The barn: the ridge runs along z, the big gable end faces +z. ----
const HW = 1.7, LEN = 4.4, BASE = 0.28, WALL = 1.9
const top = BASE + WALL
// Gambrel outline (two slopes a side), from the left eave over to the right eave.
const profile = [[-HW, top], [-HW * 0.72, top + 0.95], [0, top + 1.55], [HW * 0.72, top + 0.95], [HW, top]]

const body = new THREE.Shape()
body.moveTo(-HW, BASE)
for (const [x, y] of profile) body.lineTo(x, y)
body.lineTo(HW, BASE)
add(new THREE.ExtrudeGeometry(body, { depth: LEN, bevelEnabled: false }), red, 0, 0, -LEN / 2)
for (const x of [-HW - 0.005, HW + 0.005]) add(new THREE.PlaneGeometry(LEN, WALL), mat({ map: paint(128, 128, planks('#b0342b', '#bd3d31', '#7e211d'), 4, 1) }), x, BASE + WALL / 2, 0).rotation.y = Math.sign(x) * Math.PI / 2
box(HW * 2 + 0.16, BASE, LEN + 0.16, stone, 0, BASE / 2, 0)

// Roof slabs that overhang, each edged in white.
for (let i = 0; i < 4; i++) {
  const [x1, y1] = profile[i], [x2, y2] = profile[i + 1]
  const angle = Math.atan2(y2 - y1, x2 - x1)
  const over = i === 0 || i === 3 ? 0.22 : 0.04
  const len = Math.hypot(x2 - x1, y2 - y1) + over
  const shift = i === 0 ? -over / 2 : i === 3 ? over / 2 : 0
  const cx = (x1 + x2) / 2 + Math.cos(angle) * shift - Math.sin(angle) * 0.07
  const cy = (y1 + y2) / 2 + Math.sin(angle) * shift + Math.cos(angle) * 0.07
  box(len, 0.13, LEN + 0.5, roof, cx, cy, 0).rotation.z = angle
  for (const z of [-LEN / 2 - 0.29, LEN / 2 + 0.29]) box(len + 0.04, 0.27, 0.15, white, cx, cy, z).rotation.z = angle
}
box(0.2, 0.14, LEN + 0.6, white, 0, top + 1.68, 0)
for (const x of [-HW - 0.2, HW + 0.2]) box(0.13, 0.17, LEN + 0.55, white, x, top - 0.1, 0)

// Corner boards.
for (const x of [-HW, HW]) for (const z of [-LEN / 2, LEN / 2]) box(0.24, WALL, 0.24, white, x, BASE + WALL / 2, z)

// Front: double doors with cross braces.
const F = LEN / 2 + 0.05
box(1.75, 1.5, 0.06, redBox, 0, BASE + 0.75, F - 0.02)
for (const side of [-1, 1]) {
  const a = side * 0.05, b = side * 0.82, y1 = BASE + 0.08, y2 = BASE + 1.4
  bar(a, y1, b, y1, F + 0.03); bar(a, y2, b, y2, F + 0.03); bar(a, y1, a, y2, F + 0.03); bar(b, y1, b, y2, F + 0.03)
  bar(a, y1, b, y2, F + 0.035, 0.08); bar(a, y2, b, y1, F + 0.035, 0.08)
}
bar(-1.0, BASE + 1.55, 1.0, BASE + 1.55, F + 0.02, 0.1, trimShade)
// Beam across the gable and the hayloft door with hay spilling out.
bar(-HW, top, HW, top, F, 0.13)
box(0.72, 0.68, 0.05, dark, 0, top + 0.55, F - 0.01)
for (const [x1, y1, x2, y2] of [[-0.4, 0.19, 0.4, 0.19], [-0.4, 0.92, 0.4, 0.92], [-0.4, 0.19, -0.4, 0.92], [0.4, 0.19, 0.4, 0.92]])
  bar(x1, top + y1, x2, top + y2, F + 0.03)
for (let i = 0; i < 34; i++) {
  const r = (n) => (Math.sin(i * 91.7 + n * 13.1) + 1) / 2
  const s = box(0.035, 0.28 + r(1) * 0.18, 0.035, i % 3 ? hay : hayDark, -0.28 + r(2) * 0.56, top + 0.3 + r(3) * 0.12, F + 0.08 + r(4) * 0.08)
  s.rotation.z = (r(5) - 0.5) * 1.8
}
// Hoist beam, rope and hook under the peak.
box(0.11, 0.11, 0.55, dark, 0, top + 1.25, F + 0.22)
box(0.025, 0.32, 0.025, hayDark, 0, top + 1.06, F + 0.45)

// Long side: a door and two windows with shutters and flower boxes.
const side = new THREE.Group()
side.position.x = HW + 0.04
side.rotation.y = Math.PI / 2
scene.add(side)
function window_(x, y) {
  box(0.62, 0.62, 0.07, white, x, y, 0, side)
  box(0.48, 0.48, 0.05, glass, x, y, 0.03, side)
  box(0.04, 0.48, 0.03, white, x, y, 0.06, side)
  box(0.48, 0.04, 0.03, white, x, y, 0.06, side)
  for (const s of [-1, 1]) box(0.17, 0.62, 0.05, mat({ color: '#2f6b4f' }), x + s * 0.42, y, 0.01, side)
  box(0.68, 0.13, 0.18, mat({ color: '#7a4a2a' }), x, y - 0.39, 0.08, side)
  for (let i = 0; i < 7; i++)
    add(new THREE.SphereGeometry(0.065, 10, 8), mat({ color: ['#ffd23f', '#ff6f91', '#ffffff', '#4caf3f'][i % 4] }), x - 0.27 + i * 0.09, y - 0.29, 0.1, side)
}
window_(-1.35, BASE + 1.05)
window_(1.35, BASE + 1.05)
box(0.86, 1.3, 0.05, redBox, 0, BASE + 0.65, 0, side)
for (const [x1, y1, x2, y2] of [[-0.43, 0.04, 0.43, 0.04], [-0.43, 1.3, 0.43, 1.3], [-0.43, 0.04, -0.43, 1.3], [0.43, 0.04, 0.43, 1.3], [-0.43, 0.04, 0.43, 1.3]])
  bar(x1, BASE + y1, x2, BASE + y2, 0.06, 0.09, white, side)

// Cupola with louvres, pointed cap and a weather vane.
const cy = top + 1.95
box(0.72, 0.62, 0.72, redBox, 0, cy, 0)
box(0.86, 0.09, 0.86, white, 0, cy + 0.33, 0)
box(0.84, 0.09, 0.84, white, 0, cy - 0.2, 0)
for (let i = 0; i < 4; i++) {
  box(0.4, 0.04, 0.04, white, 0, cy - 0.08 + i * 0.1, 0.37)
  box(0.04, 0.04, 0.4, white, 0.37, cy - 0.08 + i * 0.1, 0)
}
add(new THREE.ConeGeometry(0.66, 0.55, 4), roof, 0, cy + 0.64, 0).rotation.y = Math.PI / 4
box(0.035, 0.45, 0.035, dark, 0, cy + 1.1, 0)
add(new THREE.SphereGeometry(0.07, 12, 10), hay, 0, cy + 1.34, 0)
box(0.42, 0.04, 0.04, dark, 0, cy + 1.2, 0)

// Round hay bales, a barrel and grass tufts by the door.
for (const [x, z] of [[2.25, 1.55], [2.3, 0.95]]) {
  const bale = add(new THREE.CylinderGeometry(0.28, 0.28, 0.46, 20), hay, x, 0.28, z)
  bale.rotation.z = Math.PI / 2
  for (const s of [-0.12, 0.12]) add(new THREE.TorusGeometry(0.283, 0.015, 6, 24), hayDark, x + s, 0.28, z).rotation.y = Math.PI / 2
}
add(new THREE.CylinderGeometry(0.2, 0.2, 0.48, 16), mat({ color: '#8a5a30' }), -1.45, 0.24, 2.55)
for (const y of [0.12, 0.36]) add(new THREE.TorusGeometry(0.205, 0.018, 6, 24), dark, -1.45, y, 2.55).rotation.x = Math.PI / 2
const leaf = mat({ color: '#5f9a35', flatShading: true })
for (const [x, z] of [[-2.0, 2.3], [2.1, -1.8], [2.15, -2.15], [1.9, 2.4], [-2.05, 1.9]])
  add(new THREE.IcosahedronGeometry(0.2, 1), leaf, x, 0.12, z)

// Ground that only shows the shadow, so the grass keeps its exact colour.
const ground = add(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.26 }), 0, 0.001, 0)
ground.rotation.x = -Math.PI / 2
ground.castShadow = false

// Warm sun from the front left, cool fill from the sky.
scene.add(new THREE.HemisphereLight('#eaf4ff', '#8a7a55', 1.55))
const sun = new THREE.DirectionalLight('#fff0d0', 2.0)
sun.position.set(0.5, 8, 9)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.radius = 4
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 })
sun.shadow.bias = -0.0004
sun.shadow.normalBias = 0.02
scene.add(sun)

const VIEW = 7.4
const camera = new THREE.OrthographicCamera((-VIEW * W) / H / 2, (VIEW * W) / H / 2, VIEW / 2, -VIEW / 2, 0.1, 100)
const el = Math.PI / 6, az = Math.PI / 4, target = new THREE.Vector3(0.15, 1.95, 0)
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
