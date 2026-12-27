import * as THREE from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { createModelLoader } from '../game/modelLoading'

// Loading the real model files in a test, as the game loads them (with the
// meshopt decoder), so the tests check the files players download.

// Every .glb under public/models, cartoon ones included, by its path ('/public/models/cars/sedan.glb').
// Each is only read when asked for. `?url&inline` makes Vite hand over a
// "data: URL" holding the file's bytes, written as text (base64); `?raw`
// would read the bytes as letters, and garble them.
const FILES = import.meta.glob<string>('/public/models/**/*.glb', { query: '?url&inline', import: 'default' })

export const MODEL_PATHS = Object.keys(FILES).sort()

// A file's bytes.
export async function modelBytes(path: string): Promise<Uint8Array> {
  const load = FILES[path]
  if (!load) throw new Error(`No model file ${path}`)
  const dataUrl = await load()
  // atob turns the base64 text back into the bytes, one letter per byte.
  return Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0))
}

// The parts of a .glb's table of contents the tests look at.
export interface GlbJson {
  extensionsUsed?: string[]
  extensionsRequired?: string[]
  images?: { name?: string; uri?: string; bufferView?: number }[]
}

// The table of contents at the start of a .glb: JSON text after a 12-byte
// header and an 8-byte chunk header (its length, then "JSON").
export function glbJson(bytes: Uint8Array): GlbJson {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true)
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)))
}

// A model file loaded by three.js, as the game's loader reads it (still
// packed: the game then calls unpackVertices). Tests run in Node, which can't
// decode pictures, so every texture comes back blank.
export async function loadModelFile(path: string): Promise<GLTF> {
  const bytes = await modelBytes(path)
  const loader = createModelLoader()
  loader.register(() => ({ name: 'no-pictures', loadTexture: async () => new THREE.Texture() }))
  return loader.parseAsync(bytes.buffer as ArrayBuffer, '')
}

// Where every corner of a model is, in the model's own coordinates.
export function cornersOf(model: THREE.Object3D): THREE.Vector3[] {
  model.updateMatrixWorld(true)
  const corners: THREE.Vector3[] = []
  model.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const position = mesh.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) corners.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld))
  })
  return corners
}

// How many triangles a model draws.
export function trianglesOf(model: THREE.Object3D): number {
  let triangles = 0
  model.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh) triangles += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3
  })
  return triangles
}
