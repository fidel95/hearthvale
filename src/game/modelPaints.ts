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
  'forest/rocks-low': { swatches: [swatch(1, 3, STONE_GREY)] },
  'forest/stones': { swatches: [swatch(15, 3, STONE_GREY)] },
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
