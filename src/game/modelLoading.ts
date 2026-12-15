import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { markChimneys } from './chimneys'
import { bakeModelInBackground, type BakeResult } from './occlusion'

// Loading .glb model files, shared by every module that draws them (models.ts
// and the builders for buildings with moving parts), so none of them has to
// import another just for this.

const loader = new GLTFLoader()
// Some models (the Polyfork construction kit) are shrunk with meshopt compression.
loader.setMeshoptDecoder(MeshoptDecoder)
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

// A model with its animations (the farm animals): loaded by the same loader,
// but not shaded in its corners like the rest (its corners move as it does).
// The caller copies it with SkeletonUtils.clone, bones and all, so the copies
// move on their own.
export interface AnimatedModel {
  scene: THREE.Object3D
  animations: THREE.AnimationClip[]
}
const animatedCache = new Map<string, Promise<AnimatedModel>>()
export function loadAnimatedModel(url: string): Promise<AnimatedModel> {
  let model = animatedCache.get(url)
  if (!model) {
    model = loader.loadAsync(url).then((gltf) => ({ scene: gltf.scene, animations: gltf.animations }))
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
    merged = loadModel(url).then((model) => {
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
    })
    mergedCache.set(url, merged)
  }
  return merged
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
