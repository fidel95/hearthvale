import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { loadModelFile } from '../tests/modelFiles'
import { CARTOON_PAINTS, repaint } from './cartoonPaints'
import { unpackVertices } from './modelLoading'

describe('home colors', () => {
  it('finds the walls and roof of every home to repaint', async () => {
    for (const [id, own] of Object.entries(CARTOON_PAINTS)) {
      const { scene } = await loadModelFile(`/public/models/cartoon/${id}.glb`)
      unpackVertices(scene)
      for (const old of [own.wall, own.roof]) {
        if (!old) continue
        let changed = 0
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh) changed += repaint(o.geometry.clone(), [[old, '#ff00ff']])
        })
        expect(changed, `${id} ${old}`).toBeGreaterThan(3)
      }
    }
  })
})
