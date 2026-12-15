// The game's font, the same file (see src/font.css).
import '../font.css'
import './studio.css'
import { BUILDING_TYPES, BUILDINGS_BY_ID } from '../game/buildings'
import { KINDS, LIBRARY } from '../game/designParts'
import { designId, designModel, designProblem, type Design } from '../game/designs'
import { deleteDesign, listDesigns, openDesign, saveDesign } from './api'
import { blankDesign, Editor } from './Editor'
import { arrowMove, lotFit, turnXZ } from './placement'
import { TEMPLATES } from './templates'
import { drawThumbnails } from './thumbnails'
import { designSummaryText, el, StudioUI, useText } from './ui'
import { Viewport } from './Viewport'

// The Design Studio (npm run studio): make buildings and decorations for
// Hearthvale out of the game's own parts, and save them into the game.
//
// Editor.ts holds the design and every change to it; Viewport.ts draws it in
// 3D and handles the pointer; ui.ts builds the panels; this file starts them,
// and does what involves more than one: opening, saving, the keyboard.

// Work in progress is kept in the browser after every change, so a reload
// (or closing the tab) loses nothing.
const DRAFT = 'hearthvale.studio.draft'

interface Draft {
  design: Design
  savedText: string // the design as last saved, to tell if it has changes since
  openedAs: string | null // the file it was opened from or saved as (null: not saved yet)
  startText?: string // the design as it was opened, started or saved: changed since?
}

function readDraft(): Draft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as Draft | null
    return draft && draft.design && Array.isArray(draft.design.parts) ? draft : null
  } catch {
    return null
  }
}

const root = document.querySelector<HTMLElement>('#studio')!
const draft = readDraft()
let openedAs: string | null = draft?.openedAs ?? null
// The design as it was when opened, started or last saved. Leaving it for
// another only asks first if it has changed since.
let startText = draft?.startText ?? ''

// The Editor needs to measure parts, which the Viewport does by building
// them: it's given a function that asks the Viewport, made just below.
// eslint-disable-next-line prefer-const
let viewport: Viewport
const editor = new Editor(draft?.design ?? TEMPLATES[0], (part) => viewport.measure(part))
viewport = new Viewport(root.querySelector<HTMLElement>('.canvas')!, editor)

// A small house next door to start with, for scale: the first home in the game.
const firstHome = BUILDING_TYPES.find((t) => t.category === 'home' && t.model && t.unlockLevel === 1)
if (firstHome) viewport.setNeighbor(0, firstHome.id)

const ui = new StudioUI(root, editor, viewport, { newOrOpen, save, help })
ui.savedText = draft?.savedText ?? ''
if (!draft) startText = JSON.stringify(editor.design)
ui.refresh()
viewport.frameSelection()

// Keep the draft after each change (a moment later, so a drag isn't saved
// at every step).
let draftTimer = 0
editor.onChange(() => {
  clearTimeout(draftTimer)
  draftTimer = window.setTimeout(saveDraft, 400)
})
function saveDraft() {
  const draft: Draft = { design: editor.design, savedText: ui.savedText, openedAs, startText }
  localStorage.setItem(DRAFT, JSON.stringify(draft))
}

// The library's pictures, once the page is up.
setTimeout(() => drawThumbnails(LIBRARY, (id, picture) => ui.setPicture(id, picture)), 300)

// For checking the Studio from a script (the browser tests in development).
Object.assign(window, { studio: { editor, viewport, ui } })

// ---- Messages and windows

function toast(message: string, kind: 'good' | 'bad' = 'good') {
  document.querySelector('.toast')?.remove()
  const box = el('div', { class: `toast ${kind}`, role: 'status', text: message })
  document.body.append(box)
  setTimeout(() => box.classList.add('gone'), kind === 'bad' ? 7000 : 5000)
  setTimeout(() => box.remove(), kind === 'bad' ? 7500 : 5500)
}

function dialog(title: string, ...content: Node[]): HTMLDialogElement {
  const box = el('dialog', { class: 'dialog' }, el('h2', { text: title }), ...content)
  box.append(el('button', { class: 'close', text: '✕', title: 'Close', onclick: () => box.close() }))
  box.addEventListener('close', () => box.remove())
  document.body.append(box)
  box.showModal()
  return box
}

function confirmBox(message: string, yes: string): Promise<boolean> {
  return new Promise((answer) => {
    let said = false
    const box = dialog(
      'Are you sure?',
      el('p', { text: message }),
      el(
        'div',
        { class: 'bar-buttons' },
        el('button', { text: yes, class: 'primary', onclick: () => ((said = true), box.close()) }),
        el('button', { text: 'Cancel', onclick: () => box.close() }),
      ),
    )
    box.addEventListener('close', () => answer(said))
  })
}

// Changes not saved yet? Ask before they're replaced.
async function okToLeave(): Promise<boolean> {
  const now = JSON.stringify(editor.design)
  if (now === startText || now === ui.savedText || editor.design.parts.length === 0) return true
  return confirmBox(`“${editor.design.name}” has changes you haven’t saved. Leave it anyway?`, 'Leave it')
}

function start(design: Design, savedAs: string | null) {
  viewport.stopPlacing()
  editor.load(design)
  openedAs = savedAs
  startText = JSON.stringify(editor.design)
  ui.savedText = savedAs ? startText : ''
  ui.refresh()
  viewport.frameSelection()
  saveDraft()
}

// ---- New and Open

function newOrOpen() {
  const saved = el('div', {}, el('p', { class: 'note', text: 'Looking…' }))
  const box = dialog(
    'Start a design',
    el('h3', { text: 'Start from one of these' }),
    el('div', { class: 'cards' }, ...TEMPLATES.map((t) => el('button', { class: 'card', onclick: () => pick(structuredClone(t), null) }, el('strong', { text: t.name }), el('span', { text: designSummaryText(t) })))),
    el('h3', { text: 'Or an empty lot' }),
    el('div', { class: 'cards' }, ...[1, 2, 3, 4].map((n) => el('button', { class: 'card', onclick: () => pick(blankDesign(n, n), null) }, el('strong', { text: `${n} × ${n} tiles` }), el('span', { text: n === 1 ? 'A house, a shop, a statue' : n === 2 ? 'A big shop, a park' : 'A landmark' })))),
    el('h3', { text: 'Your designs (src/data/designs)' }),
    saved,
  )
  async function pick(design: Design, savedAs: string | null) {
    if (!(await okToLeave())) return
    box.close()
    start(design, savedAs)
  }
  listDesigns()
    .then((designs) => {
      if (!designs.length) return saved.replaceChildren(el('p', { class: 'note', text: 'None yet. Saved designs show up here.' }))
      saved.replaceChildren(
        ...designs.map((d) =>
          el(
            'div',
            { class: 'saved-row' },
            el('div', {}, el('strong', { text: d.name }), el('span', { text: `${d.id}.json · ${d.size ? `${d.size.x}×${d.size.z}` : '?'} · ${d.parts} parts · ${useText(d.use)}` })),
            el('button', { text: 'Open', onclick: async () => pick(await openDesign(d.id), d.id) }),
            el(
              'button',
              {
                class: 'danger',
                text: 'Delete',
                onclick: async () => {
                  if (!(await confirmBox(`Delete “${d.name}” (src/data/designs/${d.id}.json)? It leaves the game too.`, 'Delete it'))) return
                  await deleteDesign(d.id)
                  if (openedAs === d.id) openedAs = null
                  box.close()
                  toast(`Deleted ${d.id}.json.`)
                },
              },
            ),
          ),
        ),
      )
    })
    .catch(() => saved.replaceChildren(el('p', { class: 'note', text: 'Saved designs need the Studio’s dev server: start it with npm run studio.' })))
}

// ---- Save

async function save() {
  const design = editor.design
  const id = designId(design.name)
  const use = design.use
  if (design.parts.length === 0) return toast('Put something on the lot first.', 'bad')
  // A design the game will use must be on its lot, and say what it's for.
  if (use) {
    const fit = lotFit(viewport.stats().extent, design.size)
    if (!fit.fits) return toast(`It sticks out of its lot at the ${fit.over.join(' and ')}. Move it in, or make the lot bigger (with nothing selected), then save.`, 'bad')
    if (use.as === 'look' && !BUILDINGS_BY_ID.has(use.building)) return toast('Choose which building it’s a new look for: click an empty spot, then “In the game”.', 'bad')
    const clash = BUILDINGS_BY_ID.get(id)
    if (use.as === 'decoration' && clash && clash.model !== designModel(id)) return toast(`The game already has a “${clash.name}”. Give the design another name.`, 'bad')
  }
  // Saving under the name of another design's file: ask first.
  if (id !== openedAs) {
    const existing = await listDesigns().catch(() => null)
    if (existing === null) return toast('The Studio’s dev server isn’t answering: start it with npm run studio.', 'bad')
    if (existing.some((d) => d.id === id) && !(await confirmBox(`There’s already a design saved as ${id}.json. Replace it with this one?`, 'Replace it'))) return
  }
  editor.setId(id)
  const problem = designProblem(editor.design)
  if (problem) return toast(`It can’t be saved: ${problem}.`, 'bad')
  try {
    const file = await saveDesign(editor.design)
    const renamed = openedAs !== null && openedAs !== id
    openedAs = id
    ui.savedText = startText = JSON.stringify(editor.design)
    ui.refresh()
    saveDraft()
    const where = !use ? 'It isn’t in the game yet: choose how under “In the game” (click an empty spot).' : use.as === 'decoration' ? 'In the game: Build → 🌳 Decor.' : `In the game, every ${BUILDINGS_BY_ID.get(use.building)?.name ?? use.building} looks like this now.`
    toast(`Saved to ${file}. ${where}${renamed ? ' (The design under its old name is still there too.)' : ''}`)
  } catch (err) {
    toast(`Couldn’t save: ${(err as Error).message}`, 'bad')
  }
}

// ---- Help

function help() {
  const keys: [string, string][] = [
    ['Click a part, then the lot', 'Put it there (Shift-click: put down more)'],
    ['Drag a part', 'Move it; it slides over tops, and windows slide along walls'],
    ['G', 'Grab: move the selected part with the pointer, click to put it down'],
    ['R  /  ⇧R', 'Turn it a quarter / a little'],
    ['Arrows', 'Move it a step (⇧: a tiny step); E / Q: up / down'],
    ['⌘D', 'A copy beside it'],
    ['M', 'A mirror copy on the other side of the lot'],
    ['Delete', 'Delete it (with what is attached to it)'],
    ['⌘Z  /  ⇧⌘Z', 'Undo / redo'],
    ['⌘S', 'Save into the game'],
    ['F', 'Zoom to the selected part (or all of it)'],
    ['1  3  7  0', 'Look from the front, the side, the top, the game’s corner'],
    ['Esc', 'Stop placing, put back what you’re moving, or let go'],
  ]
  dialog(
    'Keys and tips',
    el('div', { class: 'keys' }, ...keys.flatMap(([k, what]) => [el('kbd', { text: k }), el('span', { text: what })])),
    el('h3', { text: 'Tips' }),
    el(
      'ul',
      { class: 'tips' },
      el('li', { text: 'A tile is 1 across. A person is 0.24 tall, a door about 0.3.' }),
      el('li', { text: 'Windows, doors, awnings and signs go on walls: point at a wall and they face out.' }),
      el('li', { text: 'Whatever you put on something is attached to it: it moves, turns, copies and stays on its wall when that part changes size.' }),
      el('li', { text: 'Repeat (in a part’s settings) makes rows of windows, floors of a building, a line of trees.' }),
      el('li', { text: '👁 Game look shows it exactly as the game draws it, shaded in its corners. 🌙 shows the windows lit at night.' }),
      el('li', { text: 'Fewer triangles keep the game smooth: a whole town is drawn many times a second.' }),
    ),
  )
}

// ---- The keyboard

document.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement
  const typing = target.closest('input, textarea, select') !== null
  const command = e.metaKey || e.ctrlKey
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
  if (command && key === 's') return e.preventDefault(), save()
  if (command && key === 'o') return e.preventDefault(), newOrOpen()
  if (typing) {
    if (e.key === 'Escape') target.blur()
    return
  }
  if (document.querySelector('dialog[open]')) return
  if (command && key === 'z') return e.preventDefault(), e.shiftKey ? editor.redo() : editor.undo()
  if (command && key === 'y') return e.preventDefault(), editor.redo()
  const part = editor.selection
  if (command && key === 'd') {
    e.preventDefault()
    if (part) editor.duplicate(part.id)
    return
  }
  if (command || e.altKey) return
  const step = e.shiftKey ? 0.01 : viewport.snapStep || 0.05
  const arrows: Record<string, 'up' | 'down' | 'left' | 'right'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
  if (arrows[key]) {
    if (!part) return
    e.preventDefault()
    const direction = arrows[key]
    if (KINDS[part.kind]?.mount === 'wall') {
      // On a wall: up and down go up and down; left and right go along the wall.
      if (direction === 'up' || direction === 'down') return editor.nudge(part.id, 0, direction === 'up' ? step : -step, 0)
      const [dx, dz] = turnXZ(direction === 'right' ? step : -step, 0, part.turn)
      return editor.nudge(part.id, dx, 0, dz)
    }
    const [dx, dz] = arrowMove(direction, viewport.yaw)
    return editor.nudge(part.id, dx * step, 0, dz * step)
  }
  switch (key) {
    case 'Escape':
      ui.closePopover()
      viewport.cancel()
      break
    case 'Delete':
    case 'Backspace':
      if (part) {
        e.preventDefault()
        editor.remove(part.id)
      }
      break
    case 'r':
      if (part) editor.turn(part.id, e.shiftKey ? -15 : -90)
      break
    case 'g':
      viewport.grab()
      break
    case 'm':
      if (part) editor.mirror(part.id)
      break
    case 'f':
      viewport.frameSelection()
      break
    case 'e':
    case 'PageUp':
      if (part) editor.nudge(part.id, 0, step, 0)
      break
    case 'q':
    case 'PageDown':
      if (part) editor.nudge(part.id, 0, -step, 0)
      break
    case '1':
      viewport.setView('front')
      break
    case '3':
      viewport.setView('right')
      break
    case '7':
      viewport.setView('top')
      break
    case '0':
      viewport.setView('game')
      break
    case '?':
      help()
      break
  }
})
