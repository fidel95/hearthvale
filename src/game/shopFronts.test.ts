import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { loadModelFile } from '../tests/modelFiles'
import { BUILDING_TYPES, BUILDINGS_BY_ID } from './buildings'
import { Kit } from './kit'
import { unpackVertices } from './modelLoading'
import { fitToFootprint } from './models'
import { drawFront, PRODUCTS, SHED_SIGNS, SHOP_FRONTS, SIGN_HEIGHT, type RoofSign } from './shopFronts'

// The shops' awnings and roof signs, and the sheds' signs (shopFronts.ts).

// Computers round numbers a tiny bit: a shape on the ground can come out at a
// height of -0.0000000007. Close enough to 0.
const ROUNDING = 1e-6

// A building's front, built as the game builds it.
function front(id: string): THREE.Group {
  const kit = new Kit()
  drawFront(kit, id)
  return kit.build()
}

// Every sign: the shops' and the sheds'.
const SIGNS: [string, RoofSign][] = [...Object.entries(SHOP_FRONTS), ...Object.entries(SHED_SIGNS)]

// A building's model from its file, fitted to its lot (and turned to face +z) as the game shows it.
async function fittedModel(id: string): Promise<THREE.Object3D> {
  const type = BUILDINGS_BY_ID.get(id)!
  const gltf = await loadModelFile(`/public${type.model}`)
  unpackVertices(gltf.scene)
  const model = fitToFootprint(gltf.scene, type)
  model.updateMatrixWorld(true)
  return model
}

// Where a ray from `from` going `toward` first meets the model, if it does.
function firstHit(model: THREE.Object3D, from: THREE.Vector3, toward: THREE.Vector3): THREE.Vector3 | undefined {
  const ray = new THREE.Raycaster(from, toward)
  return ray.intersectObject(model, true)[0]?.point
}

describe('shop fronts', () => {
  it('every shop has one, and no other building', () => {
    const shops = BUILDING_TYPES.filter((t) => t.category === 'business' && t.model?.includes('/commercial/')).map((t) => t.id)
    expect(shops).toHaveLength(10)
    expect(Object.keys(SHOP_FRONTS).sort()).toEqual(shops.sort())
  })

  it('gives the three look-alike sheds a sign each, and turns none of them round', () => {
    expect(Object.keys(SHED_SIGNS).sort()).toEqual(['furniture-workshop', 'recycling-center', 'warehouse'])
    for (const id of Object.keys(SHED_SIGNS)) {
      expect(BUILDINGS_BY_ID.get(id)!.model, id).toMatch(/\/industrial\//)
      expect(SHOP_FRONTS[id], id).toBeUndefined() // (only shops are turned half round)
    }
    // Each shows something different, and no shop's product.
    const products = Object.values(SHED_SIGNS).map((s) => s.product)
    expect(new Set(products).size).toBe(3)
    for (const product of products) expect(Object.values(SHOP_FRONTS).map((f) => f.product)).not.toContain(product)
  })

  it('is a few meshes at most (paint, the lit sign, the rippling awning edge), and stays on its lot', () => {
    for (const [id] of SIGNS) {
      const model = front(id)
      // (Chimney markers are empty objects, drawn as nothing.)
      const meshes = model.children.filter((c) => c instanceof THREE.Mesh)
      expect(meshes.length, id).toBeGreaterThanOrEqual(1)
      expect(meshes.length, id).toBeLessThanOrEqual(3)
      const box = new THREE.Box3().setFromObject(model)
      const { size } = BUILDINGS_BY_ID.get(id)!
      expect(box.min.y, id).toBeGreaterThan(-ROUNDING)
      expect(Math.max(-box.min.x, box.max.x), id).toBeLessThanOrEqual(size.x / 2)
      expect(Math.max(-box.min.z, box.max.z), id).toBeLessThanOrEqual(size.z / 2)
    }
  })

  it('draws every product inside its square, standing on the board and facing out', () => {
    for (const [name, draw] of Object.entries(PRODUCTS)) {
      const kit = new Kit()
      draw(kit)
      const box = new THREE.Box3().setFromObject(kit.build())
      expect(box.min.x, name).toBeGreaterThanOrEqual(-0.5)
      expect(box.max.x, name).toBeLessThanOrEqual(0.5)
      expect(box.min.y, name).toBeGreaterThan(-ROUNDING)
      expect(box.max.y, name).toBeLessThanOrEqual(1)
      expect(box.min.z, name).toBeGreaterThanOrEqual(-0.01)
      expect(box.max.z, name).toBeLessThanOrEqual(0.4)
    }
  })

  it('fits each sign on its building, its board wider than tall', () => {
    expect(SIGN_HEIGHT).toBeLessThan(1)
    for (const [id, f] of SIGNS) {
      const { size } = BUILDINGS_BY_ID.get(id)!
      expect(Math.abs(f.sign.x) + f.sign.w / 2, id).toBeLessThanOrEqual(size.x / 2)
    }
  })

  // A shop can face any way, so the back of its sign is often what you see.
  it('shows the product on both sides of the sign', () => {
    for (const [id, f] of SIGNS) {
      // Every corner of every triangle in the front, as numbers x, y, z, x, y, z…
      const mesh = front(id).children[0] as THREE.Mesh
      const corners = mesh.geometry.getAttribute('position')
      // How far the sign's shapes come out of its frame, in front and behind.
      // (Only the part above the roof and across the board's width.)
      let out = 0
      let back = 0
      for (let i = 0; i < corners.count; i++) {
        const x = corners.getX(i)
        const y = corners.getY(i)
        const z = corners.getZ(i)
        if (y < f.sign.y + 0.1 || Math.abs(x - f.sign.x) > f.sign.w / 2) continue
        out = Math.max(out, z - f.sign.z)
        back = Math.max(back, f.sign.z - z)
      }
      // The frame itself is only 0.025 each side of its middle, and the
      // boards 0.04: anything past 0.05 is the product standing out.
      expect(out, id).toBeGreaterThan(0.05)
      expect(back, id).toBeGreaterThan(0.05)
    }
  })

  // Checked against the real model files: Kenney's buildings each have their
  // own shape, and the numbers in SHOP_FRONTS were measured on them.
  it('hangs every awning on its wall, sloping out in front of the building', async () => {
    for (const [id, f] of Object.entries(SHOP_FRONTS)) {
      const model = await fittedModel(id)
      for (const a of f.awnings) {
        for (const x of [a.x - a.w / 2 + 0.03, a.x, a.x + a.w / 2 - 0.03]) {
          const where = `${id}: awning at x = ${x.toFixed(2)}`
          // Just under its top edge, looking back at the building from the
          // street: the wall is right where the awning starts.
          const wall = firstHit(model, new THREE.Vector3(x, a.y - 0.03, 5), new THREE.Vector3(0, 0, -1))
          expect(wall, where).toBeDefined()
          expect(Math.abs(wall!.z - a.wall), where).toBeLessThan(0.03)
          // And all the way out, the building stays behind it (the awning
          // doesn't cut into a ledge, a lamp or the model's own canopy).
          for (const t of [0.25, 0.5, 0.75, 1]) {
            const z = a.wall + a.depth * t
            const y = a.y - a.drop * t - 0.012 // just under the awning
            const behind = firstHit(model, new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1))
            expect(behind!.z, `${where}, ${t * 100}% out`).toBeLessThan(z)
          }
        }
      }
    }
  })

  it('stands every sign on its roof, behind the front of the building', async () => {
    for (const [id, f] of SIGNS) {
      const model = await fittedModel(id)
      // Straight down onto each of its feet: the roof's edge is right there.
      for (const side of [-1, 1]) {
        const foot = firstHit(model, new THREE.Vector3(f.sign.x + side * f.sign.w * 0.3, 10, f.sign.z), new THREE.Vector3(0, -1, 0))
        expect(foot, id).toBeDefined()
        expect(Math.abs(foot!.y - f.sign.y), id).toBeLessThan(0.03)
      }
    }
  })
})
