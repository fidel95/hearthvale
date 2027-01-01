// Every cartoon model, by building id.
import * as THREE from 'three'
import { Model, shade, WHITE, DARK, GOLD, STONE, WOOD, GREENS, GLASS } from './kit.js'

export const catalog = {}
import { catalog2 } from './catalog2.js'

// ---- Homes ----
// A house from a few choices. Sizes are in tiles.
function house(o) {
  const m = new Model()
  const { w = 1.2, d = 0.9, floors = 1, wall, roof, trim = WHITE, x = -0.05, z = -0.2, roofType = 'gable', ridge = 'x', door = '#7a4326', shutters = null, extra } = o
  const F = 0.42, H = F * floors + 0.06, base = 0.07
  m.box(w + 0.08, base, d + 0.08, STONE, x, 0, z)
  m.box(w, H, d, wall, x, base, z)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.05, H, 0.05, trim, x + (sx * w) / 2, base, z + (sz * d) / 2)
  for (let f = 1; f < floors; f++) m.box(w + 0.04, 0.035, d + 0.04, trim, x, base + f * F, z)
  const top = base + H
  if (roofType === 'gable') m.gable(w, d, o.rise ?? 0.42, roof, x, top, z, { ridge, wall, trim })
  else if (roofType === 'hip') m.hip(w, d, o.rise ?? 0.38, roof, x, top, z)
  else m.parapet(w, d, roof, x, top, z, trim)
  m.wall('front', w, d, x, z, (f) => {
    const n = Math.max(2, Math.floor(w / 0.38))
    for (let fl = 0; fl < floors; fl++) for (let i = 0; i < n; i++) {
      const u = -w / 2 + (w * (i + 0.5)) / n, y = base + 0.13 + fl * F
      if (fl === 0 && i === (o.doorAt ?? 0)) m.door(f, u, base, 0.19, 0.32, door)
      else m.window(f, u, y, 0.18, 0.2, { shutters, flowers: fl === 0, arch: o.arch })
    }
  })
  for (const side of ['right', 'left', 'back']) m.wall(side, w, d, x, z, (f) => {
    for (let fl = 0; fl < floors; fl++) for (const u of [-d * 0.22, d * 0.22]) m.window(f, u, base + 0.13 + fl * F, 0.17, 0.2, { shutters, arch: o.arch })
  })
  extra?.(m, { x, z, w, d, top, base, wall, roof, trim })
  return m
}
// A path to the door, bushes, flowers and a picket fence.
function yard(m, o = {}) {
  const px = o.path ?? -0.35
  for (let i = 0; i < 3; i++) m.box(0.2, 0.015, 0.11, '#ded6c2', px, 0, 0.42 + i * 0.16)
  m.shrub(-0.82, 0.35).shrub(0.8, 0.3, 0.13).flowers(0.35, 0.55, 8, 0.45).flowers(-0.68, 0.62, 5, 0.25)
  if (o.fence !== false) m.picket(-0.92, 0.88, px - 0.18).picket(px + 0.18, 0.88, 0.92)
  return m
}
const home = (id, spec, yardSpec) => (catalog[id] = () => yard(house(spec), yardSpec))

home('cottage', { w: 1.1, d: 0.85, wall: '#f4e6c2', roof: '#c9563f', door: '#3f7d9c', shutters: '#3f7d9c', rise: 0.55,
  extra: (m, h) => m.chimney(h.x + 0.3, h.top + 0.18, h.z - 0.15) }, { path: -0.33 })
home('townhouse', { w: 0.95, d: 0.9, floors: 3, wall: '#c96a52', roof: '#4d5666', ridge: 'z', door: '#2f4f6f', rise: 0.4,
  extra: (m, h) => m.chimney(h.x - 0.28, h.top + 0.12, h.z - 0.2, '#8a4a3a').wall('front', h.w, h.d, h.x, h.z, (f) => m.window(f, 0, h.top + 0.05, 0.16, 0.18, { arch: true })) }, { path: -0.3 })
home('family-house', { w: 1.3, d: 0.9, floors: 2, wall: '#9fc4dd', roof: '#6b4a5a', shutters: '#f2efe4', door: '#c2453a', doorAt: 1,
  extra: (m, h) => {
    m.chimney(h.x + 0.4, h.top + 0.15, h.z - 0.15)
    for (const s of [-0.34, 0.06]) m.box(0.04, 0.34, 0.04, WHITE, h.x + s, h.base, h.z + h.d / 2 + 0.22)
    m.gable(0.5, 0.3, 0.14, h.roof, h.x - 0.14, h.base + 0.38, h.z + h.d / 2 + 0.13, { ridge: 'z', wall: WHITE, over: 0.04 })
  } }, { path: -0.18 })
home('modern-house', { w: 1.3, d: 0.95, floors: 1, wall: '#f6f3ea', roof: '#70808c', roofType: 'flat', trim: '#3d4750', door: '#e0883a',
  extra: (m, h) => {
    m.box(0.7, 0.4, 0.7, '#e0a45a', h.x + 0.22, h.top + 0.03, h.z - 0.05)
    m.parapet(0.7, 0.7, '#70808c', h.x + 0.22, h.top + 0.43, h.z - 0.05, '#3d4750')
    m.wall('front', 0.7, 0.7, h.x + 0.22, h.z - 0.05, (f) => m.window(f, 0, h.top + 0.1, 0.5, 0.25, { frame: '#3d4750' }))
    m.box(0.4, 0.02, 0.3, '#4f9fd0', h.x - 0.35, h.top + 0.035, h.z)
  } }, { fence: false, path: -0.35 })
home('bungalow', { w: 1.45, d: 0.85, wall: '#e9b45f', roof: '#7a5138', roofType: 'hip', door: '#4a6b3a', doorAt: 1, shutters: '#4a6b3a', rise: 0.34,
  extra: (m, h) => {
    m.box(1.45, 0.05, 0.3, WOOD, h.x, 0.02, h.z + h.d / 2 + 0.15)
    for (const u of [-0.68, -0.22, 0.22, 0.68]) m.box(0.04, 0.4, 0.04, WHITE, h.x + u, h.base, h.z + h.d / 2 + 0.27)
    m.box(1.55, 0.04, 0.34, shade(h.roof, 0.9), h.x, h.base + 0.4, h.z + h.d / 2 + 0.16)
  } }, { path: -0.25 })
home('duplex', { w: 1.5, d: 0.85, floors: 2, wall: '#8fbf8a', roof: '#4d5666', door: '#8a3b3b',
  extra: (m, h) => {
    m.box(0.05, h.top - h.base, 0.02, WHITE, h.x, h.base, h.z + h.d / 2 + 0.01)
    m.wall('front', h.w, h.d, h.x, h.z, (f) => m.door(f, 0.19, h.base, 0.19, 0.32, '#3f5f8f'))
    for (const s of [-0.4, 0.4]) m.chimney(h.x + s, h.top + 0.15, h.z - 0.15)
    m.gable(0.45, 0.35, 0.2, h.roof, h.x - 0.38, h.top, h.z + h.d / 2 - 0.1, { ridge: 'z', wall: h.wall, over: 0.04 })
    m.gable(0.45, 0.35, 0.2, h.roof, h.x + 0.38, h.top, h.z + h.d / 2 - 0.1, { ridge: 'z', wall: h.wall, over: 0.04 })
  } }, { path: -0.55 })
home('eco-house', { w: 1.2, d: 0.9, floors: 2, wall: '#d9b98a', roof: '#4f9a55', door: '#2f6b4f', rise: 0.3,
  extra: (m, h) => {
    const slope = Math.atan2(h.d / 2, h.d / 2)
    for (const u of [-0.32, 0.05, 0.42]) m.add(new THREE.BoxGeometry(0.32, 0.02, 0.36), '#24436e', h.x + u - 0.05, h.top + 0.22, h.z + 0.25, 0, 0, Math.atan2(0.3, h.d / 2))
    for (let i = 0; i < 8; i++) m.foliage(0.07, GREENS[i % 3], h.x + h.w / 2 + 0.02, h.base + 0.06 + i * 0.09, h.z + 0.2 - (i % 3) * 0.14)
  } }, { path: -0.3 })
home('villa', { w: 1.45, d: 0.95, floors: 2, wall: '#f7dcc0', roof: '#d9693f', roofType: 'hip', door: '#6b3f2a', doorAt: 1, arch: true,
  extra: (m, h) => {
    m.box(0.75, 0.03, 0.22, STONE, h.x - 0.1, h.base + 0.4, h.z + h.d / 2 + 0.11)
    for (let i = 0; i <= 8; i++) m.box(0.022, 0.1, 0.022, WHITE, h.x - 0.45 + i * 0.0875, h.base + 0.43, h.z + h.d / 2 + 0.2)
    m.box(0.74, 0.025, 0.025, WHITE, h.x - 0.1, h.base + 0.53, h.z + h.d / 2 + 0.2)
    for (const u of [-0.78, 0.74]) m.cyl(0.04, 0.3, WOOD, u, 0, 0.5, 8).needles(0.1, 0.45, '#5f9d4c', u, 0.2, 0.5, 0, { leafSize: 0.06 })
  } }, { path: -0.1 })
home('manor', { w: 1.6, d: 1.0, floors: 2, wall: '#b9574a', roof: '#414a5c', roofType: 'hip', door: '#2e2a3a', doorAt: 2, rise: 0.48, z: -0.22,
  extra: (m, h) => {
    for (const u of [-0.17, 0.17]) m.cyl(0.035, h.top - 0.22, WHITE, h.x + u, h.base, h.z + h.d / 2 + 0.16, 12)
    m.box(0.52, 0.06, 0.24, WHITE, h.x, h.top - 0.17, h.z + h.d / 2 + 0.1)
    m.prism([[-0.3, 0], [0.3, 0], [0, 0.2]], 0.24, WHITE, h.x, h.top - 0.11, h.z + h.d / 2 + 0.1)
    for (const s of [-0.6, 0.6]) m.chimney(h.x + s, h.top + 0.12, h.z - 0.1)
    m.cyl(0.12, 0.18, WHITE, h.x, h.top + 0.36, h.z, 8).dome(0.14, '#4f9c86', h.x, h.top + 0.54, h.z).ball(0.03, GOLD, h.x, h.top + 0.7, h.z)
  } }, { path: -0.05 })

catalog['apartment-block'] = () => {
  const m = new Model()
  const w = 1.6, d = 1.3, z = -0.15, floors = 5, F = 0.4
  m.box(w + 0.1, 0.08, d + 0.1, STONE, 0, 0, z).box(w, F * floors, d, '#e8c9a0', 0, 0.08, z)
  for (let f = 1; f <= floors; f++) m.box(w + 0.05, 0.04, d + 0.05, WHITE, 0, 0.06 + f * F, z)
  for (const side of ['front', 'right', 'left', 'back']) m.wall(side, w, d, 0, z, (f) => {
    const n = Math.round(f.length / 0.4)
    for (let fl = 0; fl < floors; fl++) for (let i = 0; i < n; i++) {
      const u = -f.length / 2 + (f.length * (i + 0.5)) / n, y = 0.18 + fl * F
      if (side === 'front' && fl === 0 && i === 1) { m.door(f, u, 0.08, 0.24, 0.32, '#2f5f8f'); m.awning(f, u, 0.47, 0.4, '#3f7d9c'); continue }
      m.window(f, u, y, 0.19, 0.22, { flowers: side === 'front' && fl > 0 && i % 2 === 1 })
      if (side === 'front' && fl > 0 && i % 2 === 0) {
        f.box(0.3, 0.025, 0.13, STONE, u, y - 0.08, 0.065)
        f.box(0.3, 0.018, 0.015, DARK, u, y + 0.04, 0.125)
        for (let k = 0; k < 5; k++) f.box(0.012, 0.09, 0.012, DARK, u - 0.13 + k * 0.065, y - 0.055, 0.125)
      }
    }
  })
  m.parapet(w, d, '#8d8f96', 0, 0.08 + F * floors, z).roofKit(-0.4, 2.11, z).roofKit(0.25, 2.11, z - 0.3)
  m.cyl(0.14, 0.24, WOOD, 0.4, 2.2, z + 0.2, 14).cone(0.17, 0.12, DARK, 0.4, 2.44, z + 0.2, 14)
  return m.shrub(-0.75, 0.7, 0.12).shrub(0.75, 0.7, 0.12).flowers(0.35, 0.75, 8, 0.4)
}

// ---- Shops ----
// Big shop windows, a striped awning, and a sign shape on the roof.
function shop(o) {
  const m = new Model()
  const { w = 1.6, d = 1.2, floors = 2, wall, accent, z = -0.15, sign, roof = '#b9b4a8' } = o
  const F = 0.42, H = 0.56 + F * (floors - 1)
  m.box(w + 0.5, 0.025, d + 0.55, '#d9d3c4', 0, 0, z + 0.12)
  m.box(w, H, d, wall, 0, 0.025, z)
  m.box(w + 0.06, 0.07, d + 0.06, accent, 0, 0.54, z)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.08, H, 0.08, shade(wall, 0.82), (sx * w) / 2, 0.025, z + (sz * d) / 2)
  m.wall('front', w, d, 0, z, (f) => {
    const bays = Math.round(w / 0.5)
    for (let i = 0; i < bays; i++) {
      const u = -w / 2 + (w * (i + 0.5)) / bays
      if (i === Math.floor(bays / 2)) m.door(f, u, 0.025, 0.2, 0.36, accent)
      else {
        m.window(f, u, 0.13, w / bays - 0.13, 0.27)
        for (let k = 0; k < 3; k++) f.ball(0.035, o.goods?.[k % o.goods.length] ?? GOLD, u - 0.1 + k * 0.1, 0.16, 0.05)
      }
    }
    m.awning(f, 0, 0.53, w - 0.06, accent)
    for (let fl = 1; fl < floors; fl++) for (let i = 0; i < bays; i++) m.window(f, -w / 2 + (w * (i + 0.5)) / bays, 0.68 + (fl - 1) * F, 0.2, 0.23, { arch: true, flowers: i % 2 === 0 })
  })
  for (const side of ['right', 'left', 'back']) m.wall(side, w, d, 0, z, (f) => {
    const n = Math.round(f.length / 0.45)
    for (let fl = 0; fl < floors; fl++) for (let i = 0; i < n; i++) m.window(f, -f.length / 2 + (f.length * (i + 0.5)) / n, 0.16 + fl * F + (fl ? 0.1 : 0), 0.19, 0.22)
  })
  const top = 0.025 + H
  m.parapet(w, d, roof, 0, top, z, o.lip ?? WHITE)
  // a stepped front with the shop's sign on it
  m.box(0.8, 0.22, 0.07, accent, 0, top, z + d / 2).box(0.86, 0.04, 0.1, WHITE, 0, top + 0.22, z + d / 2)
  sign?.(m, 0, top + 0.26, z + d / 2)
  m.roofKit(-w / 4, top + 0.03, z - d / 4)
  for (const s of [-1, 1]) m.box(0.16, 0.11, 0.16, '#b5734a', s * (w / 2 + 0.14), 0.025, z + d / 2 + 0.12).shrub(s * (w / 2 + 0.14), z + d / 2 + 0.12, 0.09, 0.12)
  return m
}
const signs = {
  bread: (m, x, y, z) => { m.ball(0.14, '#d99545', x, y + 0.08, z, 1.6, 0.75, 0.8); for (const u of [-0.1, 0, 0.1]) m.box(0.025, 0.03, 0.2, '#f6d79a', x + u, y + 0.16, z, 0.5) },
  basket: (m, x, y, z) => { m.cyl(0.11, 0.12, WOOD, x, y, z, 14, 0.15); for (const [u, c] of [[-0.08, '#e0483a'], [0.02, '#6cbb45'], [0.09, '#ffb52e']]) m.ball(0.075, c, x + u, y + 0.15, z) },
  cup: (m, x, y, z) => { m.cyl(0.09, 0.17, WHITE, x, y, z, 18, 0.12).cyl(0.105, 0.012, '#6b3f23', x, y + 0.17, z, 18).add(new THREE.TorusGeometry(0.055, 0.018, 8, 16), WHITE, x + 0.14, y + 0.09, z); m.ball(0.035, WHITE, x, y + 0.25, z).ball(0.028, WHITE, x + 0.05, y + 0.32, z) },
  flower: (m, x, y, z) => { m.box(0.03, 0.12, 0.03, GREENS[0], x, y, z); for (let i = 0; i < 6; i++) m.ball(0.065, '#ff6f91', x + Math.cos(i * 1.047) * 0.09, y + 0.18 + Math.sin(i * 1.047) * 0.09, z); m.ball(0.06, GOLD, x, y + 0.18, z + 0.04) },
  plate: (m, x, y, z) => { m.add(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 24), WHITE, x, y + 0.15, z, 0, 0, Math.PI / 2); m.add(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 24), '#e0483a', x, y + 0.15, z + 0.01, 0, 0, Math.PI / 2); for (const u of [-0.23, 0.23]) m.box(0.028, 0.28, 0.028, '#c9ced4', x + u, y, z) },
  cart: (m, x, y, z) => { m.box(0.3, 0.14, 0.14, '#ffd23f', x, y + 0.08, z); for (const u of [-0.1, 0.1]) m.ball(0.045, DARK, x + u, y + 0.045, z + 0.05); m.box(0.14, 0.03, 0.03, DARK, x - 0.2, y + 0.22, z) },
  hanger: (m, x, y, z) => { m.prism([[-0.2, 0], [0.2, 0], [0, 0.13]], 0.04, '#ffffff', x, y + 0.03, z); m.add(new THREE.TorusGeometry(0.045, 0.014, 8, 14, Math.PI * 1.5), GOLD, x, y + 0.2, z) },
  chair: (m, x, y, z) => { m.box(0.34, 0.09, 0.13, '#c2453a', x, y + 0.05, z).box(0.34, 0.14, 0.05, '#c2453a', x, y + 0.13, z - 0.05); for (const u of [-0.19, 0.19]) m.box(0.06, 0.15, 0.14, '#a8382f', x + u, y + 0.05, z) },
  star: (m, x, y, z) => { m.prism(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.07 : 0.17; return [Math.cos(a) * r, Math.sin(a) * r] }), 0.06, GOLD, x, y + 0.17, z) },
}
// Shops grow a floor with each upgrade: <id>.l1 and <id>.l2 are the lower
// levels, and <id> is the top one (src/game/cartoonModels.ts).
const growing = (id, make) => {
  for (const level of [1, 2]) catalog[`${id}.l${level}`] = () => make(level)
  catalog[id] = () => make(3)
}
const addShop = (id, spec) => growing(id, (floors) => shop({ ...spec, floors }))
addShop('bakery', { wall: '#f6d9a8', accent: '#c4553a', sign: signs.bread, goods: ['#d99545', '#e8b56a'] })
addShop('deli', { wall: '#d8e8c8', accent: '#4f8a3a', sign: signs.plate, goods: ['#e0483a', '#ffd23f', '#6cbb45'] })
addShop('cafe', { wall: '#f4e1c6', accent: '#7a4a2e', sign: signs.cup, goods: ['#8a5a34', '#f6d79a'], w: 1.5 })
addShop('flower-shop', { wall: '#fbe0e6', accent: '#d9577f', sign: signs.flower, goods: ['#ff5f8f', '#ffd23f', '#b06be0'], w: 1.4 })
addShop('clothing-store', { wall: '#dfd4f0', accent: '#6b52a8', sign: signs.hanger, goods: ['#6b52a8', '#e0483a', '#3f9fd0'], w: 1.5 })
addShop('general-store', { w: 2.5, wall: '#e9c98a', accent: '#2f7d6b', sign: signs.basket, goods: ['#e0483a', '#6cbb45', '#ffb52e'] })
addShop('furniture-store', { w: 2.5, wall: '#bcd6ea', accent: '#2f5f8f', sign: signs.chair, goods: ['#c2453a', '#e0a45a'] })
addShop('restaurant', { w: 2.5, wall: '#c9604a', accent: '#2f3f55', sign: signs.plate, goods: ['#ffffff', '#e0483a'] })
addShop('supermarket', { w: 2.5, d: 2.1, wall: '#f4f1e6', accent: '#d8432f', sign: signs.cart, goods: ['#e0483a', '#6cbb45', '#ffb52e', '#3f9fd0'] })

growing('shopping-center', (floors) => {
  const tower = 0.91 + 0.42 * (floors - 1)
  const m = shop({ w: 3.5, d: 2.1, floors, wall: '#f1e8d6', accent: '#2f8fb5', sign: signs.star, goods: ['#e0483a', '#ffd23f', '#3f9fd0'] })
  m.box(0.9, tower, 0.3, '#e8dcc0', 0, 0.025, 0.95)
  m.wall('front', 0.9, 0.3, 0, 0.95, (f) => { m.door(f, -0.14, 0.025, 0.22, 0.42, '#2f8fb5'); m.door(f, 0.14, 0.025, 0.22, 0.42, '#2f8fb5'); m.window(f, 0, 0.62, 0.66, Math.max(0.18, tower - 0.8), { arch: true }) })
  return m.gable(0.9, 0.3, 0.3, '#2f8fb5', 0, tower + 0.025, 0.95, { ridge: 'z', wall: WHITE }).ball(0.07, GOLD, 0, tower + 0.42, 1.0)
})

// ---- Works and utilities ----
function works(o) {
  const m = new Model()
  const { w, d, h = 0.7, wall, roof, z = -0.1, teeth = 0, door = '#8a93a0' } = o
  m.box(w + 0.2, 0.025, d + 0.3, '#b9b6ae', 0, 0, z + 0.05)
  m.box(w, h, d, wall, 0, 0.025, z).box(w + 0.03, 0.1, d + 0.03, shade(wall, 0.75), 0, 0.025, z)
  for (let i = 0; i <= Math.round(w / 0.5); i++) m.box(0.07, h, d + 0.04, shade(wall, 0.88), -w / 2 + (i * w) / Math.round(w / 0.5), 0.025, z)
  const top = 0.025 + h
  if (teeth) {
    const tw = w / teeth
    for (let i = 0; i < teeth; i++) {
      const x = -w / 2 + tw * i
      m.prism([[0, 0], [tw, 0], [0, 0.32]], d, roof, x, top, z)
      m.box(0.02, 0.22, d - 0.14, GLASS, x - 0.001, top + 0.04, z)
      m.box(0.05, 0.04, d + 0.06, WHITE, x, top + 0.31, z)
    }
    for (const s of [-1, 1]) m.box(w + 0.05, 0.05, 0.05, WHITE, 0, top - 0.02, z + (s * d) / 2)
  } else m.parapet(w, d, roof, 0, top, z)
  m.wall('front', w, d, 0, z, (f) => {
    const du = -w / 2 + 0.34
    f.box(0.48, 0.46, 0.03, WHITE, du, 0.025, 0.01)
    f.box(0.42, 0.42, 0.03, door, du, 0.025, 0.02)
    for (let k = 1; k < 6; k++) f.box(0.42, 0.012, 0.01, shade(door, 0.7), du, 0.025 + k * 0.07, 0.04)
    for (let u = du + 0.45; u < w / 2 - 0.1; u += 0.32) m.window(f, u, 0.28, 0.18, 0.2)
  })
  for (const side of ['right', 'left', 'back']) m.wall(side, w, d, 0, z, (f) => { for (let u = -f.length / 2 + 0.25; u < f.length / 2 - 0.1; u += 0.36) m.window(f, u, 0.28, 0.18, 0.2) })
  return m
}
const stack = (m, x, z, h, r = 0.12, color = '#b5553f') => {
  m.cyl(r * 1.15, h, color, x, 0.025, z, 18, r)
  for (const k of [0.62, 0.86]) m.cyl(r * 1.12, 0.07, WHITE, x, 0.025 + h * k, z, 18, r * 1.06)
  return m.cyl(r * 0.75, 0.02, DARK, x, 0.025 + h, z, 18)
}
const tank = (m, x, z, r, h, color) => m.cyl(r, h, color, x, 0.025, z, 20).dome(r, shade(color, 0.85), x, 0.025 + h, z, 0.45).cyl(r * 1.04, 0.04, WHITE, x, 0.025 + h * 0.6, z, 20)
const crates = (m, x, z) => m.box(0.2, 0.18, 0.2, '#c7904e', x, 0.025, z, 0.2).box(0.2, 0.18, 0.2, '#b57f42', x + 0.23, 0.025, z, -0.1).box(0.17, 0.15, 0.17, '#d6a262', x + 0.1, 0.205, z, 0.35)

catalog['cannery'] = () => {
  const m = works({ w: 2.3, d: 1.3, wall: '#8fb6c9', roof: '#7d8ba6', teeth: 3 })
  stack(m, 1.3, -0.45, 1.5)
  for (let i = 0; i < 6; i++) m.cyl(0.07, 0.14, '#d8432f', 0.55 + (i % 3) * 0.17, 0.025 + Math.floor(i / 3) * 0.15, 0.75, 12).cyl(0.075, 0.025, '#e8ecee', 0.55 + (i % 3) * 0.17, 0.09 + Math.floor(i / 3) * 0.15, 0.75, 12)
  return crates(m, -0.2, 0.75)
}
catalog['textile-mill'] = () => {
  const m = works({ w: 2.3, d: 1.9, h: 0.95, wall: '#c96a52', roof: '#8d6a7a', teeth: 3, z: -0.2 })
  stack(m, 1.3, -0.8, 1.7, 0.15, '#a85240')
  for (const [x, c] of [[0.3, '#3f9fd0'], [0.55, '#ffd23f'], [0.8, '#d9577f']]) m.add(new THREE.CylinderGeometry(0.11, 0.11, 0.32, 16), c, x, 0.14, 1.05, 0, Math.PI / 2)
  return m
}
catalog['furniture-workshop'] = () => {
  const m = works({ w: 1.9, d: 1.2, wall: '#e0b277', roof: '#b57a48', teeth: 2, door: '#8a5a34' })
  stack(m, -1.15, -0.45, 1.15, 0.09, '#9aa3a8')
  for (let i = 0; i < 8; i++) m.box(0.55, 0.045, 0.09, i % 2 ? '#d6a262' : '#c7904e', 1.15, 0.03 + Math.floor(i / 2) * 0.05, 0.25 + (i % 2) * 0.11)
  return crates(m, 0.2, 0.7)
}
catalog['warehouse'] = () => {
  const m = works({ w: 2.3, d: 1.3, h: 0.72, wall: '#d9a35a', roof: '#6b7480' })
  m.gable(2.3, 1.3, 0.35, '#6b7480', 0, 0.745, -0.1, { wall: '#d9a35a' })
  crates(m, 0.6, 0.75)
  return crates(m, -0.2, 0.78)
}
catalog['power-plant'] = () => {
  const m = works({ w: 1.6, d: 1.3, h: 0.75, wall: '#d7d2c4', roof: '#6b7480', z: -0.2 })
  stack(m, 0.55, -0.55, 1.9, 0.13)
  stack(m, 0.95, -0.55, 1.6, 0.13)
  tank(m, 1.1, 0.35, 0.3, 0.55, '#c9ccd2')
  for (const u of [-0.35, 0, 0.35]) m.box(0.2, 0.22, 0.2, '#5c6a72', u, 0.025, 0.75).cyl(0.025, 0.14, '#e8ecee', u, 0.245, 0.75, 8).ball(0.04, '#ffd23f', u, 0.4, 0.75)
  return m
}
catalog['recycling-center'] = () => {
  const m = works({ w: 1.3, d: 0.9, h: 0.6, wall: '#7fbf7a', roof: '#3f7d52', z: -0.4 })
  for (const [x, c] of [[-0.55, '#3f8fd0'], [-0.18, '#f1c04a'], [0.19, '#4caf50'], [0.56, '#e0583a']]) m.box(0.3, 0.24, 0.28, c, x, 0.025, 0.55).box(0.33, 0.045, 0.31, shade(c, 0.8), x, 0.265, 0.55).box(0.12, 0.012, 0.05, DARK, x, 0.31, 0.55)
  return m
}
catalog['water-tower'] = () => {
  const m = new Model()
  m.box(1.7, 0.03, 1.7, '#c9c4b6')
  for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) m.box(0.09, 1.35, 0.09, '#8a4a3a', x, 0.03, z)
  for (const h of [0.4, 0.95]) for (const s of [-1, 1]) m.box(0.9, 0.04, 0.04, '#8a4a3a', 0, h, s * 0.45).box(0.04, 0.04, 0.9, '#8a4a3a', s * 0.45, h, 0)
  m.cyl(0.66, 0.08, WOOD, 0, 1.38, 0, 24).cyl(0.6, 0.78, '#7fb6d9', 0, 1.46, 0, 24)
  for (const h of [1.55, 2.12]) m.cyl(0.62, 0.05, WHITE, 0, h, 0, 24)
  return m.cone(0.7, 0.45, '#c9563f', 0, 2.24, 0, 24).ball(0.06, GOLD, 0, 2.72, 0).cyl(0.05, 1.35, '#9aa3a8', 0, 0.03, 0, 10)
}

// ---- Trees ----
const trunk = (m, h, r = 0.06) => m.cyl(r * 1.3, h, '#8a5a34', 0, 0, 0, 9, r * 0.7)
function round(colors, { h = 0.34, r = 0.3 } = {}) {
  const m = new Model()
  trunk(m, h)
  const y = h + r * 0.75
  m.foliage(r, colors[0], 0, y, 0, 0.95)
  for (const [x, dy, z, k] of [[-0.2, -0.07, 0.08, 0.66], [0.21, -0.04, 0.05, 0.62], [0.02, 0.2, -0.05, 0.6], [0.06, -0.06, 0.22, 0.55], [-0.05, 0.02, -0.21, 0.6]]) m.foliage(r * k, colors[(x > 0 ? 1 : 2) % colors.length], x * (r / 0.3), y + dy * (r / 0.3), z * (r / 0.3))
  return m
}
function pine(h, colors = ['#579a4e', '#66a957']) {
  const m = new Model()
  trunk(m, h * 0.2, 0.055)
  for (let i = 0; i < 4; i++) m.needles(0.34 - i * 0.06, h * 0.33, colors[i % 2], 0, h * (0.13 + i * 0.19), 0, i * 0.3)
  return m
}
catalog['oak-tree'] = () => round(['#7fbb55', '#93c96a', '#66a447'], { r: 0.33 })
catalog['leafy-tree'] = () => round(['#93c96a', '#a8d676', '#7fbb55'])
catalog['round-tree'] = () => round(['#6fae58', '#83bf66', '#5a9a4b'], { h: 0.28, r: 0.32 })
catalog['autumn-oak'] = () => round(['#e97f3d', '#f29a3e', '#d2662e'], { r: 0.32 })
catalog['golden-birch'] = () => {
  const m = round(['#f3c041', '#f7d152', '#e0a72e'], { h: 0.52, r: 0.26 })
  m.cyl(0.048, 0.5, '#f2efe4', 0, 0, 0, 9, 0.038)
  for (const y of [0.12, 0.27, 0.4]) m.cyl(0.05, 0.025, DARK, 0, y, 0, 9)
  return m
}
catalog['pine-tree'] = () => pine(1.0)
catalog['tall-pine'] = () => pine(1.45, ['#47874c', '#529355'])
catalog['palm-tree'] = () => {
  const m = new Model()
  for (let i = 0; i < 7; i++) m.cyl(0.075 - i * 0.005, 0.17, i % 2 ? '#a9784a' : '#96673f', Math.sin(i / 4) * 0.12, i * 0.16, 0, 10, 0.06 - i * 0.004)
  const top = [Math.sin(6 / 4) * 0.12, 1.14, 0]
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    for (let k = 1; k <= 4; k++) m.ball(0.13 - k * 0.012, GREENS[(i + k) % 3], top[0] + Math.cos(a) * k * 0.11, top[1] + 0.06 - k * k * 0.018, Math.sin(a) * k * 0.11, 1.3, 0.35, 0.8)
  }
  for (const u of [-0.06, 0.06]) m.ball(0.055, '#7a4a2a', top[0] + u, top[1] - 0.06, 0.04)
  return m
}
catalog['bush'] = () => new Model().shrub(-0.08, 0, 0.19).shrub(0.16, 0.1, 0.13).flowers(0, 0.24, 5, 0.3)

// ---- Small decorations that replace the plain ones ----
catalog['planter'] = () => new Model().box(0.52, 0.18, 0.3, '#b5734a').box(0.57, 0.04, 0.35, '#c98a5c', 0, 0.17).shrub(-0.13, 0, 0.1, 0.16).shrub(0.12, 0, 0.1, 0.16).ball(0.04, '#ff5f8f', -0.05, 0.36, 0.08).ball(0.04, '#ffd23f', 0.14, 0.34, 0.09).ball(0.04, '#ffffff', -0.19, 0.32, 0.07)
catalog['stone-path'] = () => {
  const m = new Model()
  for (let i = 0; i < 9; i++) m.cyl(0.13 + (i % 3) * 0.012, 0.025, ['#d9d3c4', '#c9c2b2', '#e3ddcd'][i % 3], ((i % 3) - 1) * 0.3, 0, (Math.floor(i / 3) - 1) * 0.3, 8)
  return m
}
catalog['picket-fence'] = () => {
  const m = new Model()
  for (let i = 0; i <= 18; i++) {
    const z = -0.9 + i * 0.1
    m.box(0.035, 0.24, 0.05, WHITE, 0, 0, z).cone(0.033, 0.05, WHITE, 0, 0.24, z, 4, Math.PI / 4)
  }
  return m.box(0.02, 0.03, 1.85, WHITE, 0, 0.07).box(0.02, 0.03, 1.85, WHITE, 0, 0.17)
}
catalog['stone-pile'] = () => new Model().leaf(0.16, '#a8a49a', -0.08, 0.1, 0, 0.75).leaf(0.11, '#bdb9ae', 0.16, 0.07, 0.08, 0.8).leaf(0.08, '#96928a', 0.02, 0.06, 0.18)
catalog['boulders'] = () => new Model().leaf(0.28, '#a8a49a', -0.06, 0.18, -0.04, 0.8).leaf(0.19, '#bdb9ae', 0.24, 0.12, 0.12, 0.85).leaf(0.11, '#96928a', -0.25, 0.07, 0.2).shrub(0.15, -0.25, 0.09)
catalog['log-pile'] = () => {
  const m = new Model()
  for (const [x, y] of [[-0.18, 0.09], [0, 0.09], [0.18, 0.09], [-0.09, 0.24], [0.09, 0.24], [0, 0.39]]) {
    m.add(new THREE.CylinderGeometry(0.085, 0.085, 0.55, 12), '#8a5a34', x, y, 0, 0, 0, Math.PI / 2)
    for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.062, 0.062, 0.01, 12), '#e3bd86', x, y, s * 0.278, 0, 0, Math.PI / 2)
  }
  return m
}
catalog['stone-column'] = () => {
  const m = new Model()
  m.box(0.34, 0.07, 0.34, STONE).box(0.27, 0.05, 0.27, WHITE, 0, 0.07).cyl(0.09, 0.72, '#ece6d6', 0, 0.12, 0, 12, 0.075)
  return m.box(0.24, 0.05, 0.24, WHITE, 0, 0.84).ball(0.09, GOLD, 0, 0.96, 0).flowers(0, 0.24, 6, 0.3)
}
catalog['obelisk'] = () => new Model().box(0.42, 0.08, 0.42, STONE).box(0.3, 0.09, 0.3, WHITE, 0, 0.08).cyl(0.12, 0.95, '#d9d3c4', 0, 0.17, 0, 4, 0.075).cone(0.105, 0.17, GOLD, 0, 1.12, 0, 4)
Object.assign(catalog, catalog2)

import { dress } from './decor.js'
dress(catalog)
