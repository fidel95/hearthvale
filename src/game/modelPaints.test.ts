import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { loadModelFile, MODEL_PATHS } from '../tests/modelFiles'
import { BUILDINGS_BY_ID } from './buildings'
import { PALETTE } from './kit'
import { unpackVertices } from './modelLoading'
import { MODEL_PAINTS, paintModel, PICKET_WHITE, STONE_GREY } from './modelPaints'
import { NATURE_GREENS } from './models'
import { PALETTE_GRIDS, repaintPixels, type Pixels, type SwatchPaint } from './palette'
import { lightWindows, paletteOf } from './windowGlow'

// The colors put right as model files load (modelPaints.ts), and the palette
// repainting they use (palette.ts).

// A model file's key in MODEL_PAINTS: '/public/models/forest/stones.glb' → 'forest/stones'.
const keyOf = (path: string) => path.match(/models\/(.+)\.glb$/)![1]

// How much of a model's surface is painted with what, as shares of its whole
// area (they add up to 1): 'swatch c,r' for the palette swatch a textured
// surface samples (where its triangle's middle points in the picture), or
// 'material name' for a surface painted with a plain color. Area, not
// triangles: walls are big faces with few triangles.
async function paintedAreas(path: string): Promise<Map<string, number>> {
  const gltf = await loadModelFile(path)
  unpackVertices(gltf.scene)
  gltf.scene.updateMatrixWorld(true)
  const areas = new Map<string, number>()
  let total = 0
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const material = mesh.material as THREE.MeshStandardMaterial
    const position = mesh.geometry.getAttribute('position')
    const uv = mesh.geometry.getAttribute('uv')
    const index = mesh.geometry.index!
    for (let t = 0; t < index.count; t += 3) {
      const corners = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]
      a.fromBufferAttribute(position, corners[0]).applyMatrix4(mesh.matrixWorld)
      b.fromBufferAttribute(position, corners[1]).applyMatrix4(mesh.matrixWorld)
      c.fromBufferAttribute(position, corners[2]).applyMatrix4(mesh.matrixWorld)
      // A triangle's area: half the length of the cross product of two sides.
      const area = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2
      let key = `material ${material.name}`
      if (material.map) {
        const u = corners.reduce((sum, i) => sum + uv.getX(i), 0) / 3
        const v = corners.reduce((sum, i) => sum + uv.getY(i), 0) / 3
        key = `swatch ${Math.floor(u * 16)},${Math.floor(v * PALETTE_GRIDS.kenney.rows)}`
      }
      areas.set(key, (areas.get(key) ?? 0) + area)
      total += area
    }
  })
  for (const [key, area] of areas) areas.set(key, area / total)
  return areas
}

// The share of a model's surface its paint repaints in a given color.
async function shareIn(path: string, color: string): Promise<number> {
  const paint = MODEL_PAINTS[keyOf(path)]
  const painted = new Set([
    ...(paint.swatches ?? []).filter((s) => s.color === color).map((s) => `swatch ${s.swatch.column},${s.swatch.row}`),
    ...Object.entries(paint.materials ?? {})
      .filter(([, c]) => c === color)
      .map(([name]) => `material ${name}`),
  ])
  let share = 0
  for (const [key, area] of await paintedAreas(path)) if (painted.has(key)) share += area
  return share
}

describe('model paints', () => {
  it('paints every rock and stone one stone grey', async () => {
    // Every model file of a rock or stones: the Boulders, the Stone Pile, the
    // Stone Path, and the rocks of the countryside (scenery.ts) and the wilds (WildsView.ts).
    // (The cartoon models are painted per corner, not from a kit's picture.)
    const stones = MODEL_PATHS.filter((path) => !path.includes('/cartoon/') && /rock|stone/.test(keyOf(path)))
    expect(stones.map(keyOf).sort()).toEqual(['forest/rocks-low', 'forest/stones', 'nature/rock_largeA', 'suburban/path-stones-short'])
    for (const path of stones) {
      const share = await shareIn(path, STONE_GREY)
      // All of it: except the Nature Kit rock's grassy top, which is green.
      const green = [...(await paintedAreas(path))].filter(([key]) => NATURE_GREENS.has(key.replace('material ', ''))).reduce((sum, [, area]) => sum + area, 0)
      expect(share + green, keyOf(path)).toBeCloseTo(1, 6)
      expect(share, keyOf(path)).toBeGreaterThan(0.8)
    }
    // The buildings made of them.
    expect(BUILDINGS_BY_ID.get('boulders')!.model).toMatch(/forest\/rocks-low\.glb$/)
    expect(BUILDINGS_BY_ID.get('stone-pile')!.model).toMatch(/forest\/stones\.glb$/)
    expect(BUILDINGS_BY_ID.get('stone-path')!.model).toMatch(/suburban\/path-stones-short\.glb$/)
    // And the modelling kit's rocks are the same grey.
    expect(PALETTE.stonedark).toBe(STONE_GREY)
  })

  it('paints the Picket Fence white', async () => {
    const fence = BUILDINGS_BY_ID.get('picket-fence')!.model!
    expect(fence).toMatch(/suburban\/fence-1x2\.glb$/)
    expect(await shareIn('/public/models/suburban/fence-1x2.glb', PICKET_WHITE)).toBeCloseTo(1, 6)
  })

  it('gives each of the three look-alike sheds colors of its own', async () => {
    const sheds = ['warehouse', 'recycling-center', 'furniture-workshop'].map((id) => `/public${BUILDINGS_BY_ID.get(id)!.model}`)
    const colors: string[][] = []
    for (const path of sheds) {
      const paint = MODEL_PAINTS[keyOf(path)]
      expect(paint, path).toBeDefined()
      // Its grays are what's repainted: nearly all of the building (the
      // rest is glass and a few small colored bits, 5% at most).
      let share = 0
      for (const [key, area] of await paintedAreas(path)) {
        if (paint.swatches!.some((s) => key === `swatch ${s.swatch.column},${s.swatch.row}`)) share += area
      }
      expect(share, path).toBeGreaterThan(0.94)
      colors.push(paint.swatches!.map((s) => s.color))
    }
    // No two of them share a color: walls, roofs and band all differ.
    const all = colors.flat()
    expect(new Set(all).size).toBe(all.length)
  })

  it('lights the industrial sheds’ own window swatch at night', async () => {
    // Their glass is a material of its own, all sampling one swatch...
    const path = `/public${BUILDINGS_BY_ID.get('warehouse')!.model}`
    expect(paletteOf(path)).toBe('industrial')
    const gltf = await loadModelFile(path)
    unpackVertices(gltf.scene)
    const glass = new Set<string>()
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || (mesh.material as THREE.Material).name !== 'colormap-specular') return
      const uv = mesh.geometry.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) glass.add(`${Math.floor(uv.getX(i) * 16)},${Math.floor(uv.getY(i) * 4)}`)
    })
    expect([...glass]).toEqual(['9,3'])
    // ...and that's the one the night glow lights (and not the Kenney kits' glass swatch).
    const material = new THREE.MeshStandardMaterial()
    lightWindows(material, 'industrial')
    const mask = (material.emissiveMap as THREE.DataTexture).image.data!
    expect(mask[(3 * 16 + 9) * 4]).toBe(255)
    expect(mask[(1 * 16 + 11) * 4]).toBe(0)
  })

  it('puts a model right once, as it loads, and leaves other models alone', () => {
    // A stand-in for the Nature Kit rock: its stone, and its grassy top.
    const dirt = new THREE.MeshStandardMaterial({ name: 'dirt', color: '#f2be9e', metalness: 1 })
    const grass = new THREE.MeshStandardMaterial({ name: 'grass', color: '#73eddd', metalness: 1 })
    const rock = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), dirt), new THREE.Mesh(new THREE.BoxGeometry(), grass))
    paintModel(rock, '/hearthvale/models/nature/rock_largeA.glb')
    expect(dirt.color.getHexString()).toBe(STONE_GREY.slice(1))
    expect(dirt.metalness).toBe(0) // matte, like the other rocks
    expect(grass.color.getHexString()).toBe('73eddd')
    // A textured model: its picture is repainted once, though two materials use it.
    const picture = new THREE.Texture()
    const walls = new THREE.MeshStandardMaterial({ map: picture })
    const glass = new THREE.MeshStandardMaterial({ map: picture })
    const shed = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), walls), new THREE.Mesh(new THREE.BoxGeometry(), walls), new THREE.Mesh(new THREE.BoxGeometry(), glass))
    const calls: SwatchPaint[][] = []
    const repaint = (_: THREE.Texture, paints: SwatchPaint[]) => (calls.push(paints), new THREE.Texture())
    paintModel(shed, '/hearthvale/models/industrial/building-q.glb', repaint)
    expect(calls).toEqual([MODEL_PAINTS['industrial/building-q'].swatches])
    expect(walls.map).not.toBe(picture)
    expect(glass.map).toBe(walls.map)
    // Anything else is left as it is.
    const tree = new THREE.MeshStandardMaterial({ name: 'dirt', map: picture })
    paintModel(new THREE.Mesh(new THREE.BoxGeometry(), tree), '/hearthvale/models/forest/tree.glb', repaint)
    expect(tree.map).toBe(picture)
    expect(calls).toHaveLength(1)
  })
})

describe('repainting a palette', () => {
  // A small palette like Kenney's: 16 swatches across and 4 down, each 2
  // pixels wide and 4 tall, the top row black. Every other swatch is gray,
  // lighter at its top than its bottom (as Kenney's are), its two halves
  // 40 apart. `colorful` puts colors in the first ten swatches of the top
  // row, as the City Kit Industrial's palette has.
  function palette(colorful = false): Pixels {
    const width = 32
    const height = 16
    const data = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        const top = y % 4 < 2
        const value = y < 4 ? (colorful && x < 20 ? 200 : 0) : top ? 160 : 120
        data.set([value, value, value, 255], i)
      }
    }
    return { data, width, height }
  }
  // The color of a pixel, as [red, green, blue].
  const at = (p: Pixels, x: number, y: number) => [...p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 3)]
  const RED = '#c03020'
  const paint = (shading: boolean): SwatchPaint[] => [{ swatch: { column: 3, row: 2 }, color: RED, shading }]

  it('repaints just its swatch, in one flat color', () => {
    const p = palette()
    repaintPixels(p, paint(false))
    // Swatch (3, 2) is pixels x 6–7, y 8–11: all red now.
    for (let y = 8; y < 12; y++) for (const x of [6, 7]) expect(at(p, x, y)).toEqual([0xc0, 0x30, 0x20])
    // Its neighbors are as they were.
    expect(at(p, 5, 8)).toEqual([160, 160, 160])
    expect(at(p, 8, 11)).toEqual([120, 120, 120])
    expect(at(p, 6, 7)).toEqual([120, 120, 120])
  })

  it('keeps the swatch’s light-to-dark shading when asked', () => {
    const p = palette()
    repaintPixels(p, paint(true))
    // The swatch averaged 140: its top (160) comes out 160/140 as light as
    // the color, its bottom (120) 120/140.
    const [r, g, b] = [0xc0, 0x30, 0x20]
    const near = (pixel: number[], scale: number) => pixel.forEach((v, k) => expect(v).toBeCloseTo([r, g, b][k] * scale, -0.5))
    near(at(p, 6, 8), 160 / 140)
    near(at(p, 6, 11), 120 / 140)
  })

  it('counts rows from the bottom when the picture comes upside down', () => {
    const p = palette()
    // Turn it upside down: the black row ends up at the bottom.
    const flipped = palette()
    for (let y = 0; y < p.height; y++) flipped.data.set(p.data.slice(y * p.width * 4, (y + 1) * p.width * 4), (p.height - 1 - y) * p.width * 4)
    repaintPixels(flipped, paint(false))
    // Swatch (3, 2) counted from the bottom: pixels y 4–7.
    expect(at(flipped, 6, 4)).toEqual([0xc0, 0x30, 0x20])
    expect(at(flipped, 6, 8)).not.toEqual([0xc0, 0x30, 0x20])
  })

  it('isn’t fooled by a top row with colors at its start (the industrial kit’s)', () => {
    const p = palette(true)
    repaintPixels(p, paint(false))
    expect(at(p, 6, 8)).toEqual([0xc0, 0x30, 0x20]) // counted from the top, as it should be
    expect(at(p, 6, 4)).toEqual([160, 160, 160])
  })
})
