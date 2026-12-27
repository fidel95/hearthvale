import * as THREE from 'three'
import { chimneyKey } from './chimneys'
import { repaintSwatches, type SwatchPaint } from './palette'

// ---- Model paints: colors put right as a model file loads
//
// The models come from several kits, and a few of their colors don't sit
// well together in Hearthvale:
// - Rocks. Kenney's Mini Forest boulders are purple-gray, its stones orange,
//   and the Nature Kit's rock is tan. Here every rock is one stone grey: the
//   Boulders, the Stone Pile and the Stone Path you build, and the rocks in
//   the countryside and the wilds.
// - The Picket Fence is brown wood; picket fences are painted white.
// - The Warehouse, the Recycling Center and the Furniture Workshop are
//   Kenney's gray industrial sheds, painted from the same three grays. Each
//   gets colors of its own (its stand-in's colors in buildings.ts), so you
//   can tell them apart at a glance.
//
// A model is put right once, as its file loads (modelLoading.ts), on the
// original that every copy shares: so the scenery, the wilds, the buildings
// and the build menu's pictures all show the same colors.
//
// Kenney's models are painted from a palette picture (palette.ts): these
// repaint swatches of it. The Nature Kit's are painted with plain colors, one
// material each, so for them a material's color is changed instead, and it's
// made matte: those files don't say how metallic a material is, and a glTF
// file that doesn't say counts as fully metal. Metal shows its color only in
// what it reflects, and with nothing to reflect it draws darker than the same
// grey on the other rocks.

// The one stone grey, for every rock. (The modelling kit's rocks and stone
// trim are this grey too: 'stonedark' in kit.ts.)
export const STONE_GREY = '#a39d91'
// A picket fence's paint: a warm white.
export const PICKET_WHITE = '#f8f4e8'

export interface ModelPaint {
  swatches?: SwatchPaint[] // palette swatches to repaint
  materials?: Record<string, string> // material name → its new color
}

// A swatch to repaint (column across, row down), keeping its shading unless told not to.
const swatch = (column: number, row: number, color: string, shading = true): SwatchPaint => ({ swatch: { column, row }, color, shading })

// The industrial sheds' three grays, as swatches of their palette (found by
// measuring how much of each model samples each one: modelPaints.test.ts):
// the pale walls (one flat color, as the homes' walls are), the roofs and
// their edges, and the dark band round the foot of the walls (and the flat
// roofs' decks).
const shed = (walls: string, roofs: string, band: string) => [swatch(15, 2, walls, false), swatch(9, 2, roofs), swatch(11, 2, band)]

// By model file ('kit/name', as in chimneys.ts).
export const MODEL_PAINTS: Record<string, ModelPaint> = {
  // Rocks: the Boulders and the Stone Pile, the rocks out in the land, and
  // the Stone Path's flagstones.
  'forest/rocks-low': { materials: { rock: STONE_GREY } },
  'forest/stones': { materials: { rock: STONE_GREY } },
  'nature/rock_largeA': { materials: { dirt: STONE_GREY } }, // (its grassy top stays green)
  'suburban/path-stones-short': { swatches: [swatch(1, 2, STONE_GREY)] },
  // The Picket Fence: one flat white (a gradient reads as dirt on a fence).
  'suburban/fence-1x2': { swatches: [swatch(9, 2, PICKET_WHITE, false)] },
  // The sheds, each in its stand-in's colors (buildings.ts).
  'industrial/building-q': { swatches: shed('#d6e6f5', '#7d9fc8', '#3a6ea8') }, // Warehouse: blue
  'industrial/building-t': { swatches: shed('#dcefdc', '#7fb38a', '#3f8a55') }, // Recycling Center: green
  'industrial/building-h': { swatches: shed('#f2e2c6', '#b87b4b', '#6e4a2f') }, // Furniture Workshop: wood
}

// Put right a model that's just loaded, if it's one that needs it. Materials
// shared by several of its meshes are repainted once, and so are textures
// shared by several of its materials (the industrial sheds' glass has a
// material of its own, painted from the same picture). `repaint` makes the
// repainted copy of a picture; tests hand in a stand-in, as they run
// without a canvas to paint on.
export function paintModel(model: THREE.Object3D, url: string, repaint = repaintSwatches) {
  if (url.includes('/commercial/')) dressFlatRoofs(model, repaint)
  // Our Blender models: glossy paint, like the cartoon models.
  if (url.includes('/hearthvale/models/hearthvale/')) {
    model.traverse((o) => {
      const material = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
      if (material && 'roughness' in material) material.roughness = 0.38
    })
  }
  const key = chimneyKey(url)
  const paint = key ? MODEL_PAINTS[key] : undefined
  if (!paint) return
  const done = new Set<THREE.Material>()
  const textures = new Map<THREE.Texture, THREE.Texture>()
  model.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (done.has(material)) continue
      done.add(material)
      const m = material as THREE.MeshStandardMaterial
      if (paint.swatches && m.map) {
        let repainted = textures.get(m.map)
        if (!repainted) textures.set(m.map, (repainted = repaint(m.map, paint.swatches)))
        m.map = repainted
      }
      const color = paint.materials?.[m.name]
      if (color) {
        m.color.set(color)
        m.metalness = 0
      }
    }
  })
}

// ---- Flat roofs
//
// The shops and apartments (Kenney's City Kit Commercial) have flat roofs
// painted the same near-black as their dark ground floors: from above, which
// is how the game shows them, each looked like an empty hole in a box. Their
// roof decks are re-pointed at a palette swatch no shop model uses
// (ROOF_DECK_SWATCH) and that swatch is painted light gravel, so the ground
// floors keep their dark shopfronts and the roofs turn pale. Then a few
// things that sit on real flat roofs go on top: air-conditioning units with
// a fan, and a vent pipe.

// The swatch the decks sample (column across, row down), and its new color.
const DECK_SWATCH = { column: 3, row: 2 }
export const ROOF_DECK_SWATCH = { column: 5, row: 2 }
export const ROOF_GRAVEL = '#c8c1b3'
// And the dark swatch itself (shop windows, ground floors, side walls) is
// lifted from near-black to a deep slate blue, so it reads as glass and
// painted wall, not a hole.
export const SHOP_GLASS = '#6f8ea6'
// The palette is 16 swatches across and 4 down.
const COLUMNS = 16
const ROWS = 4

// (Kenney modelled the shop fronts on the far side, -z, and the game turns
// them round: the machinery sits toward +z, the back, clear of the sign.)
// Rooftop machinery, shared by every roof.
const roofProps = {
  unit: new THREE.MeshStandardMaterial({ color: '#d9dde0', roughness: 0.6 }),
  dark: new THREE.MeshStandardMaterial({ color: '#4a4f55', roughness: 0.8 }),
}
const unitBox = new THREE.BoxGeometry(1, 1, 1)
const fanDisc = new THREE.CylinderGeometry(0.5, 0.5, 1, 12)

export function dressFlatRoofs(model: THREE.Object3D, repaint = repaintSwatches) {
  model.updateMatrixWorld(true)
  // The model's height, to tell roof decks from floors and canopies low down.
  const box = new THREE.Box3().setFromObject(model)
  const tall = box.max.y - box.min.y
  // The decks, by height: their area and how far they reach (model space).
  const decks = new Map<string, { area: number; bounds: THREE.Box3 }>()
  const textures = new Map<THREE.Texture, THREE.Texture>()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  model.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const geometry = mesh.geometry
    const position = geometry.getAttribute('position')
    const normal = geometry.getAttribute('normal')
    const uv = geometry.getAttribute('uv')
    const index = geometry.getIndex()
    if (!position || !normal || !uv || !index) return
    let changed = false
    const deckCorners = new Set<number>()
    for (let t = 0; t < index.count; t += 3) {
      const ids = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]
      // A deck: all three corners face straight up and sample the dark swatch...
      const flat = ids.every((i) => normal.getY(i) > 0.9)
      const dark = ids.every((i) => Math.floor(uv.getX(i) * COLUMNS) === DECK_SWATCH.column && Math.floor(uv.getY(i) * ROWS) === DECK_SWATCH.row)
      if (!flat || !dark) continue
      a.fromBufferAttribute(position, ids[0]).applyMatrix4(mesh.matrixWorld)
      // ...high up the building (not a step at its foot).
      if (a.y - box.min.y < tall * 0.4) continue
      b.fromBufferAttribute(position, ids[1]).applyMatrix4(mesh.matrixWorld)
      c.fromBufferAttribute(position, ids[2]).applyMatrix4(mesh.matrixWorld)
      // (Remembered, and moved only after every triangle is checked: corners
      // are shared, and moving one early made its neighbour look like it
      // wasn't a deck, leaving half-painted dark triangles.)
      for (const i of ids) deckCorners.add(i)
      changed = true
      const key = a.y.toFixed(3)
      const deck = decks.get(key) ?? { area: 0, bounds: new THREE.Box3() }
      deck.area += Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2
      deck.bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c)
      decks.set(key, deck)
    }
    for (const i of deckCorners) uv.setXY(i, (ROOF_DECK_SWATCH.column + 0.5) / COLUMNS, (ROOF_DECK_SWATCH.row + 0.5) / ROWS)
    if (changed) uv.needsUpdate = true
    // Every part of the model gets the new palette (not only the parts with a
    // deck: the dark side walls can be in a part of their own).
    const material = mesh.material as THREE.MeshStandardMaterial
    if (material.map) {
      let painted = textures.get(material.map)
      if (!painted)
        textures.set(
          material.map,
          (painted = repaint(material.map, [
            { swatch: ROOF_DECK_SWATCH, color: ROOF_GRAVEL, shading: false },
            { swatch: DECK_SWATCH, color: SHOP_GLASS, shading: false },
          ])),
        )
      material.map = painted
    }
  })
  // The biggest deck gets the machinery.
  const main = [...decks.values()].sort((x, y) => y.area - x.area)[0]
  if (!main) return
  const size = main.bounds.getSize(new THREE.Vector3())
  const middle = main.bounds.getCenter(new THREE.Vector3())
  const s = Math.min(size.x, size.z)
  const y = main.bounds.max.y
  const props = new THREE.Group()
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, py: number, z: number, sx: number, sy: number, sz: number) => {
    const part = new THREE.Mesh(geometry, material)
    part.position.set(middle.x + x * size.x, y + py, middle.z + z * size.z)
    part.scale.set(sx, sy, sz)
    part.castShadow = part.receiveShadow = true
    props.add(part)
  }
  // Two air-conditioning units, each a box with a dark fan on top.
  const u = s * 0.16
  for (const [x, z] of [[-0.2, 0.2], [0.02, 0.2]]) {
    add(unitBox, roofProps.unit, x, u * 0.4, z, u, u * 0.8, u)
    add(fanDisc, roofProps.dark, x, u * 0.8 + 0.002, z, u * 0.7, 0.004, u * 0.7)
  }
  // A vent pipe with a cap.
  add(fanDisc, roofProps.unit, 0.26, s * 0.06, 0.05, s * 0.05, s * 0.12, s * 0.05)
  add(fanDisc, roofProps.dark, 0.26, s * 0.125, 0.05, s * 0.08, s * 0.012, s * 0.08)
  // In the model's own coordinates (the decks were measured in its world).
  props.applyMatrix4(model.matrixWorld.clone().invert())
  model.add(props)
}
