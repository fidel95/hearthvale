import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { CHIMNEY_TOPS } from './chimneys'
import { tractorWheel, type TractorWheel } from './farmModels'
import { isPacked, mergeByMaterial, unpackVertices } from './modelLoading'
import { meshParts } from './models'
import { bakeModel } from './occlusion'
import { cornersOf, glbJson, loadModelFile, MODEL_PATHS, modelBytes, trianglesOf } from '../tests/modelFiles'

// Model files packed small for the download (scripts/compress-models.mjs),
// and unpacked by the game as they load (unpackVertices, modelLoading.ts).
// Every piece of code that reads a model's numbers (corner shading,
// chimneys, fitting to the lot, merging, mesh parts, the tractor's wheels,
// people's poses) is run here on the real, packed files. Numbers marked
// "before packing" were measured from the files before they were packed.

const file = (name: string) => `/public/models/${name}.glb`

// The kits' shared pictures (each folder's Textures/), read only when asked
// for, as "data: URLs" like the models (src/tests/modelFiles.ts).
const PICTURES = import.meta.glob<string>('/public/models/*/Textures/*.png', { query: '?url&inline', import: 'default' })

// A model file, loaded and unpacked as the game does.
async function unpacked(name: string) {
  const gltf = await loadModelFile(file(name))
  unpackVertices(gltf.scene)
  return gltf
}

// The lists of numbers in a model that are still packed (bone numbers aside).
function packedLists(model: THREE.Object3D): string[] {
  const found: string[] = []
  model.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    for (const [name, list] of Object.entries(mesh.geometry.attributes)) if (name !== 'skinIndex' && isPacked(list)) found.push(`${mesh.name} ${name}`)
  })
  return found
}

describe('the model files', () => {
  it('are all packed (run `npm run compress-models` after adding one)', async () => {
    expect(MODEL_PATHS.length).toBeGreaterThan(150)
    for (const path of MODEL_PATHS) {
      const { extensionsRequired = [] } = glbJson(await modelBytes(path))
      expect(extensionsRequired, path).toEqual(expect.arrayContaining(['EXT_meshopt_compression', 'KHR_mesh_quantization']))
    }
  }, 30000) // (300 files to read)

  it("keep a kit's shared palette as its own file, not a copy inside every model", async () => {
    // The folders with a Textures/ folder: Kenney's kits and our own models,
    // each kit painted from one picture there.
    const pictureFiles = Object.keys(PICTURES)
    const kits = new Set(pictureFiles.map((p) => p.split('/')[3]))
    expect(kits).toContain('hearthvale')
    let pictures = 0
    for (const path of MODEL_PATHS.filter((p) => kits.has(p.split('/')[3]))) {
      const folder = path.slice(0, path.lastIndexOf('/') + 1)
      for (const image of glbJson(await modelBytes(path)).images ?? []) {
        // A link to a picture file in the same folder, which is there.
        expect(pictureFiles, path).toContain(folder + image.uri)
        expect(image.bufferView, path).toBeUndefined()
        pictures++
      }
    }
    expect(pictures).toBeGreaterThan(70) // (the cartoon trees, boats and trains need none)
  })

  it('our own models all link to one palette, a 512 × 512 picture', async () => {
    // Blender saves it (palette_image in assets-src/blender/hv.py), and the
    // packing turns each model's copy into a link (compress-models.mjs).
    // (The semi trucks are cartoon models now, painted per corner: assets-src/cartoon/heavy.js.)
    const ours = MODEL_PATHS.filter((p) => p.startsWith('/public/models/hearthvale/') && !p.includes('/semi.') && !p.includes('/oil-refinery.'))
    expect(ours.length).toBeGreaterThan(30)
    for (const path of ours) expect(glbJson(await modelBytes(path)).images, path).toEqual([{ name: 'palette', uri: 'Textures/palette.png' }])
    // A PNG file starts with 8 fixed bytes, then its header (IHDR) gives the
    // width and the height, 4 bytes each, from byte 16.
    const dataUrl = await PICTURES['/public/models/hearthvale/Textures/palette.png']()
    const png = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0))
    expect([...png.subarray(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG')
    const header = new DataView(png.buffer)
    expect([header.getUint32(16), header.getUint32(20)]).toEqual([512, 512])
  })

  it('all load, and unpack into plain, finite numbers', async () => {
    for (const path of MODEL_PATHS) {
      const { scene } = await loadModelFile(path)
      unpackVertices(scene)
      expect(packedLists(scene), path).toEqual([])
      const box = new THREE.Box3().setFromObject(scene)
      expect(box.isEmpty(), path).toBe(false)
      expect(Number.isFinite(box.min.x + box.min.y + box.min.z + box.max.x + box.max.y + box.max.z), path).toBe(true)
    }
  })
})

describe('unpacking (unpackVertices)', () => {
  it('turns every packed list back into plain decimals, without moving a corner', async () => {
    // One of each kind: a Kenney house, a car whose body carries another part
    // (packing gives its shape a node of its own), our own model (its palette
    // inside the file), a tree, a person and an animal (bones), and a
    // Polyfork machine (it came packed).
    for (const name of ['suburban/building-type-g', 'cars/police', 'hearthvale/school', 'nature/tree_oak', 'people/character-female-a', 'animals/Cow', 'polyfork/backhoe-loader']) {
      const { scene } = await loadModelFile(file(name))
      const before = cornersOf(scene)
      expect(packedLists(scene).length, name).toBeGreaterThan(0)
      unpackVertices(scene)
      expect(packedLists(scene), name).toEqual([])
      const after = cornersOf(scene)
      expect(after.length, name).toBe(before.length)
      // As close as a 4-byte decimal can hold them.
      expect(Math.max(...after.map((p, i) => p.distanceTo(before[i]))), name).toBeLessThan(1e-5)
    }
  })

  it('shows why: packed corners moved in place wrap round, plain ones move', async () => {
    const { scene } = await loadModelFile(file('cars/sedan'))
    const body = scene.getObjectByName('body') as THREE.Mesh
    const shift = new THREE.Matrix4().makeTranslation(1.5, 0, 0)
    const was = body.geometry.getAttribute('position')
    // Packed, a corner can only be from −1 to 1. Moved 1.5 along, most of
    // them go past 1 and come back round from −1, like an odometer.
    const packed = body.geometry.clone().applyMatrix4(shift).getAttribute('position')
    let wrong = 0
    for (let i = 0; i < was.count; i++) if (Math.abs(packed.getX(i) - (was.getX(i) + 1.5)) > 0.01) wrong++
    expect(wrong).toBeGreaterThan(was.count / 2)
    // Unpacked, every one lands where it should.
    unpackVertices(scene)
    const plain = body.geometry.clone().applyMatrix4(shift).getAttribute('position')
    for (let i = 0; i < was.count; i++) expect(plain.getX(i)).toBeCloseTo(was.getX(i) + 1.5, 5)
  })

  it('keeps bone numbers whole, so people stand as tall as before packing', async () => {
    // characters.ts sizes people by how tall they stand in their idle pose,
    // which only comes out right if every corner still follows its bones.
    for (const [name, height] of [
      ['people/character-female-a', 0.8277],
      ['people/character-male-c', 0.7928],
    ] as const) {
      const { scene, animations } = await unpacked(name)
      const skinned: THREE.SkinnedMesh[] = []
      scene.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && skinned.push(o as THREE.SkinnedMesh))
      expect(skinned.length, name).toBeGreaterThan(0)
      for (const mesh of skinned) expect(mesh.geometry.getAttribute('skinIndex').array, name).not.toBeInstanceOf(Float32Array)
      const mixer = new THREE.AnimationMixer(scene)
      mixer.clipAction(THREE.AnimationClip.findByName(animations, 'idle')!).play()
      mixer.update(0)
      scene.updateMatrixWorld(true)
      for (const mesh of skinned) mesh.skeleton.update()
      const box = new THREE.Box3().setFromObject(scene, true)
      expect(box.max.y - box.min.y, name).toBeCloseTo(height, 3)
    }
  })
})

describe('code that reads models, on the packed files', () => {
  it('corner shading: the same from packed or unpacked numbers, and darker in the corners', async () => {
    const packed = (await loadModelFile(file('suburban/building-type-g'))).scene
    const plain = (await unpacked('suburban/building-type-g')).scene
    bakeModel(packed)
    bakeModel(plain)
    // Each corner's shade (occlusion.ts puts it in the vertex colors).
    const shades = (model: THREE.Object3D) => {
      const found: number[] = []
      model.traverse((o) => {
        const color = (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.getAttribute('color')
        if (color) for (let i = 0; i < color.count; i++) found.push(color.getX(i))
      })
      return found
    }
    const a = shades(packed)
    const b = shades(plain)
    expect(a.length).toBeGreaterThan(500)
    expect(b).toHaveLength(a.length)
    // The same, but for a ray that just grazes an edge: the slightest change
    // in a number (a 4-byte decimal holds about 7 digits) can tip it either
    // way, and that corner comes out a ray's worth lighter or darker. So:
    // nearly every corner the same, and hardly any difference on average.
    const differences = a.map((s, i) => Math.abs(s - b[i]))
    expect(differences.filter((d) => d > 0.01).length).toBeLessThan(a.length * 0.03)
    expect(differences.reduce((sum, d) => sum + d, 0) / a.length).toBeLessThan(0.002)
    // Tucked-in corners shaded, open walls and roofs left bright.
    expect(Math.min(...b)).toBeLessThan(0.75)
    expect(Math.max(...b)).toBeGreaterThan(0.95)
  })

  it('chimneys: every chimney top is on top of its chimney', async () => {
    for (const [key, tops] of Object.entries(CHIMNEY_TOPS)) {
      const corners = cornersOf((await unpacked(key)).scene)
      for (const top of tops) {
        // The model's corners inside the chimney's width, seen from above:
        // the highest of them is its top.
        const column = corners.filter((p) => Math.abs(p.x - top.x) <= top.width / 2 + 0.005 && Math.abs(p.z - top.z) <= top.width / 2 + 0.005)
        expect(column.length, key).toBeGreaterThan(0)
        expect(Math.max(...column.map((p) => p.y)), key).toBeCloseTo(top.y, 2)
      }
    }
  })

  it('fitting to the lot: models measure as they did before packing', async () => {
    // Each model's box (lowest corner, highest corner), before packing.
    const BEFORE: Record<string, [number[], number[]]> = {
      'suburban/building-type-g': [[-0.725, 0, -0.589], [0.725, 0.7682, 0.589]], // the Cottage
      'commercial/building-l': [[-0.685, 0, -0.701], [0.685, 2.27, 0.701]], // the Apartment Block
      'industrial/building-f': [[-1.3482, 0, -0.386], [0.4418, 1.925, 0.894]], // the Power Plant
      'hearthvale/school': [[-1.4, 0, -0.925], [1.4, 1.71, 0.925]],
      'cars/police': [[-0.75, 0, -1.55], [0.75, 1.3, 1.55]],
    }
    for (const [name, [min, max]] of Object.entries(BEFORE)) {
      const box = new THREE.Box3().setFromObject((await unpacked(name)).scene)
      box.min.toArray().forEach((v, i) => expect(v, name).toBeCloseTo(min[i], 3))
      box.max.toArray().forEach((v, i) => expect(v, name).toBeCloseTo(max[i], 3))
    }
  })

  it('merging: every car squashes into one mesh per material, the same shape', async () => {
    // console.error is how three.js says a merge failed (parts too different).
    const failed = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const cars = MODEL_PATHS.filter((p) => p.startsWith('/public/models/cars/'))
      expect(cars.length).toBeGreaterThan(10)
      for (const path of cars) {
        const { scene } = await loadModelFile(path)
        unpackVertices(scene)
        const box = new THREE.Box3().setFromObject(scene)
        const triangles = trianglesOf(scene)
        const materials = new Set<THREE.Material>()
        scene.traverse((o) => (o as THREE.Mesh).isMesh && materials.add((o as THREE.Mesh).material as THREE.Material))
        const merged = mergeByMaterial(scene)
        expect(merged, path).not.toBe(scene)
        expect(merged.children, path).toHaveLength(materials.size)
        expect(trianglesOf(merged), path).toBe(triangles)
        const after = new THREE.Box3().setFromObject(merged)
        expect(after.min.distanceTo(box.min) + after.max.distanceTo(box.max), path).toBeLessThan(1e-5)
      }
      expect(failed).not.toHaveBeenCalled()
    } finally {
      failed.mockRestore()
    }
  })

  it("mesh parts: the avenue lamp's parts come out in the lamp's own coordinates", async () => {
    // RoadView draws every avenue lamp from these, many copies at once.
    const { scene } = await unpacked('roads/lamps')
    const lamp = scene.getObjectByName('light_curvedDouble')!
    const parts = meshParts(scene, 'light_curvedDouble')!
    expect(parts).toHaveLength(3)
    const got = new THREE.Box3()
    for (const { geometry } of parts) got.union(new THREE.Box3().setFromBufferAttribute(geometry.getAttribute('position') as THREE.BufferAttribute))
    // The lamp's corners in the model, brought back to the lamp's coordinates.
    const toLamp = lamp.matrixWorld.clone().invert()
    const expected = new THREE.Box3().setFromPoints(cornersOf(lamp).map((p) => p.applyMatrix4(toLamp)))
    expect(got.min.distanceTo(expected.min) + got.max.distanceTo(expected.max)).toBeLessThan(1e-5)
    expect(meshParts(scene, 'no-such-part')).toBeNull()
  })

  it("the tractor's wheels: found, as big as before packing, and turning about their axles", async () => {
    // As makeTractor builds it: the kit's model, scaled and turned a quarter.
    const { scene } = await unpacked('cars/tractor-shovel')
    scene.scale.setScalar(0.24)
    scene.rotation.y = Math.PI / 2
    const tractor = new THREE.Group().add(scene)
    const wheels: TractorWheel[] = []
    scene.traverse((o) => o.name.startsWith('wheel') && (o as THREE.Mesh).isMesh && wheels.push(tractorWheel(o as THREE.Mesh, tractor)))
    expect(wheels).toHaveLength(4)
    for (const w of wheels) {
      // Before packing: the back wheels 0.875 across, the front ones 0.539.
      expect(w.radius, w.object.name).toBeCloseTo(((w.object.name.includes('back') ? 0.8752 : 0.5386) / 2) * 0.24, 3)
      // Packing moved each wheel's turning point to the middle of its shape:
      // still on the axle, so a turning wheel stays where it is.
      tractor.updateMatrixWorld(true)
      const before = new THREE.Box3().setFromObject(w.object).getCenter(new THREE.Vector3())
      w.object.rotation[w.axis] += 1
      tractor.updateMatrixWorld(true)
      const after = new THREE.Box3().setFromObject(w.object).getCenter(new THREE.Vector3())
      expect(after.distanceTo(before), w.object.name).toBeLessThan(0.001)
    }
  })
})
