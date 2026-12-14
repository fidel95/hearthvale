import { BUILDING_TYPES, BUILDINGS_BY_ID, isDrawn, isPlot, isTrack, type BuildingType, type Category } from '../game/buildings'
import { GROUPS, KINDS, LIBRARY, type Field, type Preset } from '../game/designParts'
import { DESIGN_LIMITS, DESIGNS, type Design, type DesignUse, type Part } from '../game/designs'
import { PALETTE } from '../game/kit'
import type { Editor } from './Editor'
import { lotFit } from './placement'
import type { TimeOfDay, View, Viewport } from './Viewport'

// The Studio's panels, built from plain page elements: the parts library on
// the left, the list of parts and their settings on the right, the bar along
// the top, and the tools over the 3D view. They read the Editor's design and
// call its methods; main.ts wires up saving and opening (Actions).

export interface Actions {
  newOrOpen(): void
  save(): void
  help(): void
}

// ---- A tiny helper for making page elements: el('button', { text: 'Save', onclick }, child...)

type Props = Record<string, unknown> & { class?: string; text?: string }
type Child = Node | string | null | undefined | false

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue
    if (key === 'class') node.className = value as string
    else if (key === 'text') node.textContent = value as string
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value as EventListener)
    else if (key in node) (node as unknown as Record<string, unknown>)[key] = value
    else node.setAttribute(key, value === true ? '' : String(value))
  }
  for (const child of children) if (child !== null && child !== undefined && child !== false) node.append(child)
  return node
}

// The color a paint name stands for.
export const colorOf = (paint: string) => (paint in PALETTE ? PALETTE[paint as keyof typeof PALETTE] : paint)

// The icon of a kind of part: its library group's.
const ICONS: Record<string, string> = Object.fromEntries(LIBRARY.map((p) => [p.kind, GROUPS.find((g) => g.id === p.group)?.icon ?? '◻️']).reverse())

const CATEGORY_NAMES: Partial<Record<Category, string>> = {
  home: 'Homes',
  business: 'Shops',
  community: 'Community',
  decoration: 'Decorations',
  utility: 'Utilities',
  farm: 'Farm',
  storage: 'Storage',
  landmark: 'Landmarks',
  industry: 'Industry',
  attraction: 'Attractions',
  port: 'Port',
  air: 'Airport',
  rail: 'Rail',
}

// Buildings a design can be a new look for: ones drawn as one still model
// (not rides with moving parts, pens with animals, piers out over the sea,
// roads and farm plots, or another design's own decoration).
export const LOOK_TARGETS: BuildingType[] = BUILDING_TYPES.filter(
  (t) => !t.modelLive && !t.animals && t.facesSea === undefined && !t.onWater && !isPlot(t) && !isTrack(t) && !isDrawn(t) && t.category !== 'road' && !DESIGNS.some((d) => d.id === t.id),
)

// Buildings to stand next door, to compare sizes.
const NEIGHBORS: BuildingType[] = BUILDING_TYPES.filter((t) => t.model && !isPlot(t) && !isTrack(t) && !isDrawn(t) && t.category !== 'road' && Math.max(t.size.x, t.size.z) <= 4)

// A <select> of buildings, grouped by category.
function buildingSelect(types: BuildingType[], value: string, none: string, onchange: (id: string) => void): HTMLSelectElement {
  const select = el('select', { onchange: () => onchange(select.value) }, el('option', { value: '', text: none }))
  const groups = new Map<string, HTMLOptGroupElement>()
  for (const t of [...types].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))) {
    const label = CATEGORY_NAMES[t.category] ?? t.category
    let group = groups.get(label)
    if (!group) {
      group = el('optgroup', { label })
      groups.set(label, group)
      select.append(group)
    }
    group.append(el('option', { value: t.id, text: `${t.name} (${t.size.x}×${t.size.z})` }))
  }
  select.value = value
  return select
}

export class StudioUI {
  private library = el('div', { class: 'library-list' })
  private outliner = el('div', { class: 'outliner-list' })
  private inspector = el('div', { class: 'inspector-body' })
  private hint = el('div', { class: 'hint' })
  private title = el('div', { class: 'design-title' })
  private undoButton!: HTMLButtonElement
  private redoButton!: HTMLButtonElement
  private gameLookButton!: HTMLButtonElement
  private timeButtons = new Map<TimeOfDay, HTMLButtonElement>()
  private tiles = new Map<string, HTMLButtonElement>()
  private popover: HTMLElement | null = null
  // True while the inspector itself is changing the design (dragging one of
  // its sliders): then it isn't redrawn under the pointer.
  private selfEdit = false
  private lastInspected = ''
  // The text of the design as last saved or opened (to tell if it has changes).
  savedText = ''
  private editor: Editor
  private viewport: Viewport
  private actions: Actions

  constructor(root: HTMLElement, editor: Editor, viewport: Viewport, actions: Actions) {
    this.editor = editor
    this.viewport = viewport
    this.actions = actions
    root.querySelector('.bar')!.append(...this.topBar())
    root.querySelector('.library')!.append(this.librarySearch(), this.library)
    root.querySelector('.outliner')!.append(el('h2', { text: 'Parts in this design' }), this.outliner)
    root.querySelector('.inspector')!.append(this.inspector)
    root.querySelector('.view')!.append(this.viewTools(), this.hint)
    this.fillLibrary()
    editor.onChange(() => this.refresh())
    viewport.onStatus = () => this.refreshStatus()
    // Close a color popover with a click anywhere else.
    document.addEventListener('pointerdown', (e) => {
      if (this.popover && !this.popover.contains(e.target as Node)) this.closePopover()
    })
    this.refresh()
  }

  // Redraw what depends on the design.
  refresh() {
    this.refreshStatus()
    this.renderOutliner()
    const key = JSON.stringify([this.editor.selected, this.editor.selection ?? this.editor.design])
    if (!this.selfEdit && key !== this.lastInspected) this.renderInspector()
    this.lastInspected = key
  }

  // Redraw the small things: buttons on or off, the title, the hint.
  refreshStatus() {
    const design = this.editor.design
    const unsaved = JSON.stringify(design) !== this.savedText
    this.title.replaceChildren(el('span', { text: design.name || 'Untitled' }), ...(unsaved ? [el('span', { class: 'unsaved', title: 'Not saved yet', text: ' ●' })] : []))
    this.undoButton.disabled = !this.editor.canUndo
    this.redoButton.disabled = !this.editor.canRedo
    this.gameLookButton.classList.toggle('on', this.viewport.gameLook)
    for (const [time, button] of this.timeButtons) button.classList.toggle('on', this.viewport.time === time)
    const mode = this.viewport.mode
    for (const [id, tile] of this.tiles) tile.classList.toggle('on', mode.kind === 'placing' && mode.preset.id === id)
    this.hint.textContent =
      mode.kind === 'placing'
        ? `Click to put the ${mode.preset.name.toLowerCase()} there · Shift-click to put down more · Esc to stop`
        : mode.kind === 'moving'
          ? mode.grab
            ? 'Move the pointer, then click to put it down · Esc puts it back'
            : 'Let go to put it down'
          : this.editor.selection
            ? 'Drag it to move it · R turns it · ⌘D copies it · Delete removes it · Esc lets go'
            : 'Pick a part on the left, then click on the lot · Drag to look around · Right-drag to slide · Scroll to zoom'
  }

  // ---- The top bar

  private topBar(): Node[] {
    const button = (text: string, title: string, onclick: () => void, cls = '') => el('button', { class: cls, text, title, onclick })
    this.undoButton = button('↶', 'Undo (⌘Z)', () => this.editor.undo())
    this.redoButton = button('↷', 'Redo (⇧⌘Z)', () => this.editor.redo())
    const times: [TimeOfDay, string, string][] = [
      ['day', '☀️', 'Midday'],
      ['golden', '🌇', 'Evening: golden light'],
      ['night', '🌙', 'Night: lit windows'],
    ]
    const timeGroup = el('div', { class: 'segmented' })
    for (const [time, icon, title] of times) {
      const b = button(icon, title, () => this.viewport.setTime(time))
      this.timeButtons.set(time, b)
      timeGroup.append(b)
    }
    this.gameLookButton = button('👁 Game look', 'See it exactly as the game will draw it, shaded in its corners', () => this.viewport.setGameLook(!this.viewport.gameLook), 'toggle')
    return [
      el('div', { class: 'brand' }, el('span', { class: 'logo', text: '🏡' }), el('span', { text: 'Hearthvale Studio' })),
      this.title,
      el('div', { class: 'bar-buttons' }, button('📂 New / Open', 'Start a design, or open one (⌘O)', () => this.actions.newOrOpen()), button('💾 Save', 'Save it into the game (⌘S)', () => this.actions.save(), 'primary'), this.undoButton, this.redoButton),
      el('div', { class: 'bar-buttons' }, timeGroup, this.gameLookButton, button('?', 'Keys and tips', () => this.actions.help(), 'round')),
    ]
  }

  // ---- The parts library

  private librarySearch(): Node {
    const input = el('input', {
      type: 'search',
      placeholder: 'Find a part…',
      oninput: () => {
        const words = input.value.trim().toLowerCase()
        for (const [id, tile] of this.tiles) {
          const preset = LIBRARY.find((p) => p.id === id)!
          tile.hidden = words !== '' && !preset.name.toLowerCase().includes(words)
        }
        for (const section of this.library.querySelectorAll('details')) {
          section.hidden = [...section.querySelectorAll<HTMLElement>('.tile')].every((t) => t.hidden)
          if (words) section.open = true
        }
      },
    })
    return el('div', { class: 'library-head' }, el('h2', { text: 'Parts' }), input)
  }

  private fillLibrary() {
    for (const group of GROUPS) {
      const grid = el('div', { class: 'tiles' })
      for (const preset of LIBRARY.filter((p) => p.group === group.id)) {
        const tile = el(
          'button',
          { class: 'tile', title: `${preset.name}: click, then click where it goes`, onclick: () => this.pickPreset(preset) },
          el('span', { class: 'picture' }, el('span', { class: 'icon', text: group.icon })),
          el('span', { class: 'name', text: preset.name }),
        )
        this.tiles.set(preset.id, tile)
        grid.append(tile)
      }
      this.library.append(el('details', { open: group.id === 'walls' || group.id === 'roofs' || group.id === 'facade' }, el('summary', {}, el('span', { text: `${group.icon} ${group.name}` })), grid))
    }
  }

  private pickPreset(preset: Preset) {
    const mode = this.viewport.mode
    if (mode.kind === 'placing' && mode.preset.id === preset.id) this.viewport.stopPlacing()
    else this.viewport.startPlacing(preset)
  }

  // A tile's picture, once it's drawn (thumbnails.ts).
  setPicture(id: string, picture: string) {
    const tile = this.tiles.get(id)
    tile?.querySelector('.picture')!.replaceChildren(el('img', { src: picture, alt: '' }))
  }

  // ---- The list of parts (attached parts under what they're on)

  private renderOutliner() {
    const parts = this.editor.design.parts
    const ids = new Set(parts.map((p) => p.id))
    const rows: Node[] = []
    const add = (part: Part, depth: number) => {
      const selected = part.id === this.editor.selected
      const kind = KINDS[part.kind]
      const copies = part.repeat ? part.repeat.count * part.repeat.rows : 1
      const row = el(
        'button',
        { class: `row${selected ? ' selected' : ''}`, style: `padding-left: ${8 + depth * 14}px`, onclick: () => this.editor.select(part.id), title: kind ? kind.name : `Unknown part (${part.kind})` },
        el('span', { class: 'icon', text: ICONS[part.kind] ?? '❔' }),
        el('span', { class: 'name', text: part.name ?? kind?.name ?? part.kind }),
        copies > 1 ? el('span', { class: 'badge', text: `×${copies}` }) : null,
      )
      rows.push(row)
      if (selected) requestAnimationFrame(() => row.scrollIntoView({ block: 'nearest' }))
      for (const child of parts.filter((p) => p.on === part.id)) add(child, depth + 1)
    }
    for (const part of parts) if (part.on === undefined || !ids.has(part.on)) add(part, 0)
    if (!rows.length) rows.push(el('p', { class: 'empty', text: 'Nothing here yet. Pick a part on the left and click on the lot.' }))
    this.outliner.replaceChildren(...rows)
  }

  // ---- The settings panel: the selected part's, or the design's

  private renderInspector() {
    this.closePopover()
    const part = this.editor.selection
    this.inspector.replaceChildren(...(part ? this.partPanel(part) : this.designPanel()))
  }

  // Make a change from the panel. `final`: the last of a run of changes (a
  // slider let go), which Undo takes back in one step.
  private edit(change: () => void, final: boolean) {
    if (!final) this.editor.begin()
    this.selfEdit = !final
    try {
      change()
    } finally {
      this.selfEdit = false
    }
    if (final) {
      this.editor.end()
      this.lastInspected = ''
      this.refresh()
    }
  }

  private partPanel(part: Part): Node[] {
    const kind = KINDS[part.kind]
    const editor = this.editor
    const name = el('input', { type: 'text', value: part.name ?? '', placeholder: kind?.name ?? part.kind, onchange: () => editor.rename(part.id, name.value) })
    const on = part.on !== undefined ? editor.part(part.on) : undefined
    const faceNames: Record<string, string> = { top: 'top', '+z': 'front', '-z': 'back', '+x': 'right side', '-x': 'left side' }
    const nodes: Node[] = [
      el('div', { class: 'panel-head' }, el('span', { class: 'icon big', text: ICONS[part.kind] ?? '❔' }), el('div', {}, el('div', { class: 'kind', text: kind?.name ?? `Unknown part: ${part.kind}` }), name)),
      el(
        'div',
        { class: 'actions' },
        el('button', { text: '⧉ Copy', title: 'A copy beside it, with what is attached to it (⌘D)', onclick: () => editor.duplicate(part.id) }),
        el('button', { text: '⇋ Mirror', title: 'A mirror copy on the other side of the lot (M)', onclick: () => editor.mirror(part.id) }),
        el('button', { class: 'danger', text: '🗑 Delete', title: 'Delete it, with what is attached to it (Delete)', onclick: () => editor.remove(part.id) }),
      ),
    ]

    // Where it is.
    const coordinate = (axis: 'x' | 'y' | 'z', label: string) =>
      el('label', { class: 'xyz' }, el('span', { text: label }), el('input', { type: 'number', step: '0.01', value: String(part[axis]), onchange: (e: Event) => editor.place(part.id, { ...part, [axis]: Number((e.target as HTMLInputElement).value) || 0 }) }))
    nodes.push(
      el('h3', { text: 'Where' }),
      el('div', { class: 'xyz-row' }, coordinate('x', '→ X'), coordinate('y', '↑ Y'), coordinate('z', '↙ Z')),
      el(
        'div',
        { class: 'field' },
        el('span', { class: 'label', text: 'Turned' }),
        el('div', { class: 'turn' }, el('button', { text: '⟲', title: 'A quarter turn left (⇧R: a little)', onclick: () => editor.turn(part.id, 90) }), el('input', { type: 'number', step: '15', value: String(part.turn), onchange: (e: Event) => editor.place(part.id, { ...part, turn: Number((e.target as HTMLInputElement).value) || 0 }) }), el('span', { class: 'unit', text: '°' }), el('button', { text: '⟳', title: 'A quarter turn right (R)', onclick: () => editor.turn(part.id, -90) })),
      ),
    )
    // What it's attached to (it moves with that), with a way to let go.
    if (on) {
      nodes.push(
        el(
          'div',
          { class: 'attached' },
          el('span', { text: `On the ${faceNames[part.face ?? ''] ?? ''} of ` }),
          el('a', { href: '#', text: on.name ?? KINDS[on.kind]?.name ?? on.kind, onclick: (e: Event) => (e.preventDefault(), editor.select(on.id)) }),
          el('button', { class: 'small', text: 'Unattach', title: 'It stops moving with what it is on', onclick: () => editor.place(part.id, { ...part, on: undefined, face: undefined }) }),
        ),
      )
    }

    // Its own settings.
    if (kind) {
      nodes.push(el('h3', { text: 'Looks' }))
      for (const field of kind.fields) nodes.push(this.fieldRow(part, field))
    }

    // Copies in a grid.
    const repeat = part.repeat ?? { count: 1, gap: 0.3, rows: 1, rowGap: 0.3 }
    const wall = kind?.mount === 'wall'
    const setRepeat = (change: Partial<typeof repeat>) => editor.setRepeat(part.id, { ...repeat, ...change })
    const num = (value: number, min: number, max: number, step: number, onchange: (n: number) => void) => el('input', { type: 'number', min, max, step, value: String(value), onchange: (e: Event) => onchange(Number((e.target as HTMLInputElement).value)) })
    nodes.push(
      el('h3', { text: 'Repeat', title: 'Copies of it in a row, or a grid, like a row of windows' }),
      el('div', { class: 'field repeat' }, el('span', { class: 'label', text: 'Side by side' }), num(repeat.count, 1, 24, 1, (n) => setRepeat({ count: Math.round(n) })), el('span', { class: 'unit', text: 'every' }), num(repeat.gap, 0.01, 6, 0.01, (n) => setRepeat({ gap: n }))),
      el('div', { class: 'field repeat' }, el('span', { class: 'label', text: wall ? 'Floors (up)' : 'Rows (back)' }), num(repeat.rows, 1, 12, 1, (n) => setRepeat({ rows: Math.round(n) })), el('span', { class: 'unit', text: 'every' }), num(repeat.rowGap, 0.01, 6, 0.01, (n) => setRepeat({ rowGap: n }))),
    )
    return nodes
  }

  // One setting: a slider, a color, a switch or a choice.
  private fieldRow(part: Part, field: Field): HTMLElement {
    const value = part.values[field.key]
    const set = (v: string | number | boolean, final: boolean) => this.edit(() => this.editor.setValues(part.id, { [field.key]: v }), final)
    const label = el('span', { class: 'label', text: field.label })
    if (field.type === 'length' || field.type === 'number') {
      const step = field.type === 'number' ? field.step : (field.step ?? 0.01)
      const range = el('input', { type: 'range', min: field.min, max: field.max, step, value: String(value) })
      const box = el('input', { type: 'number', min: field.min, max: field.max, step, value: String(value) })
      range.addEventListener('input', () => {
        box.value = range.value
        set(Number(range.value), false)
      })
      range.addEventListener('change', () => set(Number(range.value), true))
      box.addEventListener('change', () => set(Number(box.value), true))
      const unit = field.type === 'number' ? (field.unit ?? '') : 'tiles'
      return el('div', { class: 'field' }, label, range, box, el('span', { class: 'unit', text: unit }))
    }
    if (field.type === 'paint') {
      const swatch = el('button', { class: `swatch${value ? '' : ' none'}`, style: value ? `background: ${colorOf(value as string)}` : '', title: value ? String(value) : (field.none ?? 'None') })
      swatch.addEventListener('click', () => this.openPalette(swatch, value as string, field.none, (paint) => set(paint, true)))
      return el('div', { class: 'field' }, label, swatch, el('span', { class: 'paint-name', text: value ? String(value) : (field.none ?? 'None') }))
    }
    if (field.type === 'toggle') {
      const box = el('input', { type: 'checkbox', checked: value === true, onchange: () => set(box.checked, true) })
      return el('label', { class: 'field toggle' }, label, box)
    }
    const select = el('select', { onchange: () => set(select.value, true) }, ...field.options.map(([v, text]) => el('option', { value: v, text })))
    select.value = String(value)
    return el('div', { class: 'field' }, label, select)
  }

  // The palette: the game's colors (kit.ts PALETTE), and any color at all.
  private openPalette(anchor: HTMLElement, current: string, none: string | undefined, pick: (paint: string) => void) {
    this.closePopover()
    const choose = (paint: string) => {
      this.closePopover()
      pick(paint)
    }
    const swatches = Object.keys(PALETTE).map((name) => el('button', { class: `swatch${name === current ? ' current' : ''}`, style: `background: ${colorOf(name)}`, title: name, onclick: () => choose(name) }))
    const custom = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(colorOf(current)) ? colorOf(current) : '#ffffff', onchange: () => choose(custom.value) })
    const popover = el(
      'div',
      { class: 'popover' },
      el('div', { class: 'palette' }, ...swatches),
      el('div', { class: 'palette-foot' }, none ? el('button', { class: 'small', text: `✕ ${none}`, onclick: () => choose('') }) : null, el('label', {}, el('span', { text: 'Any color: ' }), custom)),
    )
    document.body.append(popover)
    const box = anchor.getBoundingClientRect()
    popover.style.top = `${Math.min(box.bottom + 6, innerHeight - popover.offsetHeight - 8)}px`
    popover.style.left = `${Math.max(8, Math.min(box.left - popover.offsetWidth + box.width, innerWidth - popover.offsetWidth - 8))}px`
    this.popover = popover
  }

  closePopover() {
    this.popover?.remove()
    this.popover = null
  }

  // The design's own settings, when no part is selected.
  private designPanel(): Node[] {
    const editor = this.editor
    const design = editor.design
    const use = design.use
    const name = el('input', { type: 'text', value: design.name, maxLength: 60, onchange: () => editor.setDesign({ name: name.value.trim() || 'Untitled' }) })
    const tiles = (value: number, axis: 'x' | 'z') => {
      const select = el('select', { disabled: use?.as === 'look', onchange: () => editor.setDesign({ size: { ...design.size, [axis]: Number(select.value) } }) }, ...Array.from({ length: DESIGN_LIMITS.size }, (_, i) => el('option', { value: String(i + 1), text: String(i + 1) })))
      select.value = String(value)
      return select
    }
    const useSelect = el(
      'select',
      {
        onchange: () => {
          const as = useSelect.value
          if (as === 'decoration') editor.setDesign({ use: { as: 'decoration', cost: 100, unlockLevel: 1, bonus: 0.03, radius: 2 } })
          else if (as === 'look') editor.setDesign({ use: { as: 'look', building: '' } })
          else editor.setDesign({ use: null })
        },
      },
      el('option', { value: '', text: 'Not yet: just a design' }),
      el('option', { value: 'decoration', text: 'A new decoration to build' }),
      el('option', { value: 'look', text: 'A new look for a building' }),
    )
    useSelect.value = use?.as ?? ''

    const nodes: Node[] = [
      el('div', { class: 'panel-head' }, el('span', { class: 'icon big', text: '📐' }), el('div', {}, el('div', { class: 'kind', text: 'This design' }), name)),
      el('div', { class: 'field' }, el('span', { class: 'label', text: 'Lot (tiles)' }), tiles(design.size.x, 'x'), el('span', { class: 'unit', text: 'wide ×' }), tiles(design.size.z, 'z'), el('span', { class: 'unit', text: 'deep' })),
      el('h3', { text: 'In the game' }),
      el('div', { class: 'field' }, useSelect),
    ]
    if (use?.as === 'decoration') {
      const setUse = (change: Partial<typeof use>) => editor.setDesign({ use: { ...use, ...change } })
      const number = (label: string, value: number, min: number, max: number, step: number, unit: string, onchange: (n: number) => void) =>
        el('div', { class: 'field' }, el('span', { class: 'label', text: label }), el('input', { type: 'number', min, max, step, value: String(value), onchange: (e: Event) => onchange(Number((e.target as HTMLInputElement).value)) }), el('span', { class: 'unit', text: unit }))
      nodes.push(
        number('Price', use.cost, 0, DESIGN_LIMITS.cost, 10, 'coins', (n) => setUse({ cost: Math.round(Math.min(DESIGN_LIMITS.cost, Math.max(0, n))) })),
        number('Unlocks at', use.unlockLevel, 1, DESIGN_LIMITS.level, 1, 'level', (n) => setUse({ unlockLevel: Math.round(Math.min(DESIGN_LIMITS.level, Math.max(1, n))) })),
        number('Makes homes happier by', Math.round(use.bonus * 100), 0, DESIGN_LIMITS.bonus * 100, 1, '%', (n) => setUse({ bonus: Math.min(DESIGN_LIMITS.bonus, Math.max(0, Math.round(n) / 100)) })),
        number('…within', use.radius, 0, DESIGN_LIMITS.radius, 1, 'tiles', (n) => setUse({ radius: Math.round(Math.min(DESIGN_LIMITS.radius, Math.max(0, n))) })),
        el('p', { class: 'note', text: 'Like the game’s own: a bench is 3% within 2 tiles, a fountain 8% within 5. It shows in the game’s Build → 🌳 Decor.' }),
      )
    } else if (use?.as === 'look') {
      nodes.push(
        el(
          'div',
          { class: 'field' },
          buildingSelect(LOOK_TARGETS, use.building, 'Which building?', (id) => {
            const type = BUILDINGS_BY_ID.get(id)
            editor.setDesign({ use: { as: 'look', building: id }, size: type ? type.size : undefined })
          }),
        ),
        el('p', { class: 'note', text: 'It keeps its price and what it does, and looks like this design. The lot matches its size.' }),
      )
    } else nodes.push(el('p', { class: 'note', text: 'Saved designs stay in your project. Choose how the game uses it when it’s ready.' }))

    // Facts about it.
    const stats = this.viewport.stats()
    const fit = lotFit(stats.extent, design.size)
    const height = Number.isFinite(stats.extent.max[1]) ? stats.extent.max[1] : 0
    const detail = stats.triangles < 5000 ? 'light' : stats.triangles < 15000 ? 'fine' : 'heavy: every copy in a town draws all of these'
    nodes.push(
      el('h3', { text: 'Facts' }),
      el(
        'ul',
        { class: 'facts' },
        el('li', { text: `${design.parts.length} part${design.parts.length === 1 ? '' : 's'}` }),
        el('li', { text: `${Math.round(stats.triangles).toLocaleString()} triangles (${detail})` }),
        el('li', { text: `${height.toFixed(2)} tiles tall: about ${Math.max(1, Math.round(height / 0.24))} people` }),
        el('li', { class: fit.fits ? 'good' : 'bad', text: fit.fits ? '✓ Fits its lot' : `✗ Sticks out at the ${fit.over.join(' and ')}` }),
      ),
      el('button', { class: 'primary wide', text: '💾 Save into the game', onclick: () => this.actions.save() }),
    )
    return nodes
  }

  // ---- Tools over the 3D view

  private viewTools(): Node {
    const views: [View, string][] = [
      ['game', 'Game'],
      ['front', 'Front'],
      ['right', 'Side'],
      ['top', 'Top'],
    ]
    const snap = el(
      'select',
      { title: 'Snap: how far things move at a time', onchange: () => (this.viewport.snapStep = Number(snap.value)) },
      ...[
        ['0', 'Free'],
        ['0.01', '0.01'],
        ['0.025', '0.025'],
        ['0.05', '0.05'],
        ['0.1', '0.1'],
        ['0.25', '¼ tile'],
        ['0.5', '½ tile'],
      ].map(([value, text]) => el('option', { value, text })),
    )
    snap.value = String(this.viewport.snapStep)
    const check = (text: string, checked: boolean, onchange: (on: boolean) => void) => {
      const box = el('input', { type: 'checkbox', checked, onchange: () => onchange(box.checked) })
      return el('label', { class: 'check' }, box, el('span', { text }))
    }
    const [left, right] = this.viewport.neighborsShown
    return el(
      'div',
      { class: 'view-tools' },
      el('div', { class: 'segmented' }, ...views.map(([view, text]) => el('button', { text, title: `${text} view`, onclick: () => this.viewport.setView(view) })), el('button', { text: '⟲', title: 'Turn the view', onclick: () => this.viewport.turnView(-1) }), el('button', { text: '⟳', title: 'Turn the view', onclick: () => this.viewport.turnView(1) }), el('button', { text: '⤢', title: 'Zoom to fit (F)', onclick: () => this.viewport.frameSelection() })),
      el('label', { class: 'check' }, el('span', { text: 'Snap' }), snap),
      check('Street', true, (on) => this.viewport.setStreet(on)),
      check('Person', true, (on) => this.viewport.setPerson(on)),
      el('label', { class: 'check' }, el('span', { text: 'Next door' }), buildingSelect(NEIGHBORS, left, '—', (id) => this.viewport.setNeighbor(0, id)), buildingSelect(NEIGHBORS, right, '—', (id) => this.viewport.setNeighbor(1, id))),
    )
  }
}

// What a design does in the game, in words (for the Open window).
export function useText(use: DesignUse | null | undefined): string {
  if (!use) return 'Not in the game yet'
  if (use.as === 'decoration') return `A decoration · ${use.cost} coins · level ${use.unlockLevel}`
  return `New look for ${BUILDINGS_BY_ID.get(use.building)?.name ?? use.building}`
}

export function designSummaryText(design: Design): string {
  return `${design.size.x}×${design.size.z} · ${design.parts.length} parts`
}
