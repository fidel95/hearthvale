import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BUILDINGS_BY_ID } from './buildings'
import type { City } from './City'
import { GRID_SIZE } from './grid'
import { GRID_FULL_ZOOM, GRID_GONE_ZOOM, gridOpacity } from './LandView'
import { MountainView } from './MountainView'
import { EAST_COUNTRY } from './scenery'
import { EAST_RANGE, PEAKS, coastZ, underEastRange } from './terrain'

// What the world looks like at its edges and zoomed far out: the range of
// peaks past the east edge, mountains that only turn see-through when they
// hide something of yours, and the tile grid fading as the view zooms out.

describe('The range past the east edge', () => {
  it('stands wholly past the edge, so no peak covers land you can build on', () => {
    expect(EAST_RANGE.length).toBeGreaterThanOrEqual(4)
    for (const p of EAST_RANGE) expect(p.x - p.radius).toBeGreaterThan(GRID_SIZE + 2)
  })

  it('runs from the north edge down to near the coast, with no wide gap, its feet on dry land', () => {
    const coast = coastZ(GRID_SIZE - 1)
    const zs = EAST_RANGE.map((p) => p.z).sort((a, b) => a - b)
    expect(zs[0]).toBeLessThanOrEqual(0)
    for (let i = 1; i < zs.length; i++) expect(zs[i] - zs[i - 1]).toBeLessThan(12)
    // The southernmost foot comes close to the shore, but none reaches the sea.
    expect(Math.max(...EAST_RANGE.map((p) => p.z + p.radius))).toBeGreaterThan(coast - 7)
    for (const p of EAST_RANGE) expect(p.z + p.radius).toBeLessThan(coast - 1)
  })

  it('reaches into the countryside the scenery fills, so trees grow up to its feet', () => {
    // Every peak's foot is inside the strip that scenery.ts scatters trees on…
    for (const p of EAST_RANGE) expect(p.x - p.radius).toBeLessThan(GRID_SIZE + EAST_COUNTRY)
    // …and the tiles under a peak are known, so no tree grows on its slopes.
    const p = EAST_RANGE[0]
    expect(underEastRange({ x: Math.floor(p.x), z: Math.floor(p.z) })).toBe(true)
    expect(underEastRange({ x: GRID_SIZE, z: Math.floor(p.z) })).toBe(false)
  })
})

describe('Mountains turning see-through', () => {
  // A stand-in for the town: just its buildings (all MountainView asks for).
  const town = (tiles: { x: number; z: number }[]) => {
    const bench = BUILDINGS_BY_ID.get('bench')!
    const buildings = tiles.map((tile, id) => ({ id, type: bench, tile, rotation: 0 }))
    return { all: () => buildings, onChange: () => () => {} } as unknown as City
  }

  // Look, from the usual corner (the camera up and to the south-east), at a
  // spot just behind the Highlands' southernmost peak: the peak stands
  // between the camera and the spot. Returns that peak's opacity.
  const peakOpacityLookingBehind = (tiles: { x: number; z: number }[]) => {
    const scene = new THREE.Scene()
    const view = new MountainView(scene, town(tiles))
    const peak = PEAKS[PEAKS.length - 1]
    const target = new THREE.Vector3(peak.x - 3 - GRID_SIZE / 2, 0, peak.z - 3 - GRID_SIZE / 2)
    const camera = new THREE.OrthographicCamera(-20, 20, 20, -20, -100, 200)
    camera.position.copy(target).add(new THREE.Vector3(30, 30, 30))
    camera.lookAt(target)
    camera.updateMatrixWorld()
    for (let i = 0; i < 60; i++) view.update(camera, target, 0.1)
    const mesh = scene.children[PEAKS.length - 1] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
    return mesh.material.opacity
  }

  it('stays solid when nothing of yours is behind it (no ghost mountains over empty grass)', () => {
    expect(peakOpacityLookingBehind([])).toBe(1)
  })

  it('turns see-through when one of your buildings is behind it', () => {
    const peak = PEAKS[PEAKS.length - 1]
    expect(peakOpacityLookingBehind([{ x: Math.floor(peak.x - 3), z: Math.floor(peak.z - 3) }])).toBeLessThan(0.5)
  })

  it('stays solid for a building that is in front of it, not behind', () => {
    const peak = PEAKS[PEAKS.length - 1]
    expect(peakOpacityLookingBehind([{ x: Math.floor(peak.x + 4), z: Math.floor(peak.z + 4) }])).toBe(1)
  })
})

describe('The tile grid zoomed out', () => {
  it('shows fully at the usual zoom and fades out far away, where its lines would draw stripes', () => {
    expect(gridOpacity(false, 1)).toBeCloseTo(gridOpacity(false, GRID_FULL_ZOOM))
    expect(gridOpacity(false, 1)).toBeGreaterThan(0.2)
    expect(gridOpacity(false, GRID_GONE_ZOOM)).toBe(0)
    expect(gridOpacity(false, 0.6)).toBeGreaterThan(0)
    expect(gridOpacity(false, 0.6)).toBeLessThan(gridOpacity(false, 1))
  })

  it('never fades below half while building, so every tile can still be found', () => {
    expect(gridOpacity(true, GRID_GONE_ZOOM)).toBeCloseTo(gridOpacity(true, 1) / 2)
    expect(gridOpacity(true, 1)).toBeGreaterThan(gridOpacity(false, 1))
  })
})
