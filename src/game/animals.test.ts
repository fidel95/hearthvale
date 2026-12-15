import { describe, expect, it } from 'vitest'
import { packAnimalsFor } from './AnimalView'
import { BUILDINGS_BY_ID } from './buildings'

// Test plan: the farm animals' files (Models and download size, in
// docs/TESTING.md). Quaternius's Farm Animals came as .fbx files;
// assets-src/blender/animals.py turned them into .glb files, which load like
// every other model, so the game no longer needs three.js's FBX loader.

// Every .glb under public/models/animals/, as text (`?raw`). A .glb starts
// with a description of the model in JSON (its parts, materials and
// animations), followed by the binary data; only the JSON is read here.
const ANIMAL_FILES = import.meta.glob<string>('/public/models/animals/*.glb', { query: '?raw', import: 'default', eager: true })
const PACK_FILES = Object.keys(import.meta.glob('/public/models/animals/*'))
const SOURCE = import.meta.glob<string>(['/src/**/*.ts', '!/src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true })

interface GltfJson {
  animations?: { name: string }[]
  meshes: { primitives: { attributes: Record<string, number> }[] }[]
  materials: { name: string; alphaMode?: string; doubleSided?: boolean; pbrMetallicRoughness?: { baseColorFactor?: number[] } }[]
}

// The JSON at the start of a .glb: from its opening '{"asset"' (a "{" could
// also turn up in the few bytes before it, which give its length) to the "}"
// that closes it, counting braces (and skipping any inside quoted text).
function glbJson(raw: string): GltfJson {
  const start = raw.indexOf('{"asset"')
  let depth = 0
  let quoted = false
  for (let i = start; i < raw.length; i++) {
    const c = raw[i]
    if (quoted) {
      if (c === '\\') i++ // skip the escaped character
      else if (c === '"') quoted = false
    } else if (c === '"') quoted = true
    else if (c === '{') depth++
    else if (c === '}' && --depth === 0) return JSON.parse(raw.slice(start, i + 1))
  }
  throw new Error('No JSON found')
}

const animal = (file: string) => glbJson(ANIMAL_FILES[`/public/models/animals/${file}.glb`])

describe('Farm animals', () => {
  it('comes as a .glb for each of the pack animals, and no .fbx is left', () => {
    expect(Object.keys(ANIMAL_FILES).sort()).toEqual(['Cow', 'Horse', 'Pig', 'Pug', 'Sheep'].map((f) => `/public/models/animals/${f}.glb`))
    expect(PACK_FILES.filter((f) => f.toLowerCase().endsWith('.fbx'))).toEqual([])
  })

  it('keeps the animations the game plays, named plainly', () => {
    // AnimalView plays Idle, and WalkSlow when an animal has one.
    for (const file of ['Pig', 'Sheep', 'Pug']) expect(animal(file).animations?.map((a) => a.name)).toEqual(['Idle'])
    for (const file of ['Cow', 'Horse']) expect(animal(file).animations?.map((a) => a.name).sort()).toEqual(['Idle', 'WalkSlow'])
  })

  it('moves each point with at most 4 bones', () => {
    // A second set of bones (JOINTS_1, WEIGHTS_1) would mean more than 4.
    for (const file of ['Cow', 'Horse', 'Pig', 'Pug', 'Sheep']) {
      const attributes = animal(file).meshes.flatMap((m) => m.primitives.map((p) => Object.keys(p.attributes)))
      expect(attributes.length, file).toBeGreaterThan(0)
      for (const names of attributes) {
        expect(names, file).toContain('JOINTS_0')
        expect(names, file).not.toContain('JOINTS_1')
        expect(names, file).not.toContain('WEIGHTS_1')
      }
    }
  })

  it('draws them solid, outsides only, as before', () => {
    // Blender read the pack's "transparency" setting as fully see-through:
    // the animals were invisible (all but their shadows) until animals.py
    // made them solid again.
    for (const file of ['Cow', 'Horse', 'Pig', 'Pug', 'Sheep']) {
      for (const m of animal(file).materials) {
        expect(m.alphaMode ?? 'OPAQUE', `${file} ${m.name}`).toBe('OPAQUE')
        expect(m.pbrMetallicRoughness?.baseColorFactor?.[3] ?? 1, `${file} ${m.name}`).toBe(1)
        expect(m.doubleSided ?? false, `${file} ${m.name}`).toBe(false)
      }
    }
  })

  it('leaves the FBX loader out of the game', () => {
    for (const [file, text] of Object.entries(SOURCE)) expect(text, file).not.toMatch(/FBXLoader/)
  })
})

describe('Loading farm animals only when a pen needs them', () => {
  const pen = (id: string) => BUILDINGS_BY_ID.get(id)!

  it('loads nothing for a town without pens', () => {
    expect([...packAnimalsFor([pen('cottage')])]).toEqual([])
    expect([...packAnimalsFor([])]).toEqual([])
  })

  it('loads nothing for chickens, which are a model of their own', () => {
    expect([...packAnimalsFor([pen('chicken-coop')])]).toEqual([])
  })

  it("loads each pen's animal, and its companion", () => {
    expect([...packAnimalsFor([pen('pig-pen')])]).toEqual(['pig'])
    expect([...packAnimalsFor([pen('cow-pasture')])].sort()).toEqual(['cow', 'horse'])
    expect([...packAnimalsFor([pen('sheep-meadow')])].sort()).toEqual(['dog', 'sheep'])
  })

  it('loads each animal once, however many pens want it', () => {
    expect([...packAnimalsFor([pen('pig-pen'), pen('pig-pen'), pen('chicken-coop')])]).toEqual(['pig'])
  })
})
