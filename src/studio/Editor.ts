import { DESIGN_LIMITS, type Design, type DesignUse, type Face, type Part, type Repeat, type Values } from '../game/designs'
import { KINDS, partValues, repeatOf } from '../game/designParts'
import { normTurn, round, turnXZ, type Extent } from './placement'

// The design being edited, and every change you can make to it: add a part,
// move it, change its settings, copy it, delete it, undo.
//
// It knows nothing about the screen. The 3D view (Viewport.ts) and the panels
// (ui.ts) call these methods and redraw when they're told something changed
// (onChange). Keeping it apart like this means it can be tested on its own.
//
// Parts can be attached to each other: a window to a wall, a roof to the top
// of the walls (part.on, part.face). Moving, turning, copying or deleting a
// part does the same to everything attached to it, so a house moves as one.

// How much a part's size changes what's attached to it needs its size, which
// only the 3D side can work out: the Studio passes in a function that does.
export type Measure = (part: Part) => Extent

// Where a part goes: its spot, its turn, and what it's attached to.
export interface Placement {
  x: number
  y: number
  z: number
  turn: number
  on?: number
  face?: Face
}

// How many changes Undo remembers.
const HISTORY = 200

export class Editor {
  design: Design
  selected: number | null = null
  // Earlier versions of the design (as text, so they can't change by
  // accident), for Undo, and the ones undone, for Redo.
  private past: string[] = []
  private future: string[] = []
  // The design as it was when a drag began (begin/end), or null.
  private before: string | null = null
  private listeners = new Set<() => void>()
  private measure: Measure

  constructor(design: Design, measure: Measure) {
    this.design = tidy(design)
    this.measure = measure
  }

  // Be told after every change (and change of selection).
  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private changed() {
    for (const listener of this.listeners) listener()
  }

  // ---- Reading

  part(id: number | null): Part | undefined {
    return id === null ? undefined : this.design.parts.find((p) => p.id === id)
  }

  get selection(): Part | undefined {
    return this.part(this.selected)
  }

  // The parts attached straight to this one.
  childrenOf(id: number): Part[] {
    return this.design.parts.filter((p) => p.on === id)
  }

  // This part and everything attached to it, at any depth (a wall, its
  // windows, the flower boxes on them...).
  family(id: number): Part[] {
    const found: Part[] = []
    const visit = (p: Part | undefined) => {
      if (!p || found.includes(p)) return
      found.push(p)
      for (const child of this.childrenOf(p.id)) visit(child)
    }
    visit(this.part(id))
    return found
  }

  private nextId(): number {
    return this.design.parts.reduce((most, p) => Math.max(most, p.id), 0) + 1
  }

  // ---- Undo and redo

  get canUndo() {
    return this.past.length > 0
  }

  get canRedo() {
    return this.future.length > 0
  }

  undo() {
    this.end()
    const earlier = this.past.pop()
    if (earlier === undefined) return
    this.future.push(JSON.stringify(this.design))
    this.restore(earlier)
  }

  redo() {
    const later = this.future.pop()
    if (later === undefined) return
    this.past.push(JSON.stringify(this.design))
    this.restore(later)
  }

  private restore(text: string) {
    this.design = JSON.parse(text) as Design
    if (!this.part(this.selected)) this.selected = null
    this.changed()
  }

  // A change made a bit at a time (dragging a part, or a slider): call
  // begin() when it starts and end() when it's done, and Undo takes back the
  // whole thing in one step.
  begin() {
    if (this.before === null) this.before = JSON.stringify(this.design)
  }

  end() {
    if (this.before === null) return
    if (this.before !== JSON.stringify(this.design)) this.remember(this.before)
    this.before = null
  }

  private remember(text: string) {
    this.past.push(text)
    if (this.past.length > HISTORY) this.past.shift()
    this.future = []
  }

  // Every change goes through here: remember the design as it was (unless a
  // drag is under way: begin() did), make the change, tell the listeners.
  private change(make: () => void) {
    if (this.before === null) this.remember(JSON.stringify(this.design))
    make()
    this.changed()
  }

  // ---- Changes

  // Start on another design (opened, or a new one). Undo starts afresh.
  load(design: Design) {
    this.design = tidy(design)
    this.selected = null
    this.past = []
    this.future = []
    this.before = null
    this.changed()
  }

  select(id: number | null) {
    if (id !== null && !this.part(id)) id = null
    if (id === this.selected) return
    this.selected = id
    this.changed()
  }

  // Add a part of a kind (designParts.ts KINDS) at a spot; it's selected.
  add(kind: string, values: Values, at: Placement, name?: string): Part {
    const part: Part = { id: this.nextId(), kind, x: 0, y: 0, z: 0, turn: 0, values: partValues(KINDS[kind], { ...KINDS[kind].defaults, ...values }) }
    if (name) part.name = name
    this.change(() => {
      this.design.parts.push(part)
      setPlace(part, at)
      this.selected = part.id
    })
    return part
  }

  // Move a part (and everything attached to it) to a new spot and turn.
  place(id: number, at: Placement) {
    const part = this.part(id)
    if (part) this.change(() => this.moveFamily(part, at))
  }

  // Move it by this much, keeping its turn and what it's attached to.
  nudge(id: number, dx: number, dy: number, dz: number) {
    const part = this.part(id)
    if (part) this.change(() => this.moveFamily(part, { x: part.x + dx, y: Math.max(-1, part.y + dy), z: part.z + dz, turn: part.turn, on: part.on, face: part.face }))
  }

  // Turn it (and what's attached to it) about its own spot.
  turn(id: number, degrees: number) {
    const part = this.part(id)
    if (part) this.change(() => this.moveFamily(part, { x: part.x, y: part.y, z: part.z, turn: part.turn + degrees, on: part.on, face: part.face }))
  }

  // Change some of its settings. What's attached to a side that moves (the
  // front wall, when the block gets deeper; the top, when it gets taller)
  // moves with it.
  setValues(id: number, values: Values) {
    const part = this.part(id)
    const kind = part && KINDS[part.kind]
    if (!part || !kind) return
    this.change(() => {
      const was = this.body(part)
      part.values = partValues(kind, { ...part.values, ...values })
      this.follow(part, was, this.body(part))
    })
  }

  // A part's body, in its own coordinates, for what's attached to it to
  // follow: from its width, height and depth when it has all three (its
  // walls, not a rim or eaves sticking out past them: a window stays on the
  // wall when the rim comes off), or else measured.
  private body(part: Part): Extent {
    const { w, h, d } = part.values
    if (typeof w === 'number' && typeof h === 'number' && typeof d === 'number' && !part.repeat) return { min: [-w / 2, 0, -d / 2], max: [w / 2, h, d / 2] }
    return this.measure(part)
  }

  // Copies in a grid (or none: undefined).
  setRepeat(id: number, repeat: Repeat | undefined) {
    const part = this.part(id)
    if (!part) return
    this.change(() => {
      const was = this.measure(part)
      if (repeat && (repeat.count > 1 || repeat.rows > 1)) part.repeat = repeatOf(repeat)
      else delete part.repeat
      this.follow(part, was, this.measure(part))
    })
  }

  rename(id: number, name: string) {
    const part = this.part(id)
    if (!part) return
    this.change(() => {
      if (name.trim()) part.name = name.trim().slice(0, 40)
      else delete part.name
    })
  }

  // Delete a part and everything attached to it; what it was on is selected.
  remove(id: number) {
    const part = this.part(id)
    if (!part) return
    const gone = new Set(this.family(id))
    this.change(() => {
      this.design.parts = this.design.parts.filter((p) => !gone.has(p))
      this.selected = part.on !== undefined && this.part(part.on) ? part.on : null
    })
  }

  // A copy of a part (and everything attached to it) just beside it, along
  // its own width: the next window along a wall, the next house in a row.
  duplicate(id: number): Part | undefined {
    const part = this.part(id)
    if (!part) return
    const extent = this.measure(part)
    const step = Number.isFinite(extent.min[0]) ? extent.max[0] - extent.min[0] + 0.05 : 0.3
    const [dx, dz] = turnXZ(step, 0, part.turn)
    return this.copyFamily(part, (p) => ({ ...p, x: round(p.x + dx), z: round(p.z + dz) }))
  }

  // A mirror copy on the other side of the lot (left ↔ right): for buildings
  // that are the same on both sides.
  mirror(id: number): Part | undefined {
    const part = this.part(id)
    if (!part) return
    const flip: Record<string, Face> = { '+x': '-x', '-x': '+x' }
    return this.copyFamily(part, (p) => ({ ...p, x: round(-p.x), turn: normTurn(-p.turn), face: p.face && (flip[p.face] ?? p.face) }))
  }

  // The design's own settings: its name, its lot, and what the game does with it.
  setDesign(settings: { name?: string; size?: { x: number; z: number }; use?: DesignUse | null }) {
    this.change(() => {
      if (settings.name !== undefined) this.design.name = settings.name.slice(0, 60)
      if (settings.size) {
        const tiles = (n: number) => Math.min(DESIGN_LIMITS.size, Math.max(1, Math.round(n)))
        this.design.size = { x: tiles(settings.size.x), z: tiles(settings.size.z) }
      }
      if (settings.use === null) delete this.design.use
      else if (settings.use) this.design.use = settings.use
    })
  }

  // The id the design is saved under (its file name).
  setId(id: string) {
    this.design.id = id
  }

  // ---- Helpers

  // Move a part to `at`, and everything attached to it the same way: along
  // by the same amount, and turned round the part's own spot.
  private moveFamily(part: Part, at: Placement) {
    const turned = at.turn - part.turn
    for (const p of this.family(part.id)) {
      if (p === part) continue
      const [rx, rz] = turnXZ(p.x - part.x, p.z - part.z, turned)
      p.x = round(at.x + rx)
      p.z = round(at.z + rz)
      p.y = round(p.y + at.y - part.y)
      p.turn = normTurn(p.turn + turned)
    }
    setPlace(part, at)
  }

  // Move a part and everything attached to it along by (dx, dy, dz).
  private shiftFamily(part: Part, dx: number, dy: number, dz: number) {
    for (const p of this.family(part.id)) {
      p.x = round(p.x + dx)
      p.y = round(p.y + dy)
      p.z = round(p.z + dz)
    }
  }

  // After a part changed size (was → now, in its own coordinates), move
  // what's attached to its sides and top along with them.
  private follow(part: Part, was: Extent, now: Extent) {
    if (!Number.isFinite(was.min[0]) || !Number.isFinite(now.min[0])) return
    for (const child of this.childrenOf(part.id)) {
      // How far that face moved, in the part's own directions.
      let move: [number, number, number] | null = null
      if (child.face === 'top') move = [0, now.max[1] - was.max[1], 0]
      else if (child.face === '+x') move = [now.max[0] - was.max[0], 0, 0]
      else if (child.face === '-x') move = [now.min[0] - was.min[0], 0, 0]
      else if (child.face === '+z') move = [0, 0, now.max[2] - was.max[2]]
      else if (child.face === '-z') move = [0, 0, now.min[2] - was.min[2]]
      if (!move || (move[0] === 0 && move[1] === 0 && move[2] === 0)) continue
      // Turned the way the part is turned.
      const [dx, dz] = turnXZ(move[0], move[2], part.turn)
      this.shiftFamily(child, dx, move[1], dz)
    }
  }

  // Copy a part and everything attached to it, each copy changed by `edit`,
  // with new ids (attached to each other the same way). The copy is selected.
  private copyFamily(part: Part, edit: (p: Part) => Part): Part {
    const family = this.family(part.id)
    let id = this.nextId()
    const ids = new Map(family.map((p) => [p.id, id++]))
    const copies = family.map((p) => {
      const copy = edit(JSON.parse(JSON.stringify(p)) as Part)
      copy.id = ids.get(p.id)!
      if (p !== part && p.on !== undefined) copy.on = ids.get(p.on)
      if (!copy.face) delete copy.face
      return copy
    })
    this.change(() => {
      this.design.parts.push(...copies)
      this.selected = copies[0].id
    })
    return copies[0]
  }
}

// Put a part at a spot. What it's attached to changes only if the placement
// says (a drag says; a nudge keeps it).
function setPlace(part: Part, at: Placement) {
  part.x = round(at.x)
  part.y = round(at.y)
  part.z = round(at.z)
  part.turn = normTurn(at.turn)
  if (at.on !== undefined) part.on = at.on
  else if ('on' in at) delete part.on
  if (at.face !== undefined) part.face = at.face
  else if ('face' in at) delete part.face
}

// A design as read from a file, made safe to edit: known parts get complete
// values, ids are unique, and links to parts that aren't there are dropped.
export function tidy(design: Design): Design {
  const copy = JSON.parse(JSON.stringify(design)) as Design
  const seen = new Set<number>()
  copy.parts = (copy.parts ?? []).filter((p) => {
    if (!Number.isInteger(p.id) || seen.has(p.id)) return false
    seen.add(p.id)
    return true
  })
  for (const p of copy.parts) {
    const kind = KINDS[p.kind]
    if (kind) p.values = partValues(kind, p.values ?? {})
    for (const key of ['x', 'y', 'z', 'turn'] as const) if (!Number.isFinite(p[key])) p[key] = 0
    if (p.on !== undefined && (!seen.has(p.on) || p.on === p.id)) {
      delete p.on
      delete p.face
    }
    if (p.repeat) p.repeat = repeatOf(p.repeat)
  }
  return copy
}

// A new, empty design: a lot of this many tiles.
export function blankDesign(x = 1, z = 1): Design {
  return { format: 1, id: 'new-design', name: 'New design', size: { x, z }, parts: [] }
}
