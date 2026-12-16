import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { loadModelFile } from '../tests/modelFiles'
import { unpackVertices } from './modelLoading'
import { CHARCOAL, dressBody, dressHead, SKIN, skullOf, SOLDIER_NAMES, strikePose, swatchOf, TONES, uniformParts, UNIFORM, type Swatch } from './soldiers'

// The soldiers are townspeople in uniform (soldiers.ts). These tests load
// the five characters' real model files, as the game does, and check the
// uniform: every triangle one color, the face and hands kept, the hair
// gone under a helmet that really covers the head.

// One character's body and head, unpacked like the game's (modelLoading.ts).
async function loadParts(name: string) {
  const gltf = await loadModelFile(`/public/models/people/character-${name}.glb`)
  unpackVertices(gltf.scene)
  const body = gltf.scene.getObjectByName('body-mesh') as THREE.SkinnedMesh
  const head = gltf.scene.getObjectByName('head-mesh') as THREE.SkinnedMesh
  const boneNames = body.skeleton.bones.map((b) => b.name)
  const headBone = head.skeleton.bones.findIndex((b) => b.name === 'head')
  return { body, head, boneNames, headBone, toBone: head.skeleton.boneInverses[headBone] }
}

const same = (a: Swatch, b: Swatch) => a[0] === b[0] && a[1] === b[1]
const named = (s: Swatch) => `${s[0]},${s[1]}`

// The bone that moves corner i of a body most.
function mainBone(geometry: THREE.BufferGeometry, boneNames: string[], i: number): string {
  const bones = geometry.getAttribute('skinIndex')
  const weights = geometry.getAttribute('skinWeight')
  let most = 0
  for (let k = 1; k < 4; k++) if (weights.getComponent(i, k) > weights.getComponent(i, most)) most = k
  return boneNames[bones.getComponent(i, most)]
}

// Each triangle's three corners (numbers into the corner lists).
function triangles(geometry: THREE.BufferGeometry): [number, number, number][] {
  const index = geometry.getIndex()!
  const out: [number, number, number][] = []
  for (let t = 0; t < index.count; t += 3) out.push([index.getX(t), index.getX(t + 1), index.getX(t + 2)])
  return out
}

// Every swatch a geometry's drawn triangles use; and checks each triangle
// is one swatch (all three corners in it).
function swatchesOf(geometry: THREE.BufferGeometry): Set<string> {
  const uv = geometry.getAttribute('uv')
  const used = new Set<string>()
  for (const corners of triangles(geometry)) {
    const [a, b, c] = corners.map((i) => swatchOf(uv, i))
    expect(same(a, b) && same(b, c), `a triangle spans swatches ${named(a)}, ${named(b)}, ${named(c)}`).toBe(true)
    used.add(named(a))
  }
  return used
}

describe('soldiers: the uniform', () => {
  it('uses five characters whose skin is one swatch, on the face and both hands', async () => {
    for (const name of SOLDIER_NAMES) {
      const { body, head, boneNames } = await loadParts(name)
      const uv = body.geometry.getAttribute('uv')
      const skinOn = new Set<string>()
      for (let i = 0; i < uv.count; i++) if (same(swatchOf(uv, i), SKIN)) skinOn.add(mainBone(body.geometry, boneNames, i))
      expect([...skinOn], name).toEqual(expect.arrayContaining(['arm-left', 'arm-right']))
      const face = head.geometry.getAttribute('uv')
      expect(Array.from({ length: face.count }, (_, i) => swatchOf(face, i)).some((s) => same(s, SKIN)), name).toBe(true)
    }
  })

  it('turns every body swatch into skin, boots, trousers or the shirt, with a shirt and trousers each', async () => {
    for (const name of SOLDIER_NAMES) {
      const { body, boneNames } = await loadParts(name)
      const parts = uniformParts(body.geometry, boneNames)
      expect(parts.get(named(SKIN)), name).toBe('skin')
      expect([...parts.values()], name).toEqual(expect.arrayContaining(['shirt', 'trousers']))
    }
  })

  it('paints a body only in the uniform and a skin tone, one swatch per triangle, hands in the tone', async () => {
    for (const name of SOLDIER_NAMES) {
      const { body, boneNames } = await loadParts(name)
      for (const tone of TONES) {
        const dressed = dressBody(body.geometry, boneNames, tone)
        const allowed = [tone, CHARCOAL, UNIFORM.shirt.swatch, UNIFORM.trousers.swatch].map(named)
        for (const s of swatchesOf(dressed)) expect(allowed, `${name}: ${s}`).toContain(s)
        // The hands (skin the arms move) are the tone; skin the torso moves
        // (a bare middle) is covered by the shirt.
        const before = body.geometry.getAttribute('uv')
        const after = dressed.getAttribute('uv')
        for (let i = 0; i < before.count; i++) {
          if (!same(swatchOf(before, i), SKIN)) continue
          const bone = mainBone(body.geometry, boneNames, i)
          if (bone.startsWith('arm')) expect(named(swatchOf(after, i)), name).toBe(named(tone))
          if (bone === 'torso') expect(named(swatchOf(after, i)), name).toBe(named(UNIFORM.shirt.swatch))
        }
        // The dressed body shares its corners with the original (only the UVs are new).
        expect(dressed.getAttribute('position')).toBe(body.geometry.getAttribute('position'))
      }
    }
  })

  it('keeps the face, drops the hair, and puts on a helmet that moves with the head', async () => {
    for (const name of SOLDIER_NAMES) {
      const { head, headBone, toBone } = await loadParts(name)
      const tone = TONES[0]
      const dressed = dressHead(head.geometry, headBone, toBone, tone)
      const allowed = [tone, CHARCOAL, UNIFORM.helmet.swatch].map(named)
      for (const s of swatchesOf(dressed)) expect(allowed, `${name}: ${s}`).toContain(s)
      // Every skin triangle of the head is still there, in the tone.
      const original = head.geometry.getAttribute('uv')
      const skinTriangles = triangles(head.geometry).filter((t) => t.every((i) => same(swatchOf(original, i), SKIN))).length
      const uv = dressed.getAttribute('uv')
      const toneTriangles = triangles(dressed).filter((t) => same(swatchOf(uv, t[0]), tone)).length
      expect(toneTriangles, name).toBe(skinTriangles)
      // The helmet's corners follow the head bone alone.
      const bones = dressed.getAttribute('skinIndex')
      const weights = dressed.getAttribute('skinWeight')
      let helmetCorners = 0
      for (let i = 0; i < uv.count; i++) {
        if (!same(swatchOf(uv, i), UNIFORM.helmet.swatch)) continue
        helmetCorners++
        expect(bones.getX(i), name).toBe(headBone)
        expect(weights.getX(i), name).toBeCloseTo(1)
      }
      expect(helmetCorners, name).toBeGreaterThan(50)
    }
  })

  it("fits the helmet over the head: nothing of the head above the helmet's edge pokes through it", async () => {
    for (const name of SOLDIER_NAMES) {
      const { head, headBone, toBone } = await loadParts(name)
      const dressed = dressHead(head.geometry, headBone, toBone)
      const uv = dressed.getAttribute('uv')
      const position = dressed.getAttribute('position')
      // The helmet alone, in the head bone's coordinates (neck at 0, up +y),
      // as a shape a ray can hit from either side.
      const corners: number[] = []
      const point = new THREE.Vector3()
      for (const t of triangles(dressed)) {
        if (!same(swatchOf(uv, t[0]), UNIFORM.helmet.swatch)) continue
        for (const i of t) corners.push(...point.fromBufferAttribute(position, i).applyMatrix4(toBone).toArray())
      }
      const helmet = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3)), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
      helmet.updateMatrixWorld()
      const box = new THREE.Box3().setFromObject(helmet)
      // From the middle of the helmet's bottom edge out to every corner of
      // the head left above it (skin, and anything else kept): the first
      // place the ray meets the helmet must be past the corner.
      const middle = box.getCenter(new THREE.Vector3()).setY(box.min.y)
      const ray = new THREE.Raycaster()
      let checked = 0
      for (const t of triangles(dressed)) {
        if (same(swatchOf(uv, t[0]), UNIFORM.helmet.swatch)) continue
        for (const i of t) {
          point.fromBufferAttribute(position, i).applyMatrix4(toBone)
          if (point.y <= middle.y + 0.001) continue
          const distance = point.distanceTo(middle)
          ray.set(middle, point.clone().sub(middle).normalize())
          const [hit] = ray.intersectObject(helmet)
          expect(hit && hit.distance >= distance, `${name}: a corner at ${point.toArray().map((v) => v.toFixed(3))} pokes through`).toBe(true)
          checked++
        }
      }
      expect(checked, name).toBeGreaterThan(20) // (the top of the skull is there, under the helmet)
      // And the helmet's edge is above the eyes: some of the face is below it.
      const skull = skullOf(head.geometry, toBone)
      expect(box.min.y, name).toBeGreaterThan(skull.min.y + (skull.max.y - skull.min.y) * 0.4)
    }
  })
})

describe('soldiers: poses', () => {
  // Bones like a character's: each a plain bone, at rest.
  const makeBones = () => Object.fromEntries(['arm-left', 'arm-right', 'leg-left', 'leg-right'].map((n) => [n, new THREE.Bone()])) as Record<string, THREE.Bone>

  it("points the arms straight down in a push-up, however far the body leans (as ArmyView leans it)", () => {
    for (const lean of [0.9, 1.1, 1.3]) {
      // ArmyView's soldier: an outer group that leans (turning about its z
      // after facing a way, 'YZX'), a character inside turned to face +x.
      const outer = new THREE.Group()
      outer.rotation.order = 'YZX'
      outer.rotation.z = -lean
      const inner = new THREE.Group()
      inner.rotation.y = Math.PI / 2
      const bones = makeBones()
      inner.add(bones['arm-left'], bones['arm-right'])
      outer.add(inner)
      strikePose(bones, 'pushup', lean)
      outer.updateMatrixWorld(true)
      for (const arm of [bones['arm-left'], bones['arm-right']]) {
        // An arm hangs down its bone's -y.
        const along = new THREE.Vector3(0, -1, 0).transformDirection(arm.matrixWorld)
        expect(along.y).toBeCloseTo(-1, 6)
      }
      // (And the body really leans forward: its head end, +y, toward +x.)
      expect(new THREE.Vector3(0, 1, 0).transformDirection(inner.matrixWorld).x).toBeGreaterThan(0.7)
    }
  })

  it('opens jumping jacks evenly, from arms down to arms up', () => {
    const bones = makeBones()
    strikePose(bones, 'jacks', 0)
    for (const bone of Object.values(bones)) expect(bone.rotation.z).toBeCloseTo(0)
    strikePose(bones, 'jacks', 1)
    expect(bones['arm-left'].rotation.z).toBeGreaterThan(Math.PI / 2) // above the shoulder
    expect(bones['arm-right'].rotation.z).toBe(-bones['arm-left'].rotation.z)
    expect(bones['leg-right'].rotation.z).toBe(-bones['leg-left'].rotation.z)
  })

  it('salutes with the right hand only, up in front', () => {
    const bones = makeBones()
    strikePose(bones, 'salute')
    expect(bones['arm-right'].rotation.x).toBeLessThan(-Math.PI / 2)
    expect(bones['arm-left'].rotation.x).toBe(0)
  })
})
