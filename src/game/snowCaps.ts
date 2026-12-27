import * as THREE from 'three'

// Thick, rounded caps of snow on the roofs in winter, hanging a little over
// the edges, with drips along the eaves.
//
// snowCover.ts already whitens every surface that faces the sky. That reads
// as "white paint" more than snow: real snow has thickness. So for each
// bought-in model we build a cap: a copy of its sky-facing surfaces, lifted
// up into a slab of snow, with a bulging edge round it and little drips
// hanging under the lower edges (the eaves). It's built once per kind of
// building and shared.
//
// It grows and melts with the snow: each corner of the cap knows where it
// starts from, flat on the roof (an extra number per corner, "capBase"),
// and its shader moves it from there to its full place as CAP.value goes from
// 0 to 1. With no snow it's flat on the roof and hidden.

// How thick the snow is at its deepest, how far it bulges over the edges,
// and how far apart the drips are along an eave.
const THICK = 0.035
const BULGE = 0.014
const DRIP_EVERY = 0.07

// The shared amount: 0 (no caps) to 1 (full caps). Set by setSnowCaps.
const CAP = { value: 0 }

const material = new THREE.MeshStandardMaterial({ color: '#f6f9fc', roughness: 0.92, metalness: 0 })
material.visible = false
material.onBeforeCompile = (shader) => {
  shader.uniforms.uCap = CAP
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 capBase;\nuniform float uCap;')
    // From flat on the roof (capBase) to its full place.
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = mix(capBase, transformed, uCap);')
}
material.customProgramCacheKey = () => 'snow-caps'

// Called with the town's snow (0 to 1, like setBuildingSnow): the caps only
// start once the snow has settled a while, and are full in deep snow.
export function setSnowCaps(snow: number) {
  const k = Math.max(0, Math.min(1, (snow - 0.25) / 0.6))
  CAP.value = k * k * (3 - 2 * k)
  material.visible = CAP.value > 0.01
}

// ---- Building a cap

const cache = new Map<string, THREE.BufferGeometry | null>()

// The cap for a model already fitted to its lot (null if it has no roof to
// snow on). key: which kind of building it is, to build each only once.
export function snowCapFor(key: string, fitted: THREE.Object3D, minY?: number): THREE.Mesh | null {
  if (!cache.has(key)) cache.set(key, buildCap(fitted, minY))
  const geometry = cache.get(key)
  if (!geometry) return null
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'snow-cap'
  mesh.castShadow = false
  mesh.receiveShadow = true
  return mesh
}

interface Tri {
  a: THREE.Vector3
  b: THREE.Vector3
  c: THREE.Vector3
  n: THREE.Vector3
}

export function buildCap(fitted: THREE.Object3D, minY = 0.12): THREE.BufferGeometry | null {
  fitted.updateMatrixWorld(true)
  // The roof's triangles: facing the sky, and above the ground.
  const tris: Tri[] = []
  fitted.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const pos = (obj.geometry as THREE.BufferGeometry).getAttribute('position')
    if (!pos) return
    const index = obj.geometry.getIndex()
    const count = index ? index.count : pos.count
    for (let t = 0; t + 2 < count; t += 3) {
      const at = (k: number) => new THREE.Vector3().fromBufferAttribute(pos, index ? index.getX(t + k) : t + k).applyMatrix4(obj.matrixWorld)
      const a = at(0)
      const b = at(1)
      const c = at(2)
      const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a))
      if (n.lengthSq() < 1e-10) continue
      n.normalize()
      if (n.y < 0.5 || Math.min(a.y, b.y, c.y) < minY) continue
      tris.push({ a, b, c, n })
    }
  })
  if (!tris.length) return null

  // Each corner: where it ends up, and where it starts from (capBase).
  const position: number[] = []
  const base: number[] = []
  const corner = (p: THREE.Vector3, from: THREE.Vector3) => {
    position.push(p.x, p.y, p.z)
    base.push(from.x, from.y, from.z)
  }
  const LIFT = 0.004 // just above the roof, so the two never flicker through each other

  // Edges used by only one roof triangle are the cap's outline. (Corners
  // are matched by rounded position: the models' triangles don't share corners.)
  const key = (p: THREE.Vector3) => `${Math.round(p.x * 500)},${Math.round(p.y * 500)},${Math.round(p.z * 500)}`
  const edges = new Map<string, { count: number; a: THREE.Vector3; b: THREE.Vector3; tri: Tri }>()
  for (const tri of tris) {
    for (const [p, q] of [[tri.a, tri.b], [tri.b, tri.c], [tri.c, tri.a]]) {
      const k = [key(p), key(q)].sort().join('|')
      const e = edges.get(k)
      if (e) e.count++
      else edges.set(k, { count: 1, a: p, b: q, tri })
    }
  }

  // The top of the snow: each roof triangle lifted along its own facing.
  for (const { a, b, c, n } of tris) {
    for (const p of [a, b, c]) {
      const bottom = p.clone().addScaledVector(n, LIFT)
      corner(p.clone().addScaledVector(n, THICK), bottom)
    }
  }

  const drip = new THREE.IcosahedronGeometry(1, 0)
  const dripPos = drip.getAttribute('position')
  // Round the outline: a skirt from the roof up to the snow's top, its top
  // edge bulging out over the edge, and drips under the eaves.
  for (const { count, a, b, tri } of edges.values()) {
    if (count !== 1) continue
    const middle = new THREE.Vector3().addVectors(tri.a, tri.b).add(tri.c).divideScalar(3)
    const along = new THREE.Vector3().subVectors(b, a)
    // Outward: across the edge, away from the triangle's middle, level.
    const out = new THREE.Vector3(along.z, 0, -along.x).normalize()
    if (out.dot(new THREE.Vector3().subVectors(a, middle)) < 0) out.negate()
    const n = tri.n
    const a0 = a.clone().addScaledVector(n, LIFT)
    const b0 = b.clone().addScaledVector(n, LIFT)
    const a1 = a.clone().addScaledVector(n, THICK).addScaledVector(out, BULGE)
    const b1 = b.clone().addScaledVector(n, THICK).addScaledVector(out, BULGE)
    // A strip from the outline at the top across to the bulge, and down to the roof.
    const at = a.clone().addScaledVector(n, THICK)
    const bt = b.clone().addScaledVector(n, THICK)
    // Top strip (at, bt) to (a1, b1), facing up; then the side down to the roof.
    corner(at, a0); corner(a1, a0); corner(bt, b0)
    corner(bt, b0); corner(a1, a0); corner(b1, b0)
    corner(a1, a0); corner(a0, a0); corner(b1, b0)
    corner(b1, b0); corner(a0, a0); corner(b0, b0)

    // An eave: the lower edge of a sloping roof, or any edge of a flat one
    // that's high enough off the ground, more or less level.
    const level = Math.abs(a.y - b.y) < 0.02
    const lower = (a.y + b.y) / 2 < middle.y - 0.01 || tri.n.y > 0.97
    if (!level || !lower) continue
    const length = along.length()
    const drips = Math.floor(length / DRIP_EVERY)
    for (let i = 0; i < drips; i++) {
      // Not quite evenly spaced, and of different lengths.
      const t = (i + 0.5 + Math.sin(i * 12.9 + a.x * 7) * 0.25) / drips
      const hang = a1.clone().lerp(b1, t)
      const root = a0.clone().lerp(b0, t) // where it grows from: on the roof's edge
      const long = 0.018 + 0.03 * (0.5 + 0.5 * Math.sin(i * 7.7 + a.z * 13))
      const wide = 0.012
      // Each drip: a little rough ball stretched downwards from the edge.
      const idx = drip.getIndex()
      const n3 = idx ? idx.count : dripPos.count
      for (let k = 0; k < n3; k++) {
        const v = new THREE.Vector3().fromBufferAttribute(dripPos, idx ? idx.getX(k) : k)
        const p = new THREE.Vector3(hang.x + v.x * wide, hang.y - long / 2 + v.y * (long / 2), hang.z + v.z * wide)
        corner(p, root)
      }
    }
  }
  drip.dispose()

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('capBase', new THREE.Float32BufferAttribute(base, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
