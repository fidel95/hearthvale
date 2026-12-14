import type { Design, Face, Part, Repeat, Values } from '../game/designs'

// Designs to start from, so you never face an empty lot: open one, change
// the colors, move things about, save it as your own. They're also good to
// read: each line is one part, with where it stands and its settings.

interface At {
  x?: number
  y?: number
  z?: number
  turn?: number
  on?: number // the part it's attached to (its id: the order it was added in)
  face?: Face
  repeat?: Repeat
  name?: string
}

// A design built part by part: add() returns each part's id, for attaching
// the next ones to it.
function design(id: string, name: string, size: { x: number; z: number }, parts: (add: (kind: string, at: At, values?: Values) => number) => void): Design {
  const list: Part[] = []
  parts((kind, at, values = {}) => {
    const part: Part = { id: list.length + 1, kind, x: at.x ?? 0, y: at.y ?? 0, z: at.z ?? 0, turn: at.turn ?? 0, values }
    if (at.name) part.name = at.name
    if (at.on !== undefined) part.on = at.on
    if (at.face) part.face = at.face
    if (at.repeat) part.repeat = at.repeat
    list.push(part)
    return part.id
  })
  return { format: 1, id, name, size, parts: list }
}

// Sized like the game's own: homes and shops stand on 2×2 lots, with a
// house about 1.2 wide and its walls 0.5 tall (a person is 0.24), a door
// 0.3 tall. Small decorations are 1×1.
export const TEMPLATES: Design[] = [
  design('cozy-cottage', 'Cozy cottage', { x: 2, z: 2 }, (add) => {
    const lawn = add('lawn', { name: 'Garden' }, { w: 1.92, d: 1.92, h: 0.03, color: 'lawn' })
    add('lawn', { x: 0.15, y: 0.03, z: 0.6, on: lawn, face: 'top', name: 'Path' }, { w: 0.3, d: 0.7, h: 0.012, color: 'path' })
    const walls = add('block', { y: 0.03, z: -0.2, on: lawn, face: 'top', name: 'Walls' }, { w: 1.2, h: 0.5, d: 0.9, wall: 'cream', base: 'stonedark', rimOn: false })
    const roof = add('gable', { y: 0.53, z: -0.2, on: walls, face: 'top', name: 'Roof' }, { w: 1.2, d: 0.9, h: 0.38, color: 'roofred', gable: 'cream', overhang: 0.08 })
    add('door', { x: 0.15, y: 0.09, z: 0.25, on: walls, face: '+z' }, { w: 0.2, h: 0.3, color: 'roofblue' })
    add('window', { x: -0.3, y: 0.18, z: 0.25, on: walls, face: '+z' }, { w: 0.24, h: 0.2, shutters: 'roofgreen', box: 'wood' })
    add('window', { x: 0.6, y: 0.18, z: -0.2, turn: 90, on: walls, face: '+x', repeat: { count: 2, gap: 0.42, rows: 1, rowGap: 0.3 } }, { w: 0.18, h: 0.2, shutters: 'roofgreen' })
    add('chimney', { x: -0.35, y: 0.62, z: -0.42, on: roof, face: 'top' }, { w: 0.13, h: 0.42, d: 0.13 })
    add('fence', { x: -0.47, y: 0.03, z: 0.88, on: lawn, face: 'top' }, { length: 0.88, h: 0.12 })
    add('fence', { x: 0.62, y: 0.03, z: 0.88, on: lawn, face: 'top' }, { length: 0.58, h: 0.12 })
    add('mailbox', { x: 0.42, y: 0.03, z: 0.74, on: lawn, face: 'top' }, {})
    add('tree', { x: 0.66, y: 0.03, z: -0.68, on: lawn, face: 'top', name: 'Apple tree' }, { size: 1.1, fruit: 'red' })
    add('bush', { x: 0.66, y: 0.03, z: 0.42, on: lawn, face: 'top' }, { r: 0.11, flowers: 'rose' })
    add('bush', { x: -0.74, y: 0.03, z: 0.12, on: lawn, face: 'top' }, { r: 0.1 })
    add('flowerBed', { x: -0.32, y: 0.03, z: 0.4, on: lawn, face: 'top' }, { w: 0.5, d: 0.14 })
  }),

  design('corner-cafe', 'Corner café', { x: 2, z: 2 }, (add) => {
    const paving = add('lawn', { name: 'Paving' }, { w: 1.92, d: 1.92, h: 0.03, color: 'stone' })
    const shop = add('block', { y: 0.03, z: -0.25, on: paving, face: 'top', name: 'Shop' }, { w: 1.3, h: 0.86, d: 0.95, wall: 'peach', base: 'charcoal', rim: 'charcoal' })
    add('trim', { y: 0.46, z: -0.25, on: shop }, { w: 1.3, d: 0.95, h: 0.035, out: 0.02, color: 'white' })
    add('window', { x: -0.3, y: 0.12, z: 0.225, on: shop, face: '+z', name: 'Shop window' }, { w: 0.5, h: 0.26, panes: false, sill: false, frame: 'charcoal' })
    add('door', { x: 0.32, y: 0.1, z: 0.225, on: shop, face: '+z' }, { w: 0.2, h: 0.3, glass: true, color: 'charcoal', frame: 'charcoal' })
    add('awning', { y: 0.44, z: 0.225, on: shop, face: '+z' }, { w: 1.15, depth: 0.24, drop: 0.1 })
    add('sign', { y: 0.5, z: 0.225, on: shop, face: '+z' }, { w: 0.6, h: 0.1 })
    add('window', { y: 0.67, z: 0.225, on: shop, face: '+z', repeat: { count: 4, gap: 0.3, rows: 1, rowGap: 0.3 }, name: 'Upstairs windows' }, { w: 0.17, h: 0.16, box: 'wooddark' })
    add('window', { x: 0.65, y: 0.17, z: -0.25, turn: 90, on: shop, face: '+x', repeat: { count: 2, gap: 0.42, rows: 2, rowGap: 0.47 } }, { w: 0.2, h: 0.2 })
    add('vent', { x: 0.3, y: 0.89, z: -0.45, on: shop, face: 'top' }, {})
    add('table', { x: -0.55, y: 0.03, z: 0.66, on: paving, face: 'top' }, {})
    add('table', { x: -0.05, y: 0.03, z: 0.72, on: paving, face: 'top' }, { a: 'roofgreen' })
    add('planter', { x: 0.12, y: 0.03, z: 0.34, on: paving, face: 'top' }, {})
    add('planter', { x: 0.52, y: 0.03, z: 0.34, on: paving, face: 'top' }, {})
    add('lamp', { x: 0.78, y: 0.03, z: 0.78, on: paving, face: 'top' }, {})
  }),

  design('town-house', 'Town house', { x: 2, z: 2 }, (add) => {
    const lawn = add('lawn', { name: 'Garden' }, { w: 1.92, d: 1.92, h: 0.03, color: 'lawn' })
    add('lawn', { y: 0.03, z: 0.6, on: lawn, face: 'top', name: 'Path' }, { w: 0.3, d: 0.7, h: 0.012, color: 'stone' })
    const house = add('block', { y: 0.03, z: -0.2, on: lawn, face: 'top', name: 'House' }, { w: 1.1, h: 1.24, d: 0.85, wall: 'brick', base: 'stonedark', rim: 'stone' })
    add('trim', { y: 0.46, z: -0.2, on: house }, { w: 1.1, d: 0.85, h: 0.035, out: 0.02, color: 'stone' })
    add('trim', { y: 0.86, z: -0.2, on: house }, { w: 1.1, d: 0.85, h: 0.035, out: 0.02, color: 'stone' })
    add('door', { y: 0.1, z: 0.225, on: house, face: '+z' }, { w: 0.22, h: 0.32, color: 'navy', glass: true })
    add('window', { y: 0.16, z: 0.225, on: house, face: '+z', repeat: { count: 2, gap: 0.64, rows: 1, rowGap: 0.3 } }, { w: 0.2, h: 0.22 })
    add('window', { y: 0.55, z: 0.225, on: house, face: '+z', repeat: { count: 3, gap: 0.34, rows: 2, rowGap: 0.4 }, name: 'Upstairs windows' }, { w: 0.18, h: 0.24, box: 'wooddark' })
    add('window', { x: 0.55, y: 0.16, z: -0.2, turn: 90, on: house, face: '+x', repeat: { count: 2, gap: 0.4, rows: 3, rowGap: 0.4 } }, { w: 0.18, h: 0.22 })
    add('chimney', { x: -0.35, y: 1.27, z: -0.42, on: house, face: 'top' }, { w: 0.14, h: 0.22, d: 0.14 })
    add('bush', { y: 0.03, z: 0.4, on: lawn, face: 'top', repeat: { count: 2, gap: 0.64, rows: 1, rowGap: 0.3 } }, { r: 0.09, flowers: 'violet' })
    add('lamp', { x: 0.7, y: 0.03, z: 0.75, on: lawn, face: 'top' }, {})
    add('tree', { x: -0.68, y: 0.03, z: -0.72, on: lawn, face: 'top' }, { size: 0.9 })
  }),

  design('pocket-park', 'Pocket park', { x: 2, z: 2 }, (add) => {
    const lawn = add('lawn', { name: 'Lawn' }, { w: 1.92, d: 1.92, h: 0.03, color: 'lawn' })
    add('lawn', { y: 0.03, on: lawn, face: 'top', name: 'Path' }, { w: 0.3, d: 1.92, h: 0.012, color: 'path' })
    add('lawn', { y: 0.03, on: lawn, face: 'top', name: 'Path' }, { w: 1.92, d: 0.3, h: 0.012, color: 'path' })
    add('ready', { y: 0.03, on: lawn, face: 'top', name: 'Statue' }, { piece: 'statue', size: 0.55 })
    add('tree', { x: -0.62, y: 0.03, z: -0.62, on: lawn, face: 'top' }, { size: 1.1 })
    add('tree', { x: 0.62, y: 0.03, z: -0.62, on: lawn, face: 'top', name: 'Blossom tree' }, { leaf: '#f4a6c8' })
    add('tree', { x: -0.62, y: 0.03, z: 0.62, on: lawn, face: 'top', name: 'Apple tree' }, { size: 0.95, fruit: 'red' })
    add('tree', { x: 0.62, y: 0.03, z: 0.62, on: lawn, face: 'top', name: 'Autumn tree' }, { size: 1.05, leaf: 'orange' })
    add('bench', { x: -0.42, y: 0.03, z: 0.24, turn: 180, on: lawn, face: 'top' }, {})
    add('bench', { x: 0.42, y: 0.03, z: -0.24, on: lawn, face: 'top' }, {})
    add('lamp', { x: 0.22, y: 0.03, z: 0.42, on: lawn, face: 'top' }, {})
    add('lamp', { x: -0.22, y: 0.03, z: -0.42, on: lawn, face: 'top' }, {})
    add('flowerBed', { x: -0.5, y: 0.03, z: -0.25, on: lawn, face: 'top' }, { w: 0.5, d: 0.14, mix: 'warm' })
    add('flowerBed', { x: 0.5, y: 0.03, z: 0.25, on: lawn, face: 'top' }, { w: 0.5, d: 0.14, mix: 'cool' })
    add('hedge', { x: -0.55, y: 0.03, z: -0.88, on: lawn, face: 'top' }, { w: 0.7 })
    add('hedge', { x: 0.55, y: 0.03, z: -0.88, on: lawn, face: 'top' }, { w: 0.7 })
  }),

  design('reading-nook', 'Reading nook', { x: 1, z: 1 }, (add) => {
    const lawn = add('lawn', { name: 'Lawn' }, { w: 0.96, d: 0.96, h: 0.03, color: 'lawn' })
    add('lawn', { y: 0.03, z: 0.05, on: lawn, face: 'top', name: 'Paving' }, { w: 0.6, d: 0.5, h: 0.012, color: 'stone' })
    add('bench', { y: 0.042, z: -0.08, on: lawn, face: 'top' }, {})
    add('lamp', { x: 0.3, y: 0.042, z: -0.1, on: lawn, face: 'top' }, { h: 0.45 })
    add('tree', { x: -0.28, y: 0.03, z: -0.3, on: lawn, face: 'top' }, { size: 0.85 })
    add('flowerBed', { y: 0.03, z: 0.38, on: lawn, face: 'top' }, { w: 0.7, d: 0.12, mix: 'warm' })
    add('bush', { x: 0.34, y: 0.03, z: -0.34, on: lawn, face: 'top' }, { r: 0.08, flowers: 'sunny' })
  }),
]
