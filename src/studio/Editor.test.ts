import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Kit } from '../game/kit'
import { buildDesign, buildPart, KINDS, partValues } from '../game/designParts'
import { designProblem, type Part } from '../game/designs'
import { blankDesign, Editor, tidy } from './Editor'
import { arrowMove, faceOf, lotFit, placedExtent, roofFit, snap, wallTurn, type Extent } from './placement'
import { TEMPLATES } from './templates'

// The Studio's editing (Editor.ts) and its placing math (placement.ts).

// The real size of a part, the way the Studio measures it: build it and box it.
function measure(part: Part): Extent {
  const kit = new Kit()
  buildPart(kit, part, false)
  const box = new THREE.Box3()
  kit.build().traverse((o) => o instanceof THREE.Mesh && box.expandByObject(o))
  return { min: box.min.toArray(), max: box.max.toArray() }
}

// A small house: walls (id 1), a window on the front (2) and a roof on top (3).
function house(): Editor {
  const editor = new Editor(blankDesign(), measure)
  editor.add('block', { w: 0.8, h: 0.5, d: 0.6, rimOn: false }, { x: 0, y: 0, z: 0, turn: 0 })
  editor.add('window', {}, { x: 0.2, y: 0.15, z: 0.3, turn: 0, on: 1, face: '+z' })
  editor.add('gable', { w: 0.8, d: 0.6 }, { x: 0, y: 0.5, z: 0, turn: 0, on: 1, face: 'top' })
  return editor
}

describe('Editor', () => {
  it('adds parts with complete settings, and selects the newest', () => {
    const editor = house()
    expect(editor.design.parts.map((p) => p.id)).toEqual([1, 2, 3])
    expect(editor.selected).toBe(3)
    expect(editor.part(2)!.values).toMatchObject({ w: 0.2, h: 0.24, frame: 'white' })
    expect(editor.family(1).map((p) => p.id)).toEqual([1, 2, 3])
  })

  it('moves and turns a part together with what is attached to it', () => {
    const editor = house()
    editor.place(1, { x: 1, y: 0, z: 0, turn: 90 })
    const window = editor.part(2)!
    // The window was 0.2 right and 0.3 in front of the walls; turned a
    // quarter, that's 0.3 to the right and 0.2 behind... of the new spot.
    expect(window.x).toBeCloseTo(1.3, 5)
    expect(window.z).toBeCloseTo(-0.2, 5)
    expect(window.turn).toBe(90)
    expect(editor.part(3)!.x).toBe(1)
    // Moving the window alone leaves the walls be.
    editor.nudge(2, 0, 0.1, 0)
    expect(editor.part(2)!.y).toBeCloseTo(0.25, 5)
    expect(editor.part(1)!.y).toBe(0)
  })

  it('keeps attached parts on a face that moves when the part changes size', () => {
    const editor = house()
    editor.setValues(1, { d: 1, h: 0.7 })
    // The front wall came 0.2 forward, and the top went 0.2 up.
    expect(editor.part(2)!.z).toBeCloseTo(0.5, 3)
    expect(editor.part(3)!.y).toBeCloseTo(0.7, 3)
    // Something attached to the top doesn't move sideways.
    expect(editor.part(3)!.z).toBe(0)
  })

  it('keeps a window on its wall when the rim (which sticks out past the walls) comes and goes', () => {
    const editor = house()
    editor.setValues(1, { rimOn: true })
    editor.setValues(1, { rimOn: false })
    editor.setValues(1, { rimOn: true })
    expect(editor.part(2)!.z).toBe(0.3)
    expect(editor.part(3)!.y).toBe(0.5)
  })

  it('undoes and redoes, a drag as one step', () => {
    const editor = house()
    editor.begin()
    for (let i = 1; i <= 5; i++) editor.place(1, { x: i * 0.1, y: 0, z: 0, turn: 0 })
    editor.end()
    expect(editor.part(1)!.x).toBeCloseTo(0.5, 5)
    editor.undo()
    expect(editor.part(1)!.x).toBe(0)
    expect(editor.part(2)!.x).toBeCloseTo(0.2, 5)
    editor.redo()
    expect(editor.part(1)!.x).toBeCloseTo(0.5, 5)
    // Undo all the way back to the empty lot.
    while (editor.canUndo) editor.undo()
    expect(editor.design.parts).toHaveLength(0)
    expect(editor.canRedo).toBe(true)
  })

  it('copies a part beside itself, with its attached parts, and mirrors across the lot', () => {
    const editor = house()
    const copy = editor.duplicate(1)!
    expect(editor.design.parts).toHaveLength(6)
    // Beside it: its width (0.8 plus its plinth) and a little more along x.
    expect(copy.x).toBeGreaterThan(0.84)
    expect(copy.on).toBeUndefined()
    // Its window is attached to the copy, not the original.
    const window = editor.design.parts.find((p) => p.kind === 'window' && p.id !== 2)!
    expect(window.on).toBe(copy.id)
    expect(window.x).toBeCloseTo(copy.x + 0.2, 5)
    // A mirror copy of the window lands on the other side, still facing front.
    const mirrored = editor.mirror(2)!
    expect(mirrored.x).toBeCloseTo(-0.2, 5)
    expect(mirrored.turn).toBe(0)
    expect(mirrored.on).toBe(1)
  })

  it('deletes a part with what is attached to it, and selects what it was on', () => {
    const editor = house()
    editor.remove(2)
    expect(editor.selected).toBe(1)
    editor.remove(1)
    expect(editor.design.parts).toHaveLength(0)
    expect(editor.selected).toBeNull()
  })

  it('keeps the lot and settings within limits', () => {
    const editor = house()
    editor.setDesign({ size: { x: 9, z: 0 }, name: 'Cottage' })
    expect(editor.design.size).toEqual({ x: 6, z: 1 })
    expect(editor.design.name).toBe('Cottage')
    editor.setValues(1, { w: 50 })
    expect(editor.part(1)!.values.w).toBe(6)
    editor.setRepeat(2, { count: 3, gap: 0.3, rows: 2, rowGap: 0.3 })
    expect(editor.part(2)!.repeat).toEqual({ count: 3, gap: 0.3, rows: 2, rowGap: 0.3 })
    editor.setRepeat(2, { count: 1, gap: 0.3, rows: 1, rowGap: 0.3 })
    expect(editor.part(2)!.repeat).toBeUndefined()
  })

  it('tidies a design read from a file', () => {
    const messy = blankDesign()
    messy.parts = [
      { id: 1, kind: 'block', x: 0, y: 0, z: 0, turn: 0, values: { w: 'wide' } },
      { id: 1, kind: 'box', x: 1, y: 0, z: 0, turn: 0, values: {} }, // the same id again
      { id: 2, kind: 'window', x: Number.NaN, y: 0, z: 0, turn: 0, on: 7, face: '+z', values: {} }, // on a part that isn't there
    ]
    const tidied = tidy(messy)
    expect(tidied.parts.map((p) => p.id)).toEqual([1, 2])
    expect(tidied.parts[0].values.w).toBe(0.8)
    expect(tidied.parts[1].x).toBe(0)
    expect(tidied.parts[1].on).toBeUndefined()
  })
})

describe('Placing', () => {
  it('snaps to a grid', () => {
    expect(snap(0.123, 0.05)).toBe(0.1)
    expect(snap(0.3000001, 0.1)).toBe(0.3)
    expect(snap(0.123, 0)).toBe(0.123)
  })

  it('knows which face of a part a surface is on, however it is turned', () => {
    expect(faceOf(0, 1, 0, 0)).toBe('top')
    expect(faceOf(0, 0, 1, 0)).toBe('+z')
    expect(faceOf(1, 0, 0, 0)).toBe('+x')
    // Turned a quarter, the part's front faces +x.
    expect(faceOf(1, 0, 0, 90)).toBe('+z')
    expect(faceOf(0, 0, -1, 90)).toBe('+x')
  })

  it('faces wall parts out of their wall', () => {
    expect(wallTurn(0, 1)).toBe(0)
    expect(wallTurn(1, 0)).toBe(90)
    expect(wallTurn(0, -1)).toBe(180)
    expect(wallTurn(-1, 0)).toBe(270)
  })

  it('moves with the arrow keys the way the view looks', () => {
    // Looking from the front: up goes back (-z), right goes right (+x).
    expect(arrowMove('up', 0)).toEqual([0, -1])
    expect(arrowMove('right', 0)).toEqual([1, 0])
    // Looking from the right side (+x): up goes toward -x, right toward -z.
    expect(arrowMove('up', 90)).toEqual([-1, 0])
    expect(arrowMove('right', 90)).toEqual([0, -1])
    expect(arrowMove('down', 180)).toEqual([0, -1])
  })

  it('works out the space a placed part takes, and whether a design fits its lot', () => {
    const box: Extent = { min: [-0.5, 0, -0.1], max: [0.5, 1, 0.1] }
    const turned = placedExtent(box, { x: 1, y: 0.5, z: 0, turn: 90 })
    expect(turned.min[0]).toBeCloseTo(0.9, 5)
    expect(turned.max[2]).toBeCloseTo(0.5, 5)
    expect(turned.max[1]).toBe(1.5)
    expect(lotFit(placedExtent(box, { x: 0, y: 0, z: 0, turn: 0 }), { x: 1, z: 1 }).fits).toBe(true)
    expect(lotFit(turned, { x: 1, z: 1 })).toEqual({ fits: false, over: ['right'] })
  })
})

// ---- The designs to start from (templates.ts)

describe('the designs to start from', () => {
  it('are valid designs, with every setting as the Studio would keep it, on their lots', () => {
    for (const template of TEMPLATES) {
      expect(designProblem(template), template.id).toBeNull()
      for (const part of template.parts) {
        // Every setting named is one the kind has, in range (a typo would be
        // dropped without a word when it's opened).
        expect(KINDS[part.kind], part.kind).toBeDefined()
        const kept = partValues(KINDS[part.kind], part.values)
        for (const [key, value] of Object.entries(part.values)) expect([template.id, part.id, key, kept[key]]).toEqual([template.id, part.id, key, value])
        if (part.on !== undefined) expect(template.parts.some((p) => p.id === part.on)).toBe(true)
      }
      const k = new Kit()
      buildDesign(k, template)
      const box = new THREE.Box3().setFromObject(k.build())
      const fit = lotFit({ min: box.min.toArray(), max: box.max.toArray() }, template.size)
      expect([template.id, fit.over]).toEqual([template.id, []])
    }
  })
})

describe('roofs dropped on a building', () => {
  const block = { id: 3, kind: 'block', x: 0.2, y: 0.03, z: -0.1, turn: 90, values: { w: 1.2, h: 0.5, d: 0.9, rimOn: true } }
  it('fit it: in its middle, turned with it, as big as its walls, on top of them', () => {
    expect(roofFit('gable', block)).toEqual({ at: { x: 0.2, y: 0.53, z: -0.1, turn: 90 }, values: { w: 1.2, d: 0.9 }, building: { rimOn: false } })
    expect(roofFit('flatRoof', { ...block, values: { ...block.values, rimOn: false } })).toEqual({ at: { x: 0.2, y: 0.53, z: -0.1, turn: 90 }, values: { w: 1.26, d: 0.96 }, building: undefined })
  })
  it('only roofs, and only on buildings', () => {
    expect(roofFit('window', block)).toBeNull()
    expect(roofFit('gable', { ...block, kind: 'tree' })).toBeNull()
    expect(roofFit('gable', undefined)).toBeNull()
  })
})
