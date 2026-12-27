import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Round cartoon people, drawn over the characters' bones so their walk, idle
// and sit animations still play. Each look is one shape following the
// skeleton (each corner follows just one bone), shared by everyone who wears
// it. Sizes are in the character models' own units (about 0.78 tall, facing
// +z, arms straight out to the sides as they were rigged).

// How tall they stand, feet to the top of the hair.
export const ROUND_HEIGHT = 0.78

export interface Uniform {
  shirt: string
  trousers: string
  helmet: string
  skin?: string
}

const SKIN = ['#ffd2ae', '#f2b98c', '#d99a6c', '#a86f4a', '#7c4f34']
const HAIR = ['#4a2f22', '#2c2a30', '#c8793a', '#f0c45a', '#8a4a2a', '#b8b4b0']
const SHIRT = ['#e8483f', '#3f8fe0', '#f7b731', '#3fb56b', '#a06be0', '#ff7aa2', '#2fc4c0']
const TROUSERS = ['#34508f', '#5a5e6a', '#7a5236', '#2f6f6a', '#8a3f5c']

export const roundMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })
const looks = new Map<string, THREE.BufferGeometry>()

export function roundPerson(boneNames: string[], name: string, outfit: number, uniform?: Uniform): THREE.BufferGeometry {
  const key = `${name} ${outfit} ${uniform ? uniform.shirt + uniform.skin : ''} ${boneNames.join()}`
  let look = looks.get(key)
  if (look) return look

  const woman = name.startsWith('female')
  const who = (name.charCodeAt(name.length - 1) - 97) * 2 + (woman ? 0 : 1) // 0 to 11
  const skin = uniform?.skin ?? SKIN[who % SKIN.length]
  const hair = HAIR[who % HAIR.length]
  const shirt = uniform?.shirt ?? SHIRT[(who + outfit) % SHIRT.length]
  const trousers = uniform?.trousers ?? TROUSERS[(who + outfit) % TROUSERS.length]

  const parts: THREE.BufferGeometry[] = []
  const add = (bone: string, shape: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => {
    shape.translate(x, y, z)
    shape.deleteAttribute('uv')
    const corners = shape.attributes.position.count
    const paint = new THREE.Color(color)
    const colors = new Float32Array(corners * 3)
    const bones = new Uint16Array(corners * 4)
    const weights = new Float32Array(corners * 4)
    for (let i = 0; i < corners; i++) {
      paint.toArray(colors, i * 3)
      bones[i * 4] = Math.max(0, boneNames.indexOf(bone))
      weights[i * 4] = 1
    }
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    shape.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4))
    shape.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4))
    parts.push(shape)
  }
  const ball = (bone: string, color: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx) =>
    add(bone, new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz), color, x, y, z)

  // Legs and shoes (hips at 0.18 up).
  for (const [bone, x] of [['leg-left', 0.075], ['leg-right', -0.075]] as const) {
    add(bone, new THREE.CapsuleGeometry(0.052, 0.1, 4, 10), trousers, x, 0.11, -0.02)
    ball(bone, '#4a3428', x, 0.035, 0.015, 0.062, 0.038, 0.09)
  }
  // Body: a round top over the hips.
  add('torso', new THREE.CapsuleGeometry(0.115, 0.07, 6, 16), shirt, 0, 0.27, -0.015)
  ball('torso', trousers, 0, 0.19, -0.015, 0.112, 0.055, 0.112)
  // Arms, straight out from the shoulders (the animations bring them down).
  for (const [bone, side] of [['arm-left', 1], ['arm-right', -1]] as const) {
    add(bone, new THREE.CapsuleGeometry(0.043, 0.13, 4, 10).rotateZ(Math.PI / 2), shirt, side * 0.18, 0.29, -0.017)
    ball(bone, skin, side * 0.3, 0.29, -0.017, 0.048)
  }
  // A big round head, with eyes, a nose and a smile.
  ball('head', skin, 0, 0.535, 0, 0.21, 0.2, 0.195)
  for (const side of [-1, 1]) {
    ball('head', '#ffffff', side * 0.075, 0.545, 0.172, 0.043, 0.05, 0.02)
    ball('head', '#2c2a30', side * 0.072, 0.54, 0.192, 0.025, 0.031, 0.01)
    ball('head', '#ffffff', side * 0.064, 0.553, 0.201, 0.008)
    ball('head', skin, side * 0.208, 0.52, 0, 0.03, 0.045, 0.03)
    ball('head', '#f58f8f', side * 0.128, 0.485, 0.152, 0.03, 0.018, 0.01)
  }
  ball('head', skin, 0, 0.498, 0.196, 0.024, 0.02, 0.022)
  add('head', new THREE.TorusGeometry(0.038, 0.007, 6, 12, Math.PI).rotateZ(Math.PI), '#8a3f45', 0, 0.467, 0.183)
  if (uniform) {
    add('head', new THREE.SphereGeometry(0.228, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), uniform.helmet, 0, 0.55, -0.005)
    add('head', new THREE.TorusGeometry(0.22, 0.016, 8, 24).rotateX(Math.PI / 2), uniform.helmet, 0, 0.608, -0.005)
  } else {
    // Hair: a cap tipped back off the face, then each one's own style.
    add('head', new THREE.SphereGeometry(0.222, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.5), hair, 0, 0.545, -0.008)
    const style = Math.floor(who / 2) % 3
    if (woman) {
      if (style === 0) ball('head', hair, 0, 0.74, -0.07, 0.095) // a bun
      else if (style === 1) for (const side of [-1, 1]) ball('head', hair, side * 0.22, 0.52, -0.07, 0.085) // bunches
      else ball('head', hair, 0, 0.47, -0.11, 0.19, 0.2, 0.11) // long
    } else if (style === 1) ball('head', hair, 0.02, 0.74, 0.07, 0.11, 0.055, 0.09) // a quiff
    else if (style === 2) {
      // A cap in the trousers' color.
      add('head', new THREE.SphereGeometry(0.232, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.36), trousers, 0, 0.55, -0.008)
      ball('head', trousers, 0, 0.66, 0.19, 0.11, 0.018, 0.09)
    }
  }

  look = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  looks.set(key, look)
  return look
}
