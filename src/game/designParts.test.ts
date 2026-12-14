import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Kit } from './kit'
import { buildDesign, buildPart, GROUPS, isPaint, KINDS, LIBRARY, partValues, repeatOf } from './designParts'
import { designBuildingTypes, designId, designLooks, designModel, designProblem, type Design, type Part } from './designs'

// The Design Studio's parts (designParts.ts) and the design files the game
// reads (designs.ts).

// The box round everything a kit built.
function bounds(kit: Kit): THREE.Box3 {
  const box = new THREE.Box3()
  kit.build().traverse((o) => {
    if (o instanceof THREE.Mesh) box.expandByObject(o)
  })
  return box
}

const part = (kind: string, more: Partial<Part> = {}): Part => ({ id: 1, kind, x: 0, y: 0, z: 0, turn: 0, values: {}, ...more })

const design = (more: Partial<Design> = {}): Design => ({ format: 1, id: 'test-design', name: 'Test design', size: { x: 1, z: 1 }, parts: [], ...more })

describe('Kit.within', () => {
  it('moves and turns what is drawn inside it', () => {
    // A box 0.4 wide (x) and 0.1 deep (z), moved to x = 2 and turned a quarter.
    const kit = new Kit()
    kit.within(2, 0.5, 0, Math.PI / 2, () => kit.box(0.4, 0.2, 0.1, 0, 0, 0, 'red', { bevel: 0 }))
    const box = bounds(kit)
    // Turned a quarter, its width now runs along z.
    expect(box.max.x - box.min.x).toBeCloseTo(0.1, 5)
    expect(box.max.z - box.min.z).toBeCloseTo(0.4, 5)
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(2, 5)
    expect(box.min.y).toBeCloseTo(0.5, 5)
  })

  it('adds up frames inside frames, and sizes', () => {
    const kit = new Kit()
    kit.within(1, 0, 0, 0, () => kit.within(0, 0, 1, 0, () => kit.box(0.2, 0.2, 0.2, 0, 0, 0, 'red', { bevel: 0 }), 2))
    const box = bounds(kit)
    expect(box.max.y).toBeCloseTo(0.4, 5) // twice the size
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(1, 5)
    expect((box.min.z + box.max.z) / 2).toBeCloseTo(1, 5)
  })
})

describe('Design parts', () => {
  it('describe every setting they have, and start from sensible values', () => {
    for (const kind of Object.values(KINDS)) {
      const keys = kind.fields.map((f) => f.key)
      expect(new Set(keys).size, kind.kind).toBe(keys.length)
      expect(Object.keys(kind.defaults).sort(), kind.kind).toEqual([...keys].sort())
      // The defaults pass their own checks unchanged.
      expect(partValues(kind, kind.defaults), kind.kind).toEqual(kind.defaults)
      for (const f of kind.fields) if (f.type === 'paint' && kind.defaults[f.key] !== '') expect(isPaint(kind.defaults[f.key]), `${kind.kind}.${f.key}`).toBe(true)
    }
  })

  it('all build, with their defaults, at their smallest and at their largest', () => {
    for (const kind of Object.values(KINDS)) {
      const smallest = Object.fromEntries(kind.fields.map((f) => [f.key, f.type === 'length' || f.type === 'number' ? f.min : kind.defaults[f.key]]))
      const largest = Object.fromEntries(kind.fields.map((f) => [f.key, f.type === 'length' || f.type === 'number' ? f.max : kind.defaults[f.key]]))
      for (const values of [{}, smallest, largest]) {
        const kit = new Kit()
        buildPart(kit, part(kind.kind, { values }), false)
        const box = bounds(kit)
        expect(box.isEmpty(), kind.kind).toBe(false)
        expect(Number.isFinite(box.min.x + box.max.y + box.max.z), kind.kind).toBe(true)
      }
    }
  })

  it('stand on the ground, or hang on a wall facing the front', () => {
    for (const kind of Object.values(KINDS)) {
      const kit = new Kit()
      buildPart(kit, part(kind.kind), false)
      const box = bounds(kit)
      if (kind.mount === 'wall') {
        // Against a wall at z = 0, sticking out toward +z (the front).
        expect(box.min.z, kind.kind).toBeGreaterThan(-0.05)
        expect(box.max.z, kind.kind).toBeGreaterThan(0)
      } else if (kind.kind !== 'dome') {
        // On what it stands on: nothing sinks into it, except a little (bushes
        // and rocks tuck in, so they don't look like they're floating), and a
        // roof's eaves, which hang below the top of the walls it's put on (and
        // a dome, whose lower half hides in what it's on).
        expect(box.min.y, kind.kind).toBeGreaterThan(['gable', 'hip', 'shed', 'dormer'].includes(kind.kind) ? -0.1 : -0.05)
      }
    }
  })

  it('fill in missing or wrong settings, and keep them within limits', () => {
    const v = partValues(KINDS.block, { w: 99, h: -1, wall: 'not a color', rimOn: 'yes', extra: 1 })
    expect(v.w).toBe(6)
    expect(v.h).toBe(0.05)
    expect(v.wall).toBe('cream')
    expect(v.rimOn).toBe(true)
    expect(v).not.toHaveProperty('extra')
    // A color may be a palette name or #rrggbb; an optional one may be empty.
    expect(partValues(KINDS.window, { frame: '#12ab34', shutters: '' })).toMatchObject({ frame: '#12ab34', shutters: '' })
    expect(partValues(KINDS.window, { frame: '' }).frame).toBe('white')
    // Counts are whole numbers.
    expect(partValues(KINDS.steps, { count: 2.6 }).count).toBe(3)
  })

  it('repeat in a grid: side by side, and up a wall', () => {
    const one = new Kit()
    buildPart(one, part('window'), false)
    const grid = new Kit()
    buildPart(grid, part('window', { repeat: { count: 3, gap: 0.3, rows: 2, rowGap: 0.4 } }), false)
    const a = bounds(one)
    const b = bounds(grid)
    // Three across, centered: 0.3 further each way.
    expect(b.max.x - b.min.x).toBeCloseTo(a.max.x - a.min.x + 0.6, 5)
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(0, 5)
    // Two rows, 0.4 apart, going up.
    expect(b.max.y).toBeCloseTo(a.max.y + 0.4, 5)
    // Silly repeats are kept in bounds.
    expect(repeatOf({ count: 1000, gap: -2, rows: 0.5, rowGap: Number.NaN })).toEqual({ count: 24, gap: 0.01, rows: 1, rowGap: 0.3 })
  })

  it('are placed and turned as a design says', () => {
    const kit = new Kit()
    buildDesign(kit, design({ parts: [part('box', { x: 1, z: -1, turn: 90, values: { w: 0.4, h: 0.2, d: 0.1, soft: false } })] }))
    const box = bounds(kit)
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(1, 5)
    expect((box.min.z + box.max.z) / 2).toBeCloseTo(-1, 5)
    expect(box.max.z - box.min.z).toBeCloseTo(0.4, 5)
  })

  it('skip a kind they do not know', () => {
    const kit = new Kit()
    buildDesign(kit, design({ parts: [part('time-machine'), part('box', { id: 2 })] }))
    expect(bounds(kit).isEmpty()).toBe(false)
  })

  it('are all in the library, in a group that exists', () => {
    const groups = new Set(GROUPS.map((g) => g.id))
    const ids = LIBRARY.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const p of LIBRARY) {
      expect(KINDS[p.kind], p.id).toBeDefined()
      expect(groups.has(p.group), p.id).toBe(true)
      // A preset's values are ones its kind accepts as they are.
      if (p.values) expect(partValues(KINDS[p.kind], { ...KINDS[p.kind].defaults, ...p.values }), p.id).toMatchObject(p.values)
    }
    for (const kind of Object.keys(KINDS)) expect(LIBRARY.some((p) => p.kind === kind), kind).toBe(true)
  })
})

describe('Design files', () => {
  it('get an id from their name that is safe as a file name', () => {
    expect(designId('Corner Café!')).toBe('corner-cafe')
    expect(designId('  ../../etc/passwd ')).toBe('etc-passwd')
    expect(designId('???')).toBe('design')
    expect(designId('a'.repeat(80))).toHaveLength(40)
  })

  it('are checked before the game uses them', () => {
    expect(designProblem(design())).toBeNull()
    expect(designProblem(null)).toBe('not a design')
    expect(designProblem(design({ id: '../x' }))).toBe('bad id')
    expect(designProblem(design({ size: { x: 0, z: 1 } }))).toBe('bad size')
    expect(designProblem(design({ size: { x: 7, z: 1 } }))).toBe('bad size')
    expect(designProblem(design({ use: { as: 'decoration', cost: -5, unlockLevel: 1, bonus: 0.02, radius: 1 } }))).toBe('bad price or level')
    expect(designProblem(design({ use: { as: 'decoration', cost: 50, unlockLevel: 2, bonus: 0.5, radius: 1 } }))).toBe('bad bonus')
  })

  it('become new decorations, or new looks for buildings', () => {
    const deco = design({ id: 'garden-arch', name: 'Garden Arch', size: { x: 2, z: 1 }, use: { as: 'decoration', cost: 120, unlockLevel: 3, bonus: 0.04, radius: 2 } })
    const look = design({ id: 'new-bakery', use: { as: 'look', building: 'bakery' } })
    const plain = design({ id: 'just-a-sketch' })
    const [type, ...others] = designBuildingTypes([deco, look, plain])
    expect(others).toHaveLength(0)
    expect(type).toMatchObject({ id: 'garden-arch', name: 'Garden Arch', category: 'decoration', size: { x: 2, z: 1 }, cost: 120, unlockLevel: 3, amenity: { bonus: 0.04, radius: 2 }, model: designModel('garden-arch') })
    expect([...designLooks([deco, look, plain])]).toEqual([['bakery', 'design:new-bakery']])
  })
})
