import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeCharacter, type BoneName, type Character } from './characters'
import { repaintSwatches } from './models'

// Soldiers for the Army Base (ArmyView.ts): townspeople (characters.ts) in
// uniform, so the squad is drawn, sized and animated like everyone else in town.
//
// Five of the twelve characters are used. They were chosen because their
// skin is one swatch of the atlas, the light one (column 15 of row 3), on the
// face and on the hands alike: so on their bodies, whatever isn't that
// swatch is clothes, and clothes can become a uniform.
//
// A soldier is a character with three things changed:
// - Its body's corners point at other swatches of the atlas (their "UVs",
//   as in characters.ts's outfits): the clothes at olive, the trousers at a
//   darker olive, the shoes at charcoal boots, and the hands at one of three
//   skin tones.
// - Its head the same way: the face at that skin tone, the hair gone (under
//   the helmet), and a helmet joined on, which moves with the head.
// - It's painted from its own copy of the atlas with the olives painted in
//   (models.ts repaintSwatches), so the townspeople keep their colors.
//
// All this is worked out once for each character and skin tone; every
// soldier of that kind shares it.

// The five, by name (characters.ts CHARACTER_NAMES).
export const SOLDIER_NAMES = ['female-b', 'male-c', 'female-d', 'male-d', 'female-f']

// A swatch of the atlas: [column, row], rows counted from the top of the
// picture (as the UVs count them). The atlas is 16 across and 4 down.
export type Swatch = [column: number, row: number]
const COLUMNS = 16
const ROWS = 4
// The five's skin.
export const SKIN: Swatch = [15, 3]
// The skin tones a soldier can have (row 3): tan, brown and light.
export const TONES: Swatch[] = [
  [11, 3],
  [13, 3],
  [15, 3],
]
// Dark charcoal: the eyes, and boots.
export const CHARCOAL: Swatch = [1, 3]
// The uniform's colors. In the soldiers' copy of the atlas they're painted
// over three of the bright clothes swatches (which a soldier never uses).
export const UNIFORM = {
  shirt: { swatch: [3, 2] as Swatch, color: '#6b7a3a' },
  trousers: { swatch: [5, 2] as Swatch, color: '#4f5a2e' },
  helmet: { swatch: [7, 2] as Swatch, color: '#56622f' },
}

// Which swatch of the atlas a corner points at (its UV is u across, v down, 0 to 1).
export function swatchOf(uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number): Swatch {
  return [Math.floor(uv.getX(i) * COLUMNS), Math.floor(uv.getY(i) * ROWS)]
}
const key = ([column, row]: Swatch) => `${column},${row}`

// Point corner i at another swatch, at the same spot inside it (each swatch
// is shaded from light at the top to dark at the bottom, so the spot matters).
function moveTo(uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number, out: Float32Array, [column, row]: Swatch) {
  const u = uv.getX(i) * COLUMNS
  const v = uv.getY(i) * ROWS
  out[i * 2] = (column + (u - Math.floor(u))) / COLUMNS
  out[i * 2 + 1] = (row + (v - Math.floor(v))) / ROWS
}

// A copy of a geometry sharing everything with it (its corners, bone
// weights and so on) but new UVs: the same trick as characters.ts's outfits.
function withUVs(geometry: THREE.BufferGeometry, uvs: Float32Array): THREE.BufferGeometry {
  const copy = new THREE.BufferGeometry()
  copy.setIndex(geometry.getIndex())
  for (const [name, attribute] of Object.entries(geometry.attributes)) copy.setAttribute(name, attribute)
  copy.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  for (const group of geometry.groups) copy.addGroup(group.start, group.count, group.materialIndex)
  return copy
}

// ---- The body: clothes into a uniform

export type Part = 'skin' | 'boots' | 'trousers' | 'shirt'

// The bone that moves a corner most (each corner follows up to four bones,
// some more than others).
function mainBone(body: THREE.BufferGeometry, boneNames: string[], i: number): string {
  const bones = body.getAttribute('skinIndex')
  const weights = body.getAttribute('skinWeight')
  let most = 0
  for (let k = 1; k < 4; k++) if (weights.getComponent(i, k) > weights.getComponent(i, most)) most = k
  return boneNames[bones.getComponent(i, most)] ?? ''
}

// What each swatch of a body becomes. Whole swatches move together, not
// single corners: the three corners of each triangle share a swatch, so
// each triangle stays one color (a triangle whose corners pointed at two
// swatches would be painted with every swatch between them).
// - The skin stays skin (but see dressBody).
// - A swatch worn only at the very bottom (below an eighth of the body's
//   height) is shoes: boots.
// - One that's mostly on the legs (by the bone that moves most of its
//   corners) is trousers, or a skirt.
// - Everything else is the shirt: a top, sleeves, a jacket, a dress.
export function uniformParts(body: THREE.BufferGeometry, boneNames: string[]): Map<string, Part> {
  const uv = body.getAttribute('uv')
  const position = body.getAttribute('position')
  // How high the body reaches, from the soles of the feet up.
  let low = Infinity
  let high = -Infinity
  for (let i = 0; i < position.count; i++) {
    low = Math.min(low, position.getY(i))
    high = Math.max(high, position.getY(i))
  }
  const ankle = low + (high - low) / 8
  // Each swatch's corners: how many, how many on a leg, and the highest.
  const swatches = new Map<string, { corners: number; onLegs: number; top: number }>()
  for (let i = 0; i < position.count; i++) {
    const s = swatches.get(key(swatchOf(uv, i))) ?? { corners: 0, onLegs: 0, top: -Infinity }
    s.corners++
    if (mainBone(body, boneNames, i).startsWith('leg')) s.onLegs++
    s.top = Math.max(s.top, position.getY(i))
    swatches.set(key(swatchOf(uv, i)), s)
  }
  const parts = new Map<string, Part>()
  for (const [name, s] of swatches) {
    if (name === key(SKIN)) parts.set(name, 'skin')
    else if (s.top <= ankle) parts.set(name, 'boots')
    else if (s.onLegs > s.corners / 2) parts.set(name, 'trousers')
    else parts.set(name, 'shirt')
  }
  return parts
}

// The body in uniform, with hands of the given skin tone. Skin on the
// body itself (a bare middle, under a short top) is covered by the shirt:
// that's corners the torso moves. (Those are a part of their own, apart
// from the hands, so no triangle has corners of both.)
export function dressBody(body: THREE.BufferGeometry, boneNames: string[], tone: Swatch): THREE.BufferGeometry {
  const parts = uniformParts(body, boneNames)
  const to: Record<Part, Swatch> = { skin: tone, boots: CHARCOAL, trousers: UNIFORM.trousers.swatch, shirt: UNIFORM.shirt.swatch }
  const uv = body.getAttribute('uv')
  const uvs = new Float32Array(uv.count * 2)
  for (let i = 0; i < uv.count; i++) {
    let part = parts.get(key(swatchOf(uv, i)))!
    if (part === 'skin' && mainBone(body, boneNames, i) === 'torso') part = 'shirt'
    moveTo(uv, i, uvs, to[part])
  }
  return withUVs(body, uvs)
}

// ---- The head: skin tone, cropped hair, and a helmet

// The head with its face in the given skin tone, its hair gone, and a
// helmet joined on. Hair is anything that isn't skin, but for the charcoal
// bits below the helmet's edge (the eyes, a moustache): its triangles are
// left out of the list of triangles to draw, so the helmet fits the skull.
// headBone: which of the skeleton's bones is the head; toBone: that bone's
// "inverse bind matrix" (skeleton.boneInverses), which takes a point of the
// head as modelled to the bone's own coordinates, with the neck's joint at 0.
export function dressHead(head: THREE.BufferGeometry, headBone: number, toBone: THREE.Matrix4, tone: Swatch = SKIN): THREE.BufferGeometry {
  const uv = head.getAttribute('uv')
  const uvs = new Float32Array(uv.count * 2)
  for (let i = 0; i < uv.count; i++) moveTo(uv, i, uvs, key(swatchOf(uv, i)) === key(SKIN) ? tone : CHARCOAL)
  const dressed = withUVs(head, uvs)
  // The triangles to keep (each triangle's three corners are three numbers
  // in a row in the index).
  const brim = brimOf(skullOf(head, toBone))
  const position = head.getAttribute('position')
  const p = new THREE.Vector3()
  const kept = (i: number) => {
    const swatch = key(swatchOf(uv, i))
    if (swatch === key(SKIN)) return true
    return swatch === key(CHARCOAL) && p.fromBufferAttribute(position, i).applyMatrix4(toBone).y < brim
  }
  const index = head.getIndex()!
  const triangles: number[] = []
  for (let t = 0; t < index.count; t += 3) {
    const corners = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]
    if (corners.every(kept)) triangles.push(...corners)
  }
  dressed.setIndex(triangles)
  const helmet = helmetFor(head, headBone, toBone)
  return mergeGeometries([dressed, helmet]) ?? dressed
}

// How big the head is, in the head bone's coordinates: the box round its
// skin (the hair can be any shape; the skin is the head itself).
export function skullOf(head: THREE.BufferGeometry, toBone: THREE.Matrix4): THREE.Box3 {
  const uv = head.getAttribute('uv')
  const position = head.getAttribute('position')
  const box = new THREE.Box3()
  const p = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    if (key(swatchOf(uv, i)) === key(SKIN)) box.expandByPoint(p.fromBufferAttribute(position, i).applyMatrix4(toBone))
  }
  return box
}

// The helmet's bottom edge: just above the eyes, 55% of the way up the skull.
function brimOf(skull: THREE.Box3): number {
  return skull.min.y + (skull.max.y - skull.min.y) * 0.55
}

// The helmet: a dome over the top of the skull with a little rim, made to
// join the head's geometry. It must have exactly the head's kinds of data
// (corners, normals, UVs, bone weights…) to be joined, and every corner
// follows the head bone alone.
function helmetFor(head: THREE.BufferGeometry, headBone: number, toBone: THREE.Matrix4): THREE.BufferGeometry {
  const skull = skullOf(head, toBone)
  const size = skull.getSize(new THREE.Vector3())
  const middle = skull.getCenter(new THREE.Vector3())
  const brim = brimOf(skull)
  // The skull is a rounded box, so a round dome would let its corners and
  // its flat front poke through. So the dome is squared off: each point of
  // a half ball is pushed out toward a box with rounded corners (dividing
  // by the "4-norm", the fourth root of x⁴ + y⁴ + z⁴, which is 1 on that
  // shape). Then it's sized a little bigger than the skull.
  const dome = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2)
  const corners = dome.getAttribute('position')
  const v = new THREE.Vector3()
  for (let i = 0; i < corners.count; i++) {
    v.fromBufferAttribute(corners, i)
    v.divideScalar(Math.pow(v.x ** 4 + v.y ** 4 + v.z ** 4, 1 / 4))
    corners.setXYZ(i, v.x, v.y, v.z)
  }
  dome.scale((size.x / 2) * 1.1, (skull.max.y - brim) * 1.15, (size.z / 2) * 1.14)
  dome.translate(middle.x, brim, middle.z)
  dome.computeVertexNormals()
  const rim = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true)
  // (The same squaring for the rim, round its middle.)
  const ring = rim.getAttribute('position')
  for (let i = 0; i < ring.count; i++) {
    v.set(ring.getX(i), 0, ring.getZ(i))
    v.divideScalar(Math.pow(v.x ** 4 + v.z ** 4, 1 / 4))
    ring.setXYZ(i, v.x, ring.getY(i), v.z)
  }
  rim.scale((size.x / 2) * 1.17, size.y * 0.06, (size.z / 2) * 1.22)
  rim.translate(middle.x, brim + size.y * 0.03, middle.z)
  rim.computeVertexNormals()
  const shape = mergeGeometries([dome, rim])!
  // Into the head's own coordinates: back through the bone's matrix. The
  // normals (which way each bit faces) go back through it too, as
  // directions: three.js turns them by the same matrix as the corners when
  // it moves them with the bone.
  const toHead = toBone.clone().invert()
  shape.getAttribute('position').applyMatrix4(toHead)
  const turn = new THREE.Matrix3().setFromMatrix4(toHead)
  const normal = shape.getAttribute('normal')
  const n = new THREE.Vector3()
  for (let i = 0; i < normal.count; i++) {
    n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
  }
  // The rest of the data, made like the head's own (same kinds of numbers).
  const count = shape.getAttribute('position').count
  const like = (name: string, fill: (attribute: THREE.BufferAttribute, i: number) => void) => {
    const original = head.getAttribute(name) as THREE.BufferAttribute
    const Numbers = original.array.constructor as new (length: number) => THREE.TypedArray
    const attribute = new THREE.BufferAttribute(new Numbers(count * original.itemSize), original.itemSize, original.normalized)
    for (let i = 0; i < count; i++) fill(attribute, i)
    shape.setAttribute(name, attribute)
  }
  const [column, row] = UNIFORM.helmet.swatch
  const middleOf = (c: number, r: number): [number, number] => [(c + 0.5) / COLUMNS, (r + 0.5) / ROWS]
  for (const name of Object.keys(head.attributes)) {
    if (name === 'position' || name === 'normal') continue
    if (name === 'uv' || name === 'uv1') like(name, (a, i) => a.setXY(i, ...middleOf(column, row)))
    else if (name === 'skinIndex') like(name, (a, i) => a.setXYZW(i, headBone, 0, 0, 0))
    else if (name === 'skinWeight') like(name, (a, i) => a.setXYZW(i, 1, 0, 0, 0))
    else if (name === 'tangent') like(name, (a, i) => a.setXYZW(i, 1, 0, 0, 1))
    else like(name, () => {}) // anything else: zeros
  }
  // Positions and normals as the head's are (plain decimals: the loader unpacked them).
  return shape
}

// ---- Poses, made by hand on top of an animation
//
// The bones turn about their joints, in the character's own directions (it
// faces +z): rotation.x below 0 swings a limb forward, and up past a quarter
// turn (Math.PI / 2); rotation.z swings it out to the side (above 0 for the
// left arm or leg, below 0 for the right).
//
// Kenney's characters are made like toys: a big head (from about halfway
// up) and short arms (shoulders at 0.4 of their height, hands at 0.29). So
// the hands never reach far: a salute brings the right hand up in front of
// the face, and arms held up stay below the head's sides.
export type Pose = 'salute' | 'jacks' | 'pushup' | 'flag' | 'drum' | 'binoculars'

// Set the bones for a pose. amount: for 'jacks', how far open (0 to 1); for
// 'pushup', how far the body leans forward from upright (radians), so the
// arms point straight down to the ground; for 'drum', how high the sticks are
// (0 on the drum, 1 up).
export function strikePose(bones: Partial<Record<BoneName, THREE.Bone>>, pose: Pose, amount = 0) {
  const set = (name: BoneName, x: number, z: number) => bones[name]?.rotation.set(x, 0, z)
  switch (pose) {
    case 'salute':
      set('arm-right', -2.5, 0.45) // up in front, toward the middle of the face
      break
    case 'jacks':
      set('arm-left', 0, amount * 2.1)
      set('arm-right', 0, -amount * 2.1)
      set('leg-left', 0, amount * 0.35)
      set('leg-right', 0, -amount * 0.35)
      break
    case 'pushup':
      set('arm-left', -amount, 0)
      set('arm-right', -amount, 0)
      break
    case 'flag':
      set('arm-right', -1.3, 0.15) // held out in front, the pole upright in the hand
      break
    case 'drum':
      set('arm-left', -1.0 - amount * 0.5, -0.25)
      set('arm-right', -1.0 - amount * 0.5, 0.25)
      break
    case 'binoculars':
      set('arm-left', -2.3, -0.4)
      set('arm-right', -2.3, 0.4)
      break
  }
}

// ---- The paint

// The soldiers' copy of a character material: the same, painted from a copy
// of the atlas with the uniform's olives in it. One for each material.
const paints = new Map<THREE.Material, THREE.Material>()
function uniformMaterial(original: THREE.Material): THREE.Material {
  let paint = paints.get(original)
  if (!paint) {
    const copy = (original as THREE.MeshStandardMaterial).clone()
    if (copy.map) {
      copy.map = repaintSwatches(
        copy.map,
        Object.values(UNIFORM).map(({ swatch: [column, row], color }) => ({ swatch: { column, row }, color, shading: true })),
      )
    }
    paint = copy
    paints.set(original, paint)
  }
  return paint
}

// ---- Making one

// Each kind's body and head, made once: by character and skin tone.
const looks = new Map<string, { body: THREE.BufferGeometry; head: THREE.BufferGeometry }>()

// A soldier: one of the five in uniform, with a random skin tone unless
// told (tone: 0 tan, 1 brown, 2 light). Null until the characters have loaded.
export function makeSoldier(options: { name?: string; tone?: number } = {}): Character | null {
  const name = options.name ?? SOLDIER_NAMES[Math.floor(Math.random() * SOLDIER_NAMES.length)]
  const tone = TONES[options.tone ?? Math.floor(Math.random() * TONES.length)]
  const soldier = makeCharacter({ name, outfit: 0 })
  if (!soldier?.body || !soldier.head) return soldier
  const kind = `${name} ${key(tone)}`
  let look = looks.get(kind)
  if (!look) {
    const headBone = soldier.head.skeleton.bones.findIndex((b) => b.name === 'head')
    look = {
      body: dressBody(soldier.body.geometry, soldier.body.skeleton.bones.map((b) => b.name), tone),
      head: dressHead(soldier.head.geometry, headBone, soldier.head.skeleton.boneInverses[headBone], tone),
    }
    looks.set(kind, look)
  }
  soldier.body.geometry = look.body
  soldier.head.geometry = look.head
  soldier.body.material = uniformMaterial(soldier.body.material as THREE.Material)
  soldier.head.material = uniformMaterial(soldier.head.material as THREE.Material)
  return soldier
}
