import * as THREE from 'three'
import { shadePoints, type ShadeJob } from './occlusionMath'

// Soft shading in the corners of every model, worked out once when the model
// loads and kept in it ("baked ambient occlusion").
//
// In real life, light can't easily reach into corners: where a wall meets
// the ground, under a roof's overhang, round a window set into a wall. Those
// places look a little darker, and our eyes use that to read shape and depth.
// Without it, a model can look flat, like a cut-out.
//
// So for every corner point of a model (a vertex), we fire a fan of short
// rays out over its surface and see how many hit something close by: another
// part of the model, or the ground it stands on. The more that hit, the
// darker that point (occlusionMath.ts does the arithmetic). The answer goes
// into the model's vertex colors, which the graphics card already multiplies
// into the surface's color and blends smoothly across each triangle. It's
// worked out once per model (every building of that kind shares it), so it
// costs nothing per frame.
//
// It takes a while for a big model (tens of thousands of rays), so it runs on
// a second thread (occlusionWorker.ts) while the game carries on, and the
// model appears once it's shaded.

export interface OcclusionOptions {
  // The height of the ground the model stands on, in its own coordinates
  // (the bottom of the model if not given).
  ground?: number
}

// What baking did: how many points it shaded, and how long that took.
export interface BakeResult {
  vertices: number
  ms: number
}

// Which meshes in a model take the shading. Not skinned ones (people bend,
// so shade baked in one pose would be wrong in the next), not ones drawn
// many times over (instanced), and not ones that glow (unlit, so shade on
// them would look like dirt on a lamp).
function shades(mesh: THREE.Mesh): boolean {
  if ((mesh as THREE.SkinnedMesh).isSkinnedMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return false
  if (mesh.geometry.morphAttributes.position) return false
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  return materials.every((m) => !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial)
}

// A model's numbers for the shading: its triangles (they block light) and
// the points to shade, each mesh's in a run of its own.
interface Prepared {
  job: ShadeJob
  runs: { geometry: THREE.BufferGeometry; start: number; count: number }[]
}

function prepare(root: THREE.Object3D, options: OcclusionOptions): Prepared | null {
  root.updateMatrixWorld(true)
  const toRoot = root.matrixWorld.clone().invert()
  const meshes: THREE.Mesh[] = []
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh && !(mesh as THREE.InstancedMesh).isInstancedMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(mesh)
  })
  // Everything's triangles, in the model's own coordinates.
  const corners: number[] = []
  const v = new THREE.Vector3()
  const bounds = new THREE.Box3()
  const matrices = new Map<THREE.Mesh, THREE.Matrix4>()
  for (const mesh of meshes) {
    const matrix = toRoot.clone().multiply(mesh.matrixWorld)
    matrices.set(mesh, matrix)
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.getIndex()
    const n = index ? index.count : position.count
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix)
      corners.push(v.x, v.y, v.z)
      bounds.expandByPoint(v)
    }
  }
  if (corners.length === 0) return null
  // The points to shade, each with the way it faces, and how long the
  // triangles it's a corner of are.
  const points: number[] = []
  const spans: number[] = []
  const runs: Prepared['runs'] = []
  // A geometry used twice (the same wheel at four corners) is shaded once
  // for each place it's used: each use gets its own copy.
  const seen = new Set<THREE.BufferGeometry>()
  const normal = new THREE.Vector3()
  const normalMatrix = new THREE.Matrix3()
  for (const mesh of meshes) {
    if (!shades(mesh)) continue
    if (seen.has(mesh.geometry)) mesh.geometry = mesh.geometry.clone()
    seen.add(mesh.geometry)
    const geometry = mesh.geometry
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
    const position = geometry.getAttribute('position')
    const normals = geometry.getAttribute('normal')
    const matrix = matrices.get(mesh)!
    normalMatrix.getNormalMatrix(matrix)
    runs.push({ geometry, start: points.length / 6, count: position.count })
    const at = new Float32Array(position.count * 3) // where each point is, in the model's coordinates
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix)
      at[i * 3] = v.x
      at[i * 3 + 1] = v.y
      at[i * 3 + 2] = v.z
      normal.fromBufferAttribute(normals, i).applyMatrix3(normalMatrix).normalize()
      points.push(v.x, v.y, v.z, normal.x, normal.y, normal.z)
    }
    // Each point's longest triangle edge.
    const span = new Float32Array(position.count)
    const gap = (a: number, b: number) => Math.hypot(at[a * 3] - at[b * 3], at[a * 3 + 1] - at[b * 3 + 1], at[a * 3 + 2] - at[b * 3 + 2])
    const index = geometry.getIndex()
    const corners = index ? index.count : position.count
    for (let t = 0; t + 2 < corners; t += 3) {
      const a = index ? index.getX(t) : t
      const b = index ? index.getX(t + 1) : t + 1
      const c = index ? index.getX(t + 2) : t + 2
      const longest = Math.max(gap(a, b), gap(b, c), gap(c, a))
      span[a] = Math.max(span[a], longest)
      span[b] = Math.max(span[b], longest)
      span[c] = Math.max(span[c], longest)
    }
    for (let i = 0; i < span.length; i++) spans.push(span[i])
  }
  if (runs.length === 0) return null
  const size = bounds.getSize(new THREE.Vector3())
  return {
    job: {
      triangles: new Float32Array(corners),
      points: new Float32Array(points),
      spans: new Float32Array(spans),
      ground: options.ground ?? bounds.min.y,
      width: Math.max(size.x, size.z, 1e-6),
    },
    runs,
  }
}

// Put the answers in: multiply them into each geometry's vertex colors
// (starting from white if it had none), and give its meshes materials that
// show vertex colors.
function finish(root: THREE.Object3D, prepared: Prepared, shade: Float32Array): number {
  let vertices = 0
  for (const { geometry, start, count } of prepared.runs) {
    const old = geometry.getAttribute('color')
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const s = shade[start + i]
      colors[i * 3] = (old ? old.getX(i) : 1) * s
      colors[i * 3 + 1] = (old ? old.getY(i) : 1) * s
      colors[i * 3 + 2] = (old ? old.getZ(i) : 1) * s
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    vertices += count
  }
  const shaded = new Set(prepared.runs.map((r) => r.geometry))
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || !shaded.has(mesh.geometry)) return
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(shadedMaterial) : shadedMaterial(mesh.material)
  })
  return vertices
}

// A material that shows vertex colors, for a mesh given its shading. Shared:
// every mesh with the same material gets the same copy (and a material that
// already shows them is used as it is). A copy, not the original, so a mesh
// without the shading never gets a material that expects it: without vertex
// colors, it would draw black.
const shadedCopies = new WeakMap<THREE.Material, THREE.Material>()
export function shadedMaterial(material: THREE.Material): THREE.Material {
  if ((material as THREE.MeshStandardMaterial).vertexColors) return material
  let copy = shadedCopies.get(material)
  if (!copy) {
    copy = material.clone()
    ;(copy as THREE.MeshStandardMaterial).vertexColors = true
    shadedCopies.set(material, copy)
  }
  return copy
}

// Shade a model right away, on this thread (for tests, and where there's no
// second thread to be had).
export function bakeModel(root: THREE.Object3D, options: OcclusionOptions = {}): BakeResult {
  const started = performance.now()
  const prepared = prepare(root, options)
  if (!prepared) return { vertices: 0, ms: 0 }
  const vertices = finish(root, prepared, shadePoints(prepared.job))
  return { vertices, ms: performance.now() - started }
}

// ---- The second thread

// Up to two workers, taking jobs in turn; answers come back by number.
const workers: Worker[] = []
let nextWorker = 0
let nextJob = 0
const waiting = new Map<number, (answer: { shade: Float32Array; ms: number } | null) => void>()
let workersFailed = typeof Worker === 'undefined'

function worker(): Worker | null {
  if (workersFailed) return null
  try {
    const cores = typeof navigator === 'undefined' ? 2 : (navigator.hardwareConcurrency ?? 2)
    if (workers.length < Math.min(2, Math.max(1, cores - 1))) {
      const w = new Worker(new URL('./occlusionWorker.ts', import.meta.url), { type: 'module' })
      w.onmessage = (event: MessageEvent<{ id: number; shade: Float32Array; ms: number }>) => {
        const done = waiting.get(event.data.id)
        waiting.delete(event.data.id)
        done?.(event.data)
      }
      // A worker that breaks: everything still waiting is done here instead.
      w.onerror = () => {
        workersFailed = true
        for (const [id, done] of waiting) {
          waiting.delete(id)
          done(null)
        }
      }
      workers.push(w)
    }
    return workers[nextWorker++ % workers.length]
  } catch {
    workersFailed = true
    return null
  }
}

// Shade a model on the second thread; resolves once it's shaded.
export async function bakeModelInBackground(root: THREE.Object3D, options: OcclusionOptions = {}): Promise<BakeResult> {
  const prepared = prepare(root, options)
  if (!prepared) return { vertices: 0, ms: 0 }
  const w = worker()
  if (!w) return bakeModel(root, options)
  const id = nextJob++
  const answer = await new Promise<{ shade: Float32Array; ms: number } | null>((resolve) => {
    waiting.set(id, resolve)
    // Hand over the numbers' memory rather than copying it.
    const { triangles, points, spans } = prepared.job
    w.postMessage({ id, job: prepared.job }, [triangles.buffer, points.buffer, spans.buffer])
  })
  // The worker broke: do it here after all (its numbers went with it, so start over).
  if (!answer) return bakeModel(root, options)
  return { vertices: finish(root, prepared, answer.shade), ms: answer.ms }
}
