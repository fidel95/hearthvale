import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MODEL_PATHS, loadModelFile } from '../tests/modelFiles'
import { GROWING_SHOPS, cartoonFile } from './cartoonModels'
import { unpackVertices } from './modelLoading'

// How tall a model file stands.
async function height(file: string) {
  const path = MODEL_PATHS.find((p) => p.endsWith(`/cartoon/${file}.glb`)) ?? `missing: ${file}`
  const { scene } = await loadModelFile(path)
  unpackVertices(scene)
  scene.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(scene).max.y
}

describe('cartoon shops', () => {
  it('grow taller with each upgrade', async () => {
    for (const id of GROWING_SHOPS) {
      const [one, two, three] = await Promise.all([1, 2, 3].map((level) => height(cartoonFile(id, level))))
      expect(two, id).toBeGreaterThan(one + 0.2)
      expect(three, id).toBeGreaterThan(two + 0.2)
    }
  })
})
