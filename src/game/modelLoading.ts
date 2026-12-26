import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { markChimneys } from './chimneys'
import { paintModel } from './modelPaints'
import { bakeModelInBackground, type BakeResult } from './occlusion'

// Loading .glb model files, shared by every module that draws them (models.ts
// and the builders for buildings with moving parts), so none of them has to
// import another just for this.

// A loader for our .glb files. They're all packed small for the download
// (scripts/compress-models.mjs: meshopt compression), so it needs meshopt's
// decoder to read them. Tests make their own (src/tests/modelFiles.ts).
export function createModelLoader(): GLTFLoader {
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  return loader
}
const loader = createModelLoader()

// ---- Unpacking
//
// To make the files small, npm run compress-models rounds a model's numbers
// to whole numbers of 1 or 2 bytes ("quantized": 32767 stands for 1.0,
// 16384 for about 0.5), and shrinks each part into a box from −1 to 1, with a
// scale on its node (its place in the model) that grows it back. The graphics
// card draws that just fine. But code that changes the numbers in place would
// break them: a corner moved past 1 can't be stored, and wraps round to −1,
// like a car's odometer rolling over. Merging a car's parts (loadMergedModel)
// and taking out a tree's parts (loadMeshParts) both move every corner.
//
// So once a model has loaded, its numbers go back to plain decimals (4 bytes
// each, as they were before packing). The download stays small, and the code
// that reads models (corner shading, chimneys, fitting to the lot, merging)
// sees what it always did. The parts keep their nodes' scales, which every
// such reader already takes into account (matrixWorld).
export function unpackVertices(root: THREE.Object3D) {
  // A list shared by two parts is unpacked once, and stays shared.
  const unpacked = new Map<THREE.BufferAttribute | THREE.InterleavedBufferAttribute, THREE.BufferAttribute>()
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    for (const [name, attribute] of Object.entries(mesh.geometry.attributes)) {
      // Which bones move a corner are counted in whole numbers, and stay so.
      if (name === 'skinIndex' || !isPacked(attribute)) continue
      let plain = unpacked.get(attribute)
      if (!plain) {
        plain = plainCopy(attribute)
        unpacked.set(attribute, plain)
      }
      mesh.geometry.setAttribute(name, plain)
    }
    // (Shape keys, morphAttributes, would need the same; no model of ours has any.)
  })
}

// Packed: whole numbers standing for decimals ("normalized"), or several
// lists woven together into one ("interleaved", as meshopt leaves them).
export function isPacked(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): boolean {
  return attribute.normalized || (attribute as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute === true || !(attribute.array instanceof Float32Array)
}

// The same numbers as plain decimals. getComponent does the arithmetic back
// (32767 → 1.0) and finds each number wherever it's woven in.
function plainCopy(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute {
  const size = attribute.itemSize
  const values = new Float32Array(attribute.count * size)
  for (let i = 0; i < attribute.count; i++) for (let c = 0; c < size; c++) values[i * size + c] = attribute.getComponent(i, c)
  return new THREE.BufferAttribute(values, size)
}

// One load per file, however many buildings use it. We store the promise
// (not the result) so two buildings asking at once share a single download.
const modelCache = new Map<string, Promise<THREE.Object3D>>()

// Geometry belonging to a cached model. Every building made from that model
// shares it (clone() copies objects, not geometry), so it must never be
// disposed while the game runs.
const sharedGeometries = new WeakSet<THREE.BufferGeometry>()

export function isSharedGeometry(geometry: THREE.BufferGeometry): boolean {
  return sharedGeometries.has(geometry)
}

// Call when taking a simple-shape thing out of the scene for good: free its
// shapes and materials on the graphics card. A loaded model's are shared by
// every copy, so they're left alone.
export function freeShapes(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || isSharedGeometry(o.geometry)) return
    o.geometry.dispose()
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose()
  })
}

export function loadModel(url: string): Promise<THREE.Object3D> {
  let model = modelCache.get(url)
  if (!model && (url.startsWith(KIT) || url.startsWith(DESIGN))) {
    // Built in code with the modelling kit (kit.ts), the first time it's
    // wanted: one of ours (kitModels.ts), or a design from the Design Studio
    // (designParts.ts builds its parts).
    model = Promise.all([import('./kit'), import('./kitModels'), import('./designParts')]).then(async ([{ Kit }, { KIT_MODELS }, { designBuilder }]) => {
      const build = url.startsWith(KIT) ? KIT_MODELS[url.slice(KIT.length)] : designBuilder(url.slice(DESIGN.length))
      if (!build) throw new Error(`No model called ${url}`)
      const kit = new Kit()
      build(kit)
      const built = kit.build()
      // Soft shade in its corners (occlusion.ts); the kit builds on the ground at 0.
      report(url, await bakeModelInBackground(built, { ground: 0 }))
      return built
    })
    modelCache.set(url, model)
  }
  if (!model) {
    model = loader.loadAsync(url).then(async (gltf) => {
      // Plain numbers again (see Unpacking, above), before anything reads them.
      unpackVertices(gltf.scene)
      // Colors put right, for the few files that need it: the rocks' one
      // stone grey, white pickets, the sheds' own colors (modelPaints.ts).
      paintModel(gltf.scene, url)
      // Soft shade in its corners, worked out once (occlusion.ts).
      report(url, await bakeModelInBackground(gltf.scene))
      gltf.scene.traverse((o) => {
        if (o instanceof THREE.Mesh) sharedGeometries.add(o.geometry)
      })
      // Where its chimneys' smoke comes out, if it has chimneys that smoke (chimneys.ts).
      markChimneys(gltf.scene, url)
      return gltf.scene
    })
    modelCache.set(url, model)
  }
  return model
}

// A model with its animations (the farm animals and the townspeople): loaded
// by the same loader and unpacked the same way, but not shaded in its corners
// like the rest (its corners move as it does). The caller copies it with
// SkeletonUtils.clone, bones and all, so the copies move on their own.
export interface AnimatedModel {
  scene: THREE.Object3D
  animations: THREE.AnimationClip[]
}
const animatedCache = new Map<string, Promise<AnimatedModel>>()
export function loadAnimatedModel(url: string): Promise<AnimatedModel> {
  let model = animatedCache.get(url)
  if (!model) {
    model = loader.loadAsync(url).then((gltf) => {
      unpackVertices(gltf.scene)
      return { scene: gltf.scene, animations: gltf.animations }
    })
    animatedCache.set(url, model)
  }
  return model
}

// A model with its parts squashed together: one mesh per material, in the
// model's own coordinates. Its parts can't move on their own any more (the
// Car Kit's wheels never do), but it's drawn with one draw call per
// material instead of one per part (a car: 1 instead of 5, and as many
// again for its shadow), which adds up for things drawn many times over.
const mergedCache = new Map<string, Promise<THREE.Object3D>>()
export function loadMergedModel(url: string): Promise<THREE.Object3D> {
  let merged = mergedCache.get(url)
  if (!merged) {
    merged = loadModel(url).then(mergeByMaterial)
    mergedCache.set(url, merged)
  }
  return merged
}

// The squashing itself (loadMergedModel): a group with one mesh per
// material, or the model as it was if its parts can't be squashed.
export function mergeByMaterial(model: THREE.Object3D): THREE.Object3D {
  model.updateMatrixWorld(true)
  const toModel = model.matrixWorld.clone().invert()
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>()
  let simple = true
  model.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    // Only plain meshes with one material each can be squashed together.
    if (Array.isArray(mesh.material) || (mesh as THREE.SkinnedMesh).isSkinnedMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) simple = false
    else {
      // The part's shape, moved to where it sits in the model.
      const shape = mesh.geometry.clone().applyMatrix4(toModel.clone().multiply(mesh.matrixWorld))
      byMaterial.set(mesh.material, [...(byMaterial.get(mesh.material) ?? []), shape])
    }
  })
  if (!simple) return model
  const group = new THREE.Group()
  for (const [material, shapes] of byMaterial) {
    // All with corner indices, or none (the merge needs them alike).
    const alike = shapes.every((g) => g.index) ? shapes : shapes.map((g) => (g.index ? g.toNonIndexed() : g))
    const geometry = mergeGeometries(alike)
    // Parts too different to merge (one has colors, another doesn't): keep the model as it was.
    if (!geometry) return model
    sharedGeometries.add(geometry)
    group.add(new THREE.Mesh(geometry, material))
  }
  return group
}

// How long shading each model took, in development (to keep an eye on it).
function report(url: string, result: BakeResult) {
  if (import.meta.env.DEV && result.ms > 25) console.info(`Shading ${url.split('/').pop()}: ${result.vertices} points in ${Math.round(result.ms)} ms`)
}

// Our own models, made in Blender (assets-src/blender, npm run models).
export const ownModel = (name: string) => `${import.meta.env.BASE_URL}models/hearthvale/${name}.glb`

// Our own models built in code with the modelling kit (kit.ts, kitModels.ts).
// They're made at their true size, so they aren't scaled to fit (userData.trueSize).
const KIT = 'kit:'
export const kitModel = (name: string) => KIT + name
// Designs made in the Design Studio are built the same way (designs.ts designModel).
const DESIGN = 'design:'

// A copy of a model at a given scale, standing where it was modelled (for
// boats and containers, whose packs model them centered at the waterline or
// ground). Returns a group right away and fills it in once the model has
// loaded, with `fallback` instead if it can't load. The copy shares the
// model's shapes and materials, so they must not be freed (isSharedGeometry).
// userData.ready resolves once it's filled in (createBuildingObject waits for it).
// merged: one mesh per material (loadMergedModel), for things drawn many times over.
export function modelCopy(url: string, scale: number, fallback: () => THREE.Object3D, merged = false): THREE.Group {
  const group = new THREE.Group()
  const fill = (content: THREE.Object3D) => {
    content.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true
    })
    group.add(content)
  }
  group.userData.ready = (merged ? loadMergedModel(url) : loadModel(url))
    .then((model) => {
      const copy = model.clone()
      copy.scale.setScalar(scale)
      fill(copy)
    })
    .catch((err) => {
      console.warn(`Couldn't load ${url}, using a simple shape`, err)
      fill(fallback())
    })
  return group
}

// A moving part of one of our buildings: its Blender model, modelled around
// the point the code moves it about, or the simple shapes in `fallback`.
export function ownPart(name: string, fallback: () => THREE.Object3D): THREE.Group {
  return modelCopy(ownModel(name), 1, fallback)
}

// Geometry made from a cached model's (loadMeshParts), shared the same way.
export function markShared(geometry: THREE.BufferGeometry) {
  sharedGeometries.add(geometry)
}
