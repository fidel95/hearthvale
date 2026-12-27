import * as THREE from 'three'
import { makeCharacter, type BoneName, type Character } from './characters'

// Soldiers for the Army Base (ArmyView.ts): townspeople (characters.ts) in
// olive with a helmet (roundPeople.ts), so the squad is drawn, sized and
// animated like everyone else in town.

// Five of the twelve characters, by name (characters.ts CHARACTER_NAMES).
export const SOLDIER_NAMES = ['female-b', 'male-c', 'female-d', 'male-d', 'male-a']
// The skin tones a soldier can have: light, tan and brown.
export const TONES = ['#ffd2ae', '#d99a6c', '#8a5a3c']
export const UNIFORM = { shirt: '#6b7a3a', trousers: '#4f5a2e', helmet: '#56622f' }

// ---- Poses
//
// Turning a limb's bone: rotation.x swings it forward (below 0) or back,
// rotation.z swings it out to the side (above 0 for the left arm or leg,
// below 0 for the right).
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

// ---- Making one

// A soldier: one of the five in uniform, with a random skin tone unless
// told (tone: 0, 1 or 2). Null until the characters have loaded.
export function makeSoldier(options: { name?: string; tone?: number } = {}): Character | null {
  const name = options.name ?? SOLDIER_NAMES[Math.floor(Math.random() * SOLDIER_NAMES.length)]
  const skin = TONES[options.tone ?? Math.floor(Math.random() * TONES.length)]
  return makeCharacter({ name, outfit: 0, uniform: { ...UNIFORM, skin } })
}
