import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { loadAnimatedModel } from './modelLoading'

// The town's people: Kenney's Mini Characters (CC0), six women and six men,
// each rigged with its own walk, idle and sit animations. They load in the
// background; until they have (or if they can't), callers fall back to their
// own simple figures.
//
// A character is a copy of one model (bones and all, so each moves on its
// own) with an AnimationMixer, scaled to HEIGHT and facing +z.

export const HEIGHT = 0.24 // world units (a tile is 1): about a doorway tall, and narrow enough for the sidewalk (0.16 wide)
// The twelve, by name: 'female-a', 'male-a' … 'male-f' (their files are character-female-a.glb and so on).
export const CHARACTER_NAMES = ['a', 'b', 'c', 'd', 'e', 'f'].flatMap((l) => [`female-${l}`, `male-${l}`])
const url = (name: string) => `${import.meta.env.BASE_URL}models/people/character-${name}.glb`

// The animations the game plays (every character has all of these, and more).
export type Clip = 'static' | 'idle' | 'walk' | 'sprint' | 'sit'

// The bones the game can turn by hand, on top of an animation (a salute, an
// arm held out). Each turns about its joint: a shoulder, a hip, the neck.
// They have no turn of their own when the character stands as made, so
// rotation.x swings a limb forward or back, rotation.z out to the side.
export type BoneName = 'root' | 'torso' | 'head' | 'arm-left' | 'arm-right' | 'leg-left' | 'leg-right'
const BONE_NAMES: BoneName[] = ['root', 'torso', 'head', 'arm-left', 'arm-right', 'leg-left', 'leg-right']

interface Model {
  name: string
  scene: THREE.Object3D
  clips: THREE.AnimationClip[]
  scale: number
  outfits: THREE.BufferGeometry[] // the body's shape with its clothes in each set of colors (the first as made)
}

// Clothes in other colors, so the town isn't full of twins. The characters
// are painted from one picture of color swatches (an "atlas", 16 across and
// 4 down): each corner point of a model says which spot of the picture
// colors it (its "UV" coordinates, u across and v down, 0 to 1). The clothes
// use the bright swatches in the picture's third row, which come in pairs
// (a flat and a shaded one of each color): green, yellow, orange, red, blue,
// light blue and purple. Pointing the body's clothes at another pair changes
// their color, and the skin, hair (on the head) and grays stay as they were.
// Each outfit turns the seven pairs round by a different step: a blue shirt
// with red trousers might become a yellow shirt with light blue trousers.
const ATLAS = { columns: 16, rows: 4, clothesRow: 2, firstPair: 1, pairs: 7 }

export function outfit(body: THREE.BufferGeometry, step: number): THREE.BufferGeometry {
  const uv = body.getAttribute('uv')
  const moved = new Float32Array(uv.count * 2)
  for (let i = 0; i < uv.count; i++) {
    let u = uv.getX(i)
    const v = uv.getY(i)
    const row = Math.floor(v * ATLAS.rows)
    const pair = Math.floor(Math.floor(u * ATLAS.columns) / 2)
    if (row === ATLAS.clothesRow && pair >= ATLAS.firstPair) {
      const to = ((pair - ATLAS.firstPair + step) % ATLAS.pairs) + ATLAS.firstPair
      u += ((to - pair) * 2) / ATLAS.columns
    }
    moved[i * 2] = u
    moved[i * 2 + 1] = v
  }
  // A new geometry sharing everything with the body (its corner points,
  // bone weights and so on, on the graphics card too) but the colors' UVs.
  const copy = new THREE.BufferGeometry()
  copy.setIndex(body.getIndex())
  for (const [name, attribute] of Object.entries(body.attributes)) copy.setAttribute(name, attribute)
  copy.setAttribute('uv', new THREE.BufferAttribute(moved, 2))
  for (const group of body.groups) copy.addGroup(group.start, group.count, group.materialIndex)
  return copy
}

export interface Character {
  root: THREE.Group // add accessories (an umbrella, a hat) here, in the character's own units: HEIGHT tall, facing +z
  mixer: THREE.AnimationMixer
  play(name: Clip, fade?: number): void
  name: string // which of the twelve ('female-a' …)
  bones: Partial<Record<BoneName, THREE.Bone>>
  body: THREE.SkinnedMesh | null // the clothes and hands ('body-mesh')
  head: THREE.SkinnedMesh | null // the head and hair ('head-mesh')
  // Hang a thing on one of the bones (a drum on the torso), so it moves with
  // it. Build the thing in the character's own units (HEIGHT tall), from the
  // bone's joint.
  hold(bone: BoneName, thing: THREE.Object3D): void
}

// Which character to make, and dressed how (anything left out is picked at random).
export interface CharacterOptions {
  name?: string // one of CHARACTER_NAMES
  outfit?: number // which set of clothes' colors: 0 as made, up to 6 (see outfit)
}

let models: Model[] = []
let loading: Promise<void> | null = null

// Start loading (once); resolves when every model is in.
export function loadCharacters(): Promise<void> {
  loading ??= Promise.all(
    CHARACTER_NAMES.map(async (name) => {
      // The game's own loader: the files are packed (meshopt), and it unpacks them.
      const gltf = await loadAnimatedModel(url(name))
      // Measured standing (idle, skinned), not by the raw shapes, which are bigger.
      const pose = new THREE.AnimationMixer(gltf.scene)
      const idle = THREE.AnimationClip.findByName(gltf.animations, 'idle')
      if (idle) pose.clipAction(idle).play()
      pose.update(0)
      gltf.scene.updateMatrixWorld(true)
      gltf.scene.traverse((o) => o instanceof THREE.SkinnedMesh && o.skeleton.update())
      const box = new THREE.Box3().setFromObject(gltf.scene, true)
      pose.stopAllAction()
      pose.uncacheRoot(gltf.scene)
      const scale = HEIGHT / Math.max(0.01, box.max.y - box.min.y)
      gltf.scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          // No sun shadow: a soft smudge under their feet instead (PeopleView),
          // as a walking person is dear to draw twice over.
          o.castShadow = false
          o.receiveShadow = false
          // Skinned meshes move away from where they were modelled, so the
          // camera mustn't skip them for being "out of view" by where they
          // were (PeopleView skips whole people out of view instead).
          o.frustumCulled = false
        }
      })
      // Its outfits: the body as made, and with its clothes' colors turned round each step.
      const body = gltf.scene.getObjectByName('body-mesh') as THREE.SkinnedMesh | undefined
      const outfits = body ? Array.from({ length: ATLAS.pairs }, (_, step) => (step === 0 ? body.geometry : outfit(body.geometry, step))) : []
      return { name, scene: gltf.scene, clips: gltf.animations, scale, outfits }
    }),
  ).then((loaded) => {
    models = loaded
  })
  return loading
}

export function charactersReady(): boolean {
  return models.length > 0
}

// A new character: a random one of the twelve in a random outfit, unless
// options say which. Null until they've loaded (or for a name there isn't).
export function makeCharacter(options: CharacterOptions = {}): Character | null {
  if (models.length === 0) return null
  const model = options.name ? models.find((m) => m.name === options.name) : models[Math.floor(Math.random() * models.length)]
  if (!model) return null
  const body = cloneSkinned(model.scene)
  body.scale.setScalar(model.scale)
  // Dressed in one of its outfits.
  const clothes = (body.getObjectByName('body-mesh') as THREE.SkinnedMesh | undefined) ?? null
  if (clothes && model.outfits.length > 0) {
    const step = options.outfit ?? Math.floor(Math.random() * model.outfits.length)
    clothes.geometry = model.outfits[step % model.outfits.length]
  }
  const root = new THREE.Group()
  root.add(body)
  // The copy's own bones, found by name (the copy has its own skeleton).
  const bones: Partial<Record<BoneName, THREE.Bone>> = {}
  for (const name of BONE_NAMES) {
    const bone = body.getObjectByName(name)
    if (bone instanceof THREE.Bone) bones[name] = bone
  }
  const mixer = new THREE.AnimationMixer(body)
  const actions = new Map<string, THREE.AnimationAction>()
  let current: THREE.AnimationAction | null = null
  return {
    root,
    mixer,
    name: model.name,
    bones,
    body: clothes,
    head: (body.getObjectByName('head-mesh') as THREE.SkinnedMesh | undefined) ?? null,
    hold(bone, thing) {
      // The bones sit inside the model, which is shrunk to HEIGHT
      // (model.scale): a holder grown by as much again undoes that, so the
      // thing is in the character's units.
      const holder = new THREE.Group()
      holder.scale.setScalar(1 / model.scale)
      holder.add(thing)
      bones[bone]?.add(holder)
    },
    play(name, fade = 0.2) {
      let action = actions.get(name)
      if (!action) {
        const clip = THREE.AnimationClip.findByName(model.clips, name)
        if (!clip) return
        action = mixer.clipAction(clip)
        actions.set(name, action)
      }
      if (action === current) return
      action.reset().play()
      if (current) action.crossFadeFrom(current, fade, false)
      current = action
    },
  }
}

// Call when taking characters out of the scene for good. Each copy has its own
// skeleton, and the graphics card holds a little picture of its bones' places
// until told to let go; removing the model alone doesn't.
export function freeSkeletons(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose()
  })
}
