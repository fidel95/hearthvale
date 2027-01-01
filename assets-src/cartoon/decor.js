// Finishing touches for the decorations, so they look as rich as the
// buildings: a planted base with a stone curb and flowers, and on the trees,
// sunny highlights.
import * as THREE from 'three'
import { Model, STONE, GREENS } from './kit.js'

const BLOOMS = ['#ff5f8f', '#ffd23f', '#ffffff', '#b06be0', '#ff8a3d']
const TREES = ['oak-tree', 'leafy-tree', 'round-tree', 'autumn-oak', 'golden-birch', 'pine-tree', 'tall-pine', 'palm-tree']
// Decorations that stand on a base (fences, paths, hedges and beds sit flat).
const BASED = [...TREES, 'bush', 'stone-pile', 'boulders', 'log-pile', 'stone-column', 'obelisk', 'planter', 'lamp-post', 'statue', 'founders-statue', 'golden-obelisk',
  'blossom-arch', 'light-arch', 'grand-arch', 'anchor', 'rowboat', 'lobster-pots', 'net-rack', 'ice-cream-cart', 'festive-fir', 'snowman', 'gift-pile']
const WINTER = ['festive-fir', 'snowman', 'gift-pile', 'light-arch']
const PAVED = ['stone-column', 'obelisk', 'lamp-post', 'statue', 'founders-statue', 'golden-obelisk', 'grand-arch', 'anchor', 'ice-cream-cart']

// A slab with rounded corners.
function slab(m, w, d, h, color) {
  const r = 0.14, s = new THREE.Shape(), x = w / 2, y = d / 2
  s.moveTo(-x + r, -y)
  s.lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r)
  s.lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y)
  s.lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r)
  s.lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y)
  m.add(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2), color)
}

export function dress(catalog) {
  for (const id of BASED) {
    const make = catalog[id]
    if (!make) continue
    catalog[id] = () => {
      const m = make()
      const box = new THREE.Box3()
      for (const g of m.paint) { g.computeBoundingBox(); box.union(g.boundingBox) }
      // As wide as the thing, within its lot (the arches take two tiles).
      const fit = (v) => Math.min(Math.max(v + 0.14, 0.72), v > 1 ? 1.9 : 0.88)
      const w = fit(2 * Math.max(-box.min.x, box.max.x)), d = fit(2 * Math.max(-box.min.z, box.max.z))
      const top = WINTER.includes(id) ? '#f4f8ff' : PAVED.includes(id) ? '#e8e0cc' : '#93c96a'
      for (const g of m.paint) g.translate(0, 0.03, 0)
      for (const g of m.glass) g.translate(0, 0.03, 0)
      slab(m, w, d, 0.035, STONE)
      slab(m, w - 0.08, d - 0.08, 0.043, top)
      // Clumps of flowers and leaves in the corners.
      let i = id.length
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = sx * (w / 2 - 0.11), z = sz * (d / 2 - 0.11)
        m.foliage(0.055, GREENS[i % 3], x, 0.065, z, 0.8).foliage(0.038, GREENS[(i + 1) % 3], x - sx * 0.06, 0.055, z, 0.8)
        for (const [u, v] of [[-0.025, 0.02], [0.028, 0.012], [0, -0.03]]) m.ball(0.022, BLOOMS[i % 5], x + u, 0.11, z + v)
        i++
      }
      if (TREES.includes(id) && !id.includes('pine') && id !== 'palm-tree') {
        // Sunlit leaves on top, a shade lighter.
        const crown = box.max.y + 0.03, light = id === 'autumn-oak' ? '#ffb84d' : id === 'golden-birch' ? '#ffe66d' : '#b4dd7a'
        for (const [u, y, v, r] of [[-0.09, -0.09, 0.1, 0.1], [0.11, -0.13, 0.08, 0.085], [0, -0.06, -0.04, 0.09]]) m.foliage(r, light, u, crown + y, v, 0.75)
      }
      return m
    }
  }
  // The flat ones: flowers and leaves tucked in along them.
  const tuft = (m, x, z, k) => {
    m.foliage(0.06, GREENS[k % 3], x, 0.05, z, 0.85).foliage(0.04, GREENS[(k + 1) % 3], x + 0.05, 0.035, z + 0.02, 0.85)
    for (const [u, v] of [[-0.02, 0.03], [0.03, 0.02], [0.005, -0.025]]) m.ball(0.023, BLOOMS[k % 5], x + u, 0.1, z + v)
  }
  const flat = {
    'picket-fence': (m) => [-0.75, -0.25, 0.25, 0.75].forEach((z, k) => tuft(m, 0.08, z, k)),
    hedge: (m) => { for (let i = 0; i < 8; i++) m.ball(0.028, BLOOMS[i % 5], -0.36 + i * 0.103, 0.27 + (i % 2) * 0.04, 0.11) },
    bench: (m) => [[-0.31, -0.1], [0.31, -0.1]].forEach(([x, z], k) => m.shrub(x, z, 0.08).ball(0.025, BLOOMS[k], x, 0.15, z + 0.06)),
    'stone-path': (m) => [[-0.15, -0.15], [0.15, 0.15], [-0.42, 0.15], [0.42, -0.15]].forEach(([x, z], k) => tuft(m, x, z, k)),
  }
  for (const [id, add] of Object.entries(flat)) {
    const make = catalog[id]
    catalog[id] = () => { const m = make(); add(m); return m }
  }
  return catalog
}
