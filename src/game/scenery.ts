import * as THREE from 'three'
import { forest, nature, wildModel } from './buildings'
import { GRID_SIZE, tileToWorld, type Tile } from './grid'
import { nearMountain, underEastRange } from './terrain'
import { loadMeshParts, NATURE_GREENS } from './models'

// Trees, bushes, rocks and flowers scattered over land the town doesn't own
// yet, so the world around the town looks lived-in and colorful rather than
// empty. Purely decoration: it's never saved and never blocks anything, and
// it's cleared from a lot the moment the town buys it.
//
// In lawn mode it's the town's own grass instead: just tufts of long grass,
// a few flowers and the odd clump of mushrooms on tiles with nothing built.
//
// The models come from Kenney's Nature Kit (leafy, autumn and slim trees,
// bushes, flowers, grass, mushrooms, rocks, stumps) and Mini Forest pack
// (pines and boulders). Until they've loaded, or if they can't, the
// countryside has simple round trees, bushes and flowers instead.
//
// Everything is drawn with instancing: one mesh per kind of shape (per
// material), drawn many times with a different position each, which costs
// about as much as drawing one. Leaves get a green of their own per tree.

const CROWNS = ['#4caf50', '#3f9a45', '#66bb4a', '#2e8b57', '#f28cb1', '#f5a742'] // greens, with blossom and autumn trees
const BLOOMS = ['#ff5c8a', '#ffd23f', '#ffffff', '#b46cf0', '#ff7043', '#4fc3f7']
const LEAVES = ['#7ccf5a', '#6cc04a', '#8fd65f', '#5cb85c', '#a3d95a'] // the leafy trees' greens

// How many tiles past the world's east edge the countryside's scenery reaches
// (to the feet of the range of peaks there).
export const EAST_COUNTRY = 24

type Group = 'tree' | 'rock' | 'bush' | 'flower' | 'ground'
interface Kind {
  url: string
  node?: string // the model's part to draw (the Nature Kit's models are one named part)
  height: number
  group: Group
}
const n = (name: string, height: number, group: Group): Kind => ({ url: nature(name), node: name, height, group })
// Our own leafy trees and bushes (assets-src/cartoon/wild.js).
const leafy = (name: string, height: number, group: Group): Kind => ({ url: wildModel(name), node: undefined, height, group })
const KINDS = {
  pine: leafy('tree-pine', 1.5, 'tree'),
  tallPine: leafy('tree-pine', 2.1, 'tree'),
  boulders: { url: forest('rocks-low'), height: 0.42, group: 'rock' },
  leafy: leafy('tree-round', 1.5, 'tree'),
  oak: leafy('tree-round', 1.25, 'tree'),
  round: leafy('tree-round', 1.15, 'tree'),
  branchy: leafy('tree-round', 1.65, 'tree'),
  slim: leafy('tree-pine', 1.4, 'tree'),
  fallOak: n('tree_oak_fall', 1.25, 'tree'),
  fallBirch: n('tree_default_fall', 1.5, 'tree'),
  rock: n('rock_largeA', 0.3, 'rock'),
  stump: n('stump_old', 0.3, 'rock'),
  logs: n('log_stackLarge', 0.3, 'rock'),
  bush: leafy('bush', 0.4, 'bush'),
  shrub: leafy('bush', 0.3, 'bush'),
  red: n('flower_redA', 0.24, 'flower'),
  yellow: n('flower_yellowA', 0.24, 'flower'),
  purple: n('flower_purpleA', 0.24, 'flower'),
  grass: n('grass_large', 0.18, 'ground'),
  mushrooms: n('mushroom_redGroup', 0.2, 'ground'),
} satisfies Record<string, Kind>
type KindName = keyof typeof KINDS

// The kinds that grow in a lawn.
const LAWN_KINDS: KindName[] = ['grass', 'red', 'yellow', 'purple', 'mushrooms', 'bush', 'shrub', 'oak', 'round', 'leafy']
// In town (near buildings and roads), the spare grass is planted up: the small trees and bushes.
const TOWN_TREES: KindName[] = ['oak', 'round', 'leafy']
const TOWN_BUSHES: KindName[] = ['bush', 'shrub']

// Which kinds a roll can pick, with how often.
const TREES: [KindName, number][] = [['pine', 3], ['tallPine', 2], ['leafy', 3], ['oak', 3], ['round', 2], ['branchy', 2], ['slim', 2], ['fallOak', 1], ['fallBirch', 1]]
const ROCKS: [KindName, number][] = [['boulders', 2], ['rock', 2], ['stump', 1], ['logs', 1]]
// On the mountainsides: pine woods and scree.
const MOUNTAIN_TREES: [KindName, number][] = [['pine', 4], ['tallPine', 4], ['slim', 1]]
const MOUNTAIN_ROCKS: [KindName, number][] = [['boulders', 3], ['rock', 2]]
const BUSHES: [KindName, number][] = [['bush', 2], ['shrub', 1]]
const FLOWERS: KindName[] = ['red', 'yellow', 'purple']

export interface Part {
  geometry: THREE.BufferGeometry
  material: THREE.MeshStandardMaterial
  leaves: boolean // painted a green per copy
}

// Fall on the leaves (0 green to 1 turned): one value for every model's
// leaves, in the countryside, on lawns and in the wilds (Scenery.setFall
// sets it). Parts that aren't leaves get noFall, which stays 0, so every part
// can share the same shader.
const fallUniform = { value: 0 }
const noFall = { value: 0 }
// The shader's autumn: a leaf's green becomes orange or gold just as light or
// dark (its brightness times a warm color), so the trees keep their shading
// and their variety.
const AUTUMN = 'diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * vec3(2.2, 0.85, 0.16), fall);'
// The round trees' crowns in fall, taken in turn.
const AUTUMN_CROWNS = ['#d9822b', '#c4512d', '#e3b23c', '#b5662a'].map((c) => new THREE.Color(c))

// A nature model's parts, sized to its height and standing on the ground at
// its middle. snow (0 to 1) whitens them, by a shader tweak (tinting can't
// make the textured ones lighter), and in fall the leaves turn (fallUniform).
// Leaves come out white, to be painted a green per copy.
export async function loadStanding(url: string, node: string | undefined, height: number, snow: { value: number }): Promise<Part[]> {
  const parts = await loadMeshParts(url, node)
  const box = new THREE.Box3()
  for (const p of parts) {
    p.geometry.computeBoundingBox()
    box.union(p.geometry.boundingBox!)
  }
  const center = box.getCenter(new THREE.Vector3())
  const scale = height / (box.max.y - box.min.y)
  return parts.map(({ geometry, material }) => {
    geometry.translate(-center.x, -box.min.y, -center.z).scale(scale, scale, scale)
    const leaves = NATURE_GREENS.has(material.name)
    const m = (material as THREE.MeshStandardMaterial).clone()
    if (leaves) m.color.set('#ffffff')
    m.onBeforeCompile = (shader) => {
      shader.uniforms.snow = snow
      shader.uniforms.fall = leaves ? fallUniform : noFall
      // Autumn first, then snow on top.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float snow;\nuniform float fall;')
        .replace('#include <color_fragment>', `#include <color_fragment>\n${AUTUMN}\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.94, 0.96, 0.99), snow);`)
    }
    return { geometry, material: m, leaves }
  })
}

// The same "random" choice for a tile every time (so scenery doesn't shuffle
// when the land changes).
function noise(x: number, z: number, salt: number): number {
  let h = Math.imul(x * 374761393 + z * 668265263 + salt * 2246822519, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// Smooth "random" rises and dips over the land, from 0 to 1: a random value at
// each corner of a coarse grid of cells (`cell` tiles wide), blended smoothly
// in between ("value noise"). Woods and meadows follow it, so they come in
// patches the way they do in real countryside, instead of being sprinkled
// evenly like confetti.
export function patchNoise(x: number, z: number, cell: number, salt: number): number {
  const gx = x / cell
  const gz = z / cell
  const x0 = Math.floor(gx)
  const z0 = Math.floor(gz)
  // smoothstep, so the blend eases in and out with no creases along the grid.
  const sx = (gx - x0) ** 2 * (3 - 2 * (gx - x0))
  const sz = (gz - z0) ** 2 * (3 - 2 * (gz - z0))
  const a = noise(x0, z0, salt)
  const b = noise(x0 + 1, z0, salt)
  const c = noise(x0, z0 + 1, salt)
  const d = noise(x0 + 1, z0 + 1, salt)
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz
}

// Where the woods are (1: deep in a grove) and where the meadows are (1: a
// field of flowers), each a big wave of patches with smaller ones on top.
export const woodland = (x: number, z: number) => patchNoise(x, z, 7, 101) * 0.65 + patchNoise(x, z, 3, 102) * 0.35
export const meadow = (x: number, z: number) => patchNoise(x, z, 6, 201) * 0.7 + patchNoise(x, z, 2.5, 202) * 0.3

// 0 below edge0, 1 above edge1, easing in between.
const ease = (edge0: number, edge1: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function pick(options: [KindName, number][], roll: number): KindName {
  const total = options.reduce((sum, [, weight]) => sum + weight, 0)
  let at = roll * total
  for (const [kind, weight] of options) {
    if ((at -= weight) < 0) return kind
  }
  return options[options.length - 1][0]
}

interface Placed {
  at: THREE.Vector3
  size: number
  turn: number
  green: THREE.Color
}

export class Scenery {
  private group = new THREE.Group()
  private crowns: THREE.InstancedMesh | null = null
  private crownColors: THREE.Color[] = []
  private bushes: THREE.InstancedMesh | null = null
  private snow = 0
  private fall = 0 // how far the leaves have turned (setFall)
  private trees: Placed[] = [] // round trees (their crowns sway)
  private swaying: { mesh: THREE.InstancedMesh; placed: Placed[] }[] = []
  private models: Partial<Record<KindName, Part[]>> = {}
  // Snow on the models: a shader tweak that whitens them (tinting can't make
  // the textured ones lighter).
  private snowUniform = { value: 0 }
  private lastOpen: ((tile: Tile) => boolean) | null = null
  private lawn: boolean
  private lastTown: (tile: Tile) => boolean = () => false
  private kinds: KindName[]

  constructor(scene: THREE.Scene, { lawn = false } = {}) {
    this.lawn = lawn
    this.kinds = lawn ? LAWN_KINDS : (Object.keys(KINDS) as KindName[])
    scene.add(this.group)
    void Promise.all(this.kinds.map(async (kind) => (this.models[kind] = await this.load(KINDS[kind]))))
      .then(() => {
        if (this.lastOpen) this.rebuild(this.lastOpen, this.lastTown)
      })
      .catch((err) => console.warn("Couldn't load the countryside models; it keeps its round trees", err))
  }

  private load(kind: Kind): Promise<Part[]> {
    return loadStanding(kind.url, kind.node, kind.height, this.snowUniform)
  }

  // Scatter scenery on every tile where open(tile) is true.
  // town (lawn mode): is this tile in town, by buildings or roads? There the
  // spare grass is planted up with bushes, small trees and flowers.
  rebuild(open: (tile: Tile) => boolean, town: (tile: Tile) => boolean = () => false) {
    this.lastOpen = open
    this.lastTown = town
    for (const child of [...this.group.children]) {
      const mesh = child as THREE.InstancedMesh
      // The models' shapes and materials are shared and kept; the rest are ours to free.
      if (!mesh.userData.shared) {
        mesh.geometry.dispose()
        ;(mesh.material as THREE.Material).dispose()
      }
      mesh.dispose()
      this.group.remove(mesh)
    }

    const loaded = Object.keys(this.models).length === this.kinds.length
    const trees: (Placed & { color: string })[] = []
    const placed = new Map<KindName, Placed[]>()
    const put = (kind: KindName, p: Placed) => {
      const list = placed.get(kind) ?? []
      list.push(p)
      placed.set(kind, list)
    }
    const bushes: { at: THREE.Vector3; size: number }[] = []
    const flowers: { at: THREE.Vector3; color: string }[] = []
    // The countryside also carries on past the world's east edge, up to the
    // range of peaks there (terrain.ts EAST_RANGE): open() says where.
    const right = this.lawn ? GRID_SIZE : GRID_SIZE + EAST_COUNTRY
    for (let x = 0; x < right; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        if (!open({ x, z })) continue
        if (this.lawn) {
          if (loaded) {
            if (town({ x, z })) this.townTile(x, z, put)
            else this.lawnTile(x, z, put)
          }
          continue
        }
        const mountainside = nearMountain({ x, z }, 2.5) || (x >= GRID_SIZE && underEastRange({ x, z }, 3.5))
        // What grows here: trees mostly in groves, bushes round their edges,
        // flowers in meadows, a few rocks anywhere. Near the mountains, pine woods.
        const wood = woodland(x, z)
        const field = meadow(x, z)
        const chance = mountainside
          ? { tree: 0.16, rock: 0.05, bush: 0.04, flowers: 0.02, grass: 0.05 }
          : {
              tree: 0.012 + 0.3 * ease(0.52, 0.8, wood),
              rock: 0.004,
              bush: 0.003 + 0.02 * ease(0.42, 0.6, wood) * (1 - ease(0.7, 0.85, wood)),
              flowers: 0.08 * ease(0.6, 0.85, field) * (1 - ease(0.5, 0.7, wood)),
              grass: 0.004 + 0.012 * ease(0.45, 0.7, field),
            }
        let roll = noise(x, z, 1)
        const c = tileToWorld({ x, z })
        const jitter = new THREE.Vector3(noise(x, z, 2) - 0.5, 0, noise(x, z, 3) - 0.5).multiplyScalar(0.5)
        const at = c.clone().add(jitter)
        const size = 0.75 + noise(x, z, 4) * 0.5
        const turn = noise(x, z, 6) * Math.PI * 2
        const green = new THREE.Color(LEAVES[Math.floor(noise(x, z, 5) * LEAVES.length)])
        // One roll picks at most one thing, each with its own chance.
        if ((roll -= chance.tree) < 0) {
          if (loaded) put(pick(mountainside ? MOUNTAIN_TREES : TREES, noise(x, z, 7)), { at, size, turn, green })
          else trees.push({ at, size, turn, green, color: CROWNS[Math.floor(noise(x, z, 5) * CROWNS.length)] })
        } else if ((roll -= chance.rock) < 0) {
          if (loaded) put(pick(mountainside ? MOUNTAIN_ROCKS : ROCKS, noise(x, z, 7)), { at, size: 0.7 + noise(x, z, 4) * 0.7, turn, green })
        } else if ((roll -= chance.bush) < 0) {
          if (loaded) put(pick(BUSHES, noise(x, z, 7)), { at, size: 0.8 + noise(x, z, 4) * 0.5, turn, green })
          else bushes.push({ at, size: 0.6 + noise(x, z, 4) * 0.4 })
        } else if ((roll -= chance.flowers) < 0) {
          // A little patch of flowers. Neighboring patches share a color, so a
          // meadow is a drift of one or two colors rather than confetti.
          const k = Math.min(FLOWERS.length - 1, Math.floor(patchNoise(x, z, 5, 301) * FLOWERS.length))
          const color = BLOOMS[Math.min(BLOOMS.length - 1, Math.floor(patchNoise(x, z, 5, 302) * BLOOMS.length))]
          // Seven flowers close together, so each patch reads as a clump of color.
          for (let i = 0; i < 7; i++) {
            const offset = new THREE.Vector3(noise(x, z, 10 + i) - 0.5, 0, noise(x, z, 20 + i) - 0.5).multiplyScalar(0.5)
            if (loaded) put(FLOWERS[k], { at: c.clone().add(offset), size: 0.85 + noise(x, z, 30 + i) * 0.4, turn: noise(x, z, 40 + i) * 6.3, green })
            else flowers.push({ at: c.clone().add(offset), color })
          }
        } else if ((roll -= chance.grass) < 0 && loaded) {
          // Tufts of long grass, and now and then a clump of mushrooms.
          put(noise(x, z, 7) < 0.12 ? 'mushrooms' : 'grass', { at, size: 0.8 + noise(x, z, 4) * 0.5, turn, green })
        }
      }
    }

    const matrix = new THREE.Matrix4()
    const place = (mesh: THREE.InstancedMesh, i: number, at: THREE.Vector3, scale: number, y: number) => {
      matrix.compose(at.clone().setY(y * scale), new THREE.Quaternion(), new THREE.Vector3(scale, scale, scale))
      mesh.setMatrixAt(i, matrix)
    }
    const instanced = (geometry: THREE.BufferGeometry, color: string, count: number) => {
      const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.45 }), Math.max(1, count))
      mesh.count = count
      mesh.castShadow = true
      mesh.receiveShadow = true
      this.group.add(mesh)
      return mesh
    }

    // The round trees (before the models load): a trunk and a crown in its own color.
    const trunks = instanced(new THREE.CylinderGeometry(0.07, 0.09, 0.5, 6), '#8a5a36', trees.length)
    const crowns = instanced(new THREE.IcosahedronGeometry(0.38, 0), '#ffffff', trees.length)
    trees.forEach((t, i) => {
      place(trunks, i, t.at, t.size, 0.25)
      place(crowns, i, t.at, t.size, 0.75)
      crowns.setColorAt(i, new THREE.Color(t.color))
    })

    // The models, standing on the ground, each turned its own way.
    this.swaying = []
    for (const [kind, list] of placed) {
      const group = KINDS[kind].group
      for (const part of this.models[kind] ?? []) {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, list.length)
        mesh.userData.shared = true
        mesh.castShadow = group !== 'flower' && group !== 'ground'
        mesh.receiveShadow = true
        list.forEach((p, i) => {
          mesh.setMatrixAt(i, this.standing(p, 0, 0))
          if (part.leaves) mesh.setColorAt(i, p.green)
        })
        if (group === 'flower' || group === 'ground') mesh.userData.flowers = true
        this.group.add(mesh)
        if (group === 'tree') this.swaying.push({ mesh, placed: list })
      }
    }
    const bush = instanced(new THREE.IcosahedronGeometry(0.25, 0), '#57a84a', bushes.length)
    bushes.forEach((b, i) => place(bush, i, b.at, b.size, 0.15))
    const blooms = instanced(new THREE.IcosahedronGeometry(0.07, 0), '#ffffff', flowers.length)
    blooms.castShadow = false
    flowers.forEach((f, i) => {
      place(blooms, i, f.at, 1, 0.07)
      blooms.setColorAt(i, new THREE.Color(f.color))
    })
    for (const mesh of [crowns, blooms]) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    blooms.userData.flowers = true
    this.crowns = crowns
    this.trees = trees
    this.crownColors = trees.map((t) => new THREE.Color(t.color))
    this.bushes = bush
    this.setSnow(this.snow)
  }

  // A spare tile in town: most get something, so the town's grass looks
  // planted and cared for rather than an empty field between the buildings:
  // a clump of bushes, a small tree, a patch of flowers or a tuft of grass.
  private townTile(x: number, z: number, put: (kind: KindName, p: Placed) => void) {
    const roll = noise(x, z, 11)
    const c = tileToWorld({ x, z })
    const green = new THREE.Color(LEAVES[Math.floor(noise(x, z, 5) * LEAVES.length)])
    const spot = (salt: number, spread: number) => c.clone().add(new THREE.Vector3(noise(x, z, salt) - 0.5, 0, noise(x, z, salt + 1) - 0.5).multiplyScalar(spread))
    if (roll < 0.18) {
      for (let i = 0; i < 2; i++) put(TOWN_BUSHES[Math.floor(noise(x, z, 90 + i) * TOWN_BUSHES.length)], { at: spot(20 + i * 2, 0.6), size: 0.6 + noise(x, z, 30 + i) * 0.35, turn: noise(x, z, 40 + i) * 6.3, green })
    } else if (roll < 0.3) {
      put(TOWN_TREES[Math.floor(noise(x, z, 91) * TOWN_TREES.length)], { at: spot(24, 0.4), size: 0.45 + noise(x, z, 32) * 0.2, turn: noise(x, z, 42) * 6.3, green })
    } else if (roll < 0.52) {
      const kind = FLOWERS[Math.floor(noise(x, z, 13) * FLOWERS.length)]
      for (let i = 0; i < 6; i++) put(kind, { at: spot(50 + i * 2, 0.55), size: 0.75 + noise(x, z, 60 + i) * 0.35, turn: noise(x, z, 70 + i) * 6.3, green })
    } else if (roll < 0.64) {
      put('grass', { at: spot(80, 0.7), size: 0.7 + noise(x, z, 82) * 0.3, turn: noise(x, z, 81) * 6.3, green })
    }
  }

  // A lawn tile: now and then a tuft of long grass, a few flowers (where the
  // meadow patches are), or mushrooms. Sparing, so a lawn looks mown, not speckled.
  private lawnTile(x: number, z: number, put: (kind: KindName, p: Placed) => void) {
    const roll = noise(x, z, 11)
    // Flowers (0.13 to 0.19) only in the lawn's meadow patches.
    if (roll >= 0.13 && roll < 0.19 && meadow(x, z) < 0.6) return
    // Half as many grass tufts (0.065 to 0.13 grow nothing), and fewer mushrooms.
    if ((roll >= 0.065 && roll < 0.13) || roll > 0.195) return
    const c = tileToWorld({ x, z })
    const green = new THREE.Color(LEAVES[Math.floor(noise(x, z, 5) * LEAVES.length)])
    const spot = (salt: number, spread: number) => c.clone().add(new THREE.Vector3(noise(x, z, salt) - 0.5, 0, noise(x, z, salt + 1) - 0.5).multiplyScalar(spread))
    if (roll < 0.13) {
      // A tuft or two of grass.
      for (let i = 0; i < 1 + Math.floor(noise(x, z, 12) * 2); i++) put('grass', { at: spot(20 + i * 2, 0.8), size: 0.55 + noise(x, z, 30 + i) * 0.35, turn: noise(x, z, 40 + i) * 6.3, green })
    } else if (roll < 0.19) {
      // Three flowers of one color.
      const kind = FLOWERS[Math.floor(noise(x, z, 13) * FLOWERS.length)]
      for (let i = 0; i < 3; i++) put(kind, { at: spot(50 + i * 2, 0.6), size: 0.6 + noise(x, z, 60 + i) * 0.3, turn: noise(x, z, 70 + i) * 6.3, green })
    } else {
      put('mushrooms', { at: spot(80, 0.5), size: 0.6, turn: noise(x, z, 81) * 6.3, green })
    }
  }

  // A model standing at its spot: turned, sized, and leaning a little from
  // its base (for the breeze).
  private standing(p: Placed, leanX: number, leanZ: number): THREE.Matrix4 {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(leanX, p.turn, leanZ))
    return new THREE.Matrix4().compose(p.at, q, new THREE.Vector3(p.size, p.size, p.size))
  }

  // A gentle breeze: every tree leans a little this way and that.
  sway(seconds: number) {
    if (!this.crowns) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    this.trees.forEach((t, i) => {
      e.set(Math.sin(seconds * 1.1 + i) * 0.05, 0, Math.cos(seconds * 0.9 + i * 1.3) * 0.05)
      m.compose(t.at.clone().setY(0.75 * t.size), q.setFromEuler(e), new THREE.Vector3(t.size, t.size, t.size))
      this.crowns!.setMatrixAt(i, m)
    })
    this.crowns.instanceMatrix.needsUpdate = true
    for (const { mesh, placed } of this.swaying) {
      placed.forEach((p, i) => mesh.setMatrixAt(i, this.standing(p, Math.sin(seconds * 0.9 + i) * 0.025, Math.cos(seconds * 0.7 + i * 1.7) * 0.025)))
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  // Fall: the leaves turn (0 green to 1 orange and gold; seasons.ts's
  // leafTurn). The models' leaves follow one shared value; the round trees'
  // crowns are repainted, only when it changes. No new meshes, so no new draw
  // calls.
  setFall(amount: number) {
    fallUniform.value = amount
    if (amount === this.fall) return
    this.fall = amount
    this.paintCrowns()
  }

  // The round trees' crowns: their own green, turned by fall, whitened by snow.
  private paintCrowns() {
    if (!this.crowns) return
    const white = new THREE.Color('#f4f8fb')
    this.crownColors.forEach((c, i) => this.crowns!.setColorAt(i, c.clone().lerp(AUTUMN_CROWNS[i % AUTUMN_CROWNS.length], this.fall).lerp(white, this.snow * 0.8)))
    if (this.crowns.instanceColor) this.crowns.instanceColor.needsUpdate = true
  }

  // Snow (winter): trees, rocks and bushes turn white (by how much snow, 0 to
  // 1), and the flowers and grass are buried.
  setSnow(amount: number) {
    this.snow = amount
    this.snowUniform.value = amount * 0.75
    const white = new THREE.Color('#f4f8fb')
    this.paintCrowns()
    if (this.bushes) (this.bushes.material as THREE.MeshStandardMaterial).color.set('#57a84a').lerp(white, amount * 0.8)
    for (const child of this.group.children) if (child.userData.flowers) child.visible = amount < 0.5
  }
}
