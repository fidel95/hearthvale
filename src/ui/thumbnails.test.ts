import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { BUILDING_TYPES, BUILDINGS_BY_ID } from '../game/buildings'
import { tileToWorld } from '../game/grid'
import { pictureOf, ROAD_PICTURE_TILES } from './thumbnails'

// The build menu's pictures for what has no model of its own: the roads, the
// Stone Path and the Dock (thumbnails.ts). Tests can't draw (no graphics
// card), so they check what the picture's scene holds. The model files
// can't be fetched here either: buildings use their stand-in shapes, and the
// avenue goes without its lamps, as it would in town if they failed to load.

// Every color painted in a picture (its meshes' material colors, as hex).
function colorsIn(object: THREE.Object3D): Set<string> {
  const colors = new Set<string>()
  object.traverse((o) => {
    if (o instanceof THREE.Mesh) colors.add((o.material as THREE.MeshStandardMaterial).color.getHexString())
  })
  return colors
}

const ROADS = BUILDING_TYPES.filter((t) => t.category === 'road')

describe('build menu pictures', () => {
  // (The models' loader complains about the files it can't fetch here.)
  vi.spyOn(console, 'warn').mockImplementation(() => {})

  it('draws every road as a short straight stretch, each in its own look', async () => {
    expect(ROADS.map((t) => t.id)).toEqual(['road', 'dirt-road', 'cobble-street', 'avenue', 'highway'])
    const looks: string[] = []
    for (const type of ROADS) {
      const picture = await pictureOf(type)
      const box = new THREE.Box3().setFromObject(picture)
      const size = box.getSize(new THREE.Vector3())
      // Three tiles along x, one across.
      expect(size.x, type.id).toBeCloseTo(3, 1)
      expect(size.z, type.id).toBeLessThanOrEqual(1.01)
      // More than a plain square: markings, ruts, joints, curbs or rails too.
      const colors = colorsIn(picture)
      expect(colors.size, type.id).toBeGreaterThan(2)
      looks.push([...colors].sort().join(' '))
    }
    // No two roads look the same.
    expect(new Set(looks).size).toBe(ROADS.length)
  })

  it('puts the middle tile where the town shows its lamps', async () => {
    const [, middle] = ROAD_PICTURE_TILES
    // RoadView: a street lamp every third tile, a lantern every other, a
    // highway gantry where x + z is 4 more than a multiple of 8.
    expect((middle.x + middle.z) % 3).toBe(0)
    expect((middle.x + middle.z) % 2).toBe(0)
    expect((middle.x + middle.z) % 8).toBe(4)
    // The road's lamp and the cobbled street's lantern glow in their own colors.
    expect(colorsIn(await pictureOf(BUILDINGS_BY_ID.get('road')!)).has('fff1c4')).toBe(true)
    expect(colorsIn(await pictureOf(BUILDINGS_BY_ID.get('cobble-street')!)).has('ffd89a')).toBe(true)
    // The highway's gantry of green signs.
    expect(colorsIn(await pictureOf(BUILDINGS_BY_ID.get('highway')!)).has('2f8f4e')).toBe(true)
    // In a row along x, side by side.
    const xs = ROAD_PICTURE_TILES.map((t) => tileToWorld(t).x)
    expect(xs[1] - xs[0]).toBe(1)
    expect(xs[2] - xs[1]).toBe(1)
  })

  it('draws the Stone Path as three of its tiles in a row', async () => {
    const picture = await pictureOf(BUILDINGS_BY_ID.get('stone-path')!)
    expect(picture.children.map((c) => c.position.x)).toEqual([-1, 0, 1])
  })

  it('shows the Dock with its crane, containers and the sea alongside', async () => {
    const dock = BUILDINGS_BY_ID.get('dock')!
    const picture = await pictureOf(dock)
    picture.updateMatrixWorld(true)
    const colors = colorsIn(picture)
    expect(colors.has('e8b33a')).toBe(true) // the crane's yellow
    // Seven containers, all showing: three going out, four coming in.
    // (In town they're hidden until there's cargo.)
    let containers = 0
    picture.traverse((o) => o.userData.kind && o.visible && containers++)
    expect(containers).toBe(7)
    // The sea lies along the seaward edge, beyond the quay (x past half its width).
    let sea: THREE.Box3 | null = null
    picture.traverse((o) => {
      if (o instanceof THREE.Mesh && (o.material as THREE.MeshStandardMaterial).color.getHexString() === '38b6e0') sea = new THREE.Box3().setFromObject(o)
    })
    expect(sea).not.toBeNull()
    expect(sea!.min.x).toBeGreaterThanOrEqual(dock.size.x / 2 - 1e-6)
  })

  it('leaves every other building as the town draws it', async () => {
    const bench = await pictureOf(BUILDINGS_BY_ID.get('bench')!)
    expect(bench.children.length).toBeGreaterThan(0)
    expect(bench.position.x).toBe(0)
  })
})
