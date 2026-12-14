import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { BUILDINGS_BY_ID } from '../game/buildings'
import { loadCharacters, makeCharacter } from '../game/characters'
import { buildDesign, buildPart, KINDS, type Preset } from '../game/designParts'
import type { Part, Values } from '../game/designs'
import { Kit } from '../game/kit'
import { TownLights } from '../game/lighting'
import { createBuildingObject, disposeBuildingObject } from '../game/models'
import { bakeModelInBackground } from '../game/occlusion'
import { lookAt, newLook } from '../game/timeOfDay'
import { setWindowGlow } from '../game/windowGlow'
import type { Editor, Placement } from './Editor'
import { emptyExtent, faceOf, isTop, isWall, normTurn, placedExtent, rad, roofFit, round, snap, wallTurn, type Extent } from './placement'

// The Studio's 3D view: the design on its lot, lit by the game's own lights
// (lighting.ts, timeOfDay.ts), seen through the game's kind of camera (one
// without perspective, so sizes don't shrink with distance). It draws the
// Editor's design, and turns clicks and drags into changes to it:
//
// - placing: a part from the library follows the pointer (a see-through
//   "ghost") and lands where you click: on the ground, on top of something,
//   or, for windows and doors, flat on a wall, facing out;
// - moving: drag a part (or press G) and it slides over surfaces the same way;
// - anything else is the camera's: drag to turn round the design, right-drag
//   (or two fingers) to slide the view, scroll or pinch to zoom.

export type TimeOfDay = 'day' | 'golden' | 'night'
const HOURS: Record<TimeOfDay, number> = { day: 12, golden: 18.3, night: 22.5 }

// Where the camera looks from: the game's corner view, or square on.
export type View = 'game' | 'front' | 'right' | 'top'
const VIEWS: Record<View, THREE.Vector3> = {
  game: new THREE.Vector3(1, 1, 1), // like the game: from the front right corner, 35° up
  front: new THREE.Vector3(0, 0, 1),
  right: new THREE.Vector3(1, 0, 0),
  top: new THREE.Vector3(0, 1, 0.0001),
}
const CAMERA_DISTANCE = 30
// How many tiles fit top to bottom at zoom 1.
const VIEW_HEIGHT = 3

const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const COLORS = {
  grass: '#93cf70',
  lot: '#a3d982',
  grid: '#3e7a35',
  border: '#e08a2c',
  selected: '#ff8a1f',
  attached: '#ffc27a',
  asphalt: '#5a5e66',
  sidewalk: '#c9c3b6',
  dash: '#f6f7fb',
}
// How far a press may wander and still count as a click (pixels).
const CLICK = 4

// What the view is doing with the pointer.
type Mode =
  | { kind: 'idle' }
  | { kind: 'placing'; preset: Preset; ghost: THREE.Group; shape: string }
  | { kind: 'moving'; id: number; grab: boolean; family: Set<number>; offset: THREE.Vector2 | null }

// A part as drawn: its 3D object, what it was built from (so it's rebuilt
// only when that changes) and the space it takes up.
interface Shown {
  group: THREE.Group
  shape: string
  extent: Extent
  triangles: number
}

export class Viewport {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true })
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.OrthographicCamera()
  readonly controls: OrbitControls
  // Called when something worth showing in the panels changes (the mode, the time of day...).
  onStatus: () => void = () => {}

  snapStep = 0.05
  time: TimeOfDay = 'day'
  gameLook = false
  mode: Mode = { kind: 'idle' }

  private lights: TownLights
  private look = newLook()
  private shown = new Map<number, Shown>()
  private parts = new THREE.Group() // every part's object
  private outline = new THREE.Group() // the selected part's edges
  private stage = new THREE.Group() // the lot, the grid, the street
  private neighborIds: [string, string] = ['', '']
  private person: THREE.Group | null = null
  private preview: THREE.Object3D | null = null // the game look
  private previewRun = 0
  private stageKey = ''
  private showStreet = true
  private showPerson = true
  private measured = new Map<string, Extent>()
  private raycaster = new THREE.Raycaster()
  private pointer = new THREE.Vector2()
  private down: { x: number; y: number } | null = null
  private pressed: number | null = null
  private dirty = true
  private container: HTMLElement
  private editor: Editor

  constructor(container: HTMLElement, editor: Editor) {
    this.container = container
    this.editor = editor
    // The game's renderer settings (Game.ts), so colors look the same.
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.toneMappingExposure = 1.05
    container.append(this.renderer.domElement)

    // Our pointer handling goes on before the camera's, so it can claim a
    // press (on a part) before the camera starts turning.
    const canvas = this.renderer.domElement
    canvas.addEventListener('pointerdown', (e) => this.pointerDown(e))
    canvas.addEventListener('pointermove', (e) => this.pointerMove(e))
    canvas.addEventListener('pointerup', (e) => this.pointerUp(e))
    canvas.addEventListener('pointerleave', () => this.hideGhost())
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.maxPolarAngle = Math.PI / 2 // never below the ground
    this.controls.minZoom = 0.3
    this.controls.maxZoom = 12
    this.controls.addEventListener('change', () => (this.dirty = true))

    // The sun's shadows only need to cover the lot and its neighbors, so the
    // shadow picture covers a small box: sharper shadows.
    this.lights = new TownLights(this.scene, 2048)
    Object.assign(this.lights.sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 })
    this.lights.sun.shadow.camera.updateProjectionMatrix()

    this.scene.add(this.stage, this.parts, this.outline)
    this.buildGround()
    this.setTime('day')
    this.setView('game')

    new ResizeObserver(() => this.resize()).observe(container)
    this.resize()
    editor.onChange(() => this.sync())
    this.sync()
    this.frame()

    // A resident to show the size of things (characters.ts). If they can't load, there's no one.
    loadCharacters()
      .then(() => this.placePerson())
      .catch(() => {})
  }

  // ---- Drawing the design

  // Bring the 3D objects in line with the design: build new or changed
  // parts, move the rest, drop deleted ones.
  sync() {
    const design = this.editor.design
    const live = new Set<number>()
    for (const part of design.parts) {
      live.add(part.id)
      const shape = shapeKey(part)
      let shown = this.shown.get(part.id)
      if (!shown || shown.shape !== shape) {
        if (shown) this.drop(shown)
        shown = this.build(part, shape)
        this.shown.set(part.id, shown)
      }
      shown.group.position.set(part.x, part.y, part.z)
      shown.group.rotation.y = rad(part.turn)
    }
    for (const [id, shown] of this.shown) {
      if (live.has(id)) continue
      this.drop(shown)
      this.shown.delete(id)
    }
    this.updateStage()
    this.updateOutline()
    // The game look shows the design as it was: an edit goes back to editing.
    if (this.gameLook) this.setGameLook(false)
    this.dirty = true
  }

  // One part's 3D object: built by the kit at the origin, then moved into place.
  private build(part: Part, shape: string): Shown {
    const kit = new Kit()
    buildPart(kit, part, false)
    const group = kit.build()
    let triangles = 0
    group.traverse((o) => {
      o.userData.partId = part.id
      if (o instanceof THREE.Mesh) triangles += o.geometry.getAttribute('position').count / 3
    })
    const box = new THREE.Box3().setFromObject(group)
    const extent: Extent = box.isEmpty() ? emptyExtent() : { min: box.min.toArray(), max: box.max.toArray() }
    this.measured.set(shape, extent)
    this.parts.add(group)
    return { group, shape, extent, triangles }
  }

  private drop(shown: Shown) {
    shown.group.removeFromParent()
    disposeGeometry(shown.group)
  }

  // The space a part takes up in its own coordinates (for the Editor): from
  // its drawn object if it has one like it, or by building it on the side.
  measure(part: Part): Extent {
    const shape = shapeKey(part)
    const known = this.measured.get(shape)
    if (known) return known
    const kit = new Kit()
    buildPart(kit, part, false)
    const group = kit.build()
    const box = new THREE.Box3().setFromObject(group)
    disposeGeometry(group)
    const extent: Extent = box.isEmpty() ? emptyExtent() : { min: box.min.toArray(), max: box.max.toArray() }
    // Remember a few hundred, so dragging a slider doesn't rebuild the same shape twice.
    if (this.measured.size > 400) this.measured.clear()
    this.measured.set(shape, extent)
    return extent
  }

  // Numbers for the design panel: how big it is, how much there is to draw,
  // and the space all of it takes up.
  stats(): { triangles: number; extent: Extent } {
    let triangles = 0
    const extent = emptyExtent()
    for (const part of this.editor.design.parts) {
      const shown = this.shown.get(part.id)
      if (!shown) continue
      triangles += shown.triangles
      placedExtent(shown.extent, part, extent)
    }
    return { triangles, extent }
  }

  // Orange edges round the selected part, and paler ones round what's
  // attached to it (those move with it).
  private updateOutline() {
    for (const line of [...this.outline.children]) {
      line.removeFromParent()
      ;(line as THREE.LineSegments).geometry.dispose()
    }
    const selected = this.editor.selection
    if (!selected) return
    for (const part of this.editor.family(selected.id)) {
      const shown = this.shown.get(part.id)
      if (!shown) continue
      shown.group.updateMatrixWorld(true)
      const front = part === selected ? OUTLINE.selected : OUTLINE.attached
      shown.group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        const edges = new THREE.EdgesGeometry(o.geometry, 35)
        // The selected part's edges show faintly through what's in front of
        // it too; the attached parts' only where they show.
        for (const material of part === selected ? [front, OUTLINE.behind] : [front]) {
          const line = new THREE.LineSegments(edges, material)
          line.matrixAutoUpdate = false
          line.matrix.copy(o.matrixWorld)
          line.renderOrder = material === OUTLINE.behind ? 2 : 1
          this.outline.add(line)
        }
      })
    }
  }

  // ---- The game look: the whole design as the game draws it

  async setGameLook(on: boolean) {
    this.gameLook = on
    const run = ++this.previewRun
    if (this.preview) {
      this.preview.removeFromParent()
      disposeGeometry(this.preview)
      this.preview = null
    }
    this.parts.visible = !on
    this.outline.visible = !on
    this.dirty = true
    this.onStatus()
    if (!on) return
    // One model of every part, merged by finish, shaded in its corners
    // (occlusion.ts), as loadModel does for the game.
    const kit = new Kit()
    buildDesign(kit, this.editor.design)
    const model = kit.build()
    await bakeModelInBackground(model, { ground: 0 })
    if (run !== this.previewRun) return disposeGeometry(model)
    this.preview = model
    this.scene.add(model)
    this.dirty = true
  }

  // ---- Light and camera

  setTime(time: TimeOfDay) {
    this.time = time
    lookAt(HOURS[time], this.look)
    this.lights.setLook(this.look)
    // Windows light up after dark, as in the game (windowGlow.ts).
    setWindowGlow(this.look.glow)
    this.scene.background = this.look.background
    this.dirty = true
    this.onStatus()
  }

  setView(view: View) {
    const target = this.controls.target
    this.camera.position.copy(VIEWS[view]).normalize().multiplyScalar(CAMERA_DISTANCE).add(target)
    this.camera.lookAt(target)
    this.controls.update()
    this.dirty = true
  }

  // Turn the view a quarter round the design (like the game's ⟲ ⟳).
  turnView(quarters: number) {
    const target = this.controls.target
    const offset = this.camera.position.clone().sub(target).applyAxisAngle(new THREE.Vector3(0, 1, 0), (quarters * Math.PI) / 2)
    this.camera.position.copy(target).add(offset)
    this.controls.update()
    this.dirty = true
  }

  // Which way the camera looks from, in degrees (0 = from the front), for the arrow keys.
  get yaw(): number {
    const offset = this.camera.position.clone().sub(this.controls.target)
    return normTurn((Math.atan2(offset.x, offset.z) * 180) / Math.PI)
  }

  // Zoom to fit the selected part, or the whole design.
  frameSelection() {
    const selected = this.editor.selection
    const box = new THREE.Box3()
    if (selected) box.setFromObject(this.shown.get(selected.id)?.group ?? this.parts)
    else box.setFromObject(this.parts)
    if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 0.5, 0.5))
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3()).length()
    const offset = this.camera.position.clone().sub(this.controls.target)
    this.controls.target.copy(center)
    this.camera.position.copy(center).add(offset)
    this.camera.zoom = THREE.MathUtils.clamp((VIEW_HEIGHT / Math.max(0.3, size)) * 0.65, this.controls.minZoom, this.controls.maxZoom)
    this.camera.updateProjectionMatrix()
    this.controls.update()
    this.dirty = true
  }

  private resize() {
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    this.renderer.setSize(w, h)
    const aspect = w / h
    Object.assign(this.camera, { left: (-VIEW_HEIGHT * aspect) / 2, right: (VIEW_HEIGHT * aspect) / 2, top: VIEW_HEIGHT / 2, bottom: -VIEW_HEIGHT / 2, near: 0.1, far: 200 })
    this.camera.updateProjectionMatrix()
    this.dirty = true
  }

  // Draw only when something changed (or the camera is still gliding to a stop).
  private frame = () => {
    requestAnimationFrame(this.frame)
    const moved = this.controls.update()
    if (!moved && !this.dirty) return
    this.dirty = false
    this.lights.aim(this.controls.target, 0)
    this.renderer.render(this.scene, this.camera)
  }

  // A picture of the view, for saving.
  snapshot(): string {
    this.lights.aim(this.controls.target, 0)
    this.renderer.render(this.scene, this.camera)
    return this.renderer.domElement.toDataURL('image/png')
  }

  // ---- The lot and what's round it

  setStreet(on: boolean) {
    this.showStreet = on
    this.stageKey = ''
    this.updateStage()
  }

  setPerson(on: boolean) {
    this.showPerson = on
    if (this.person) this.person.visible = on
    this.dirty = true
  }

  // A building from the game beside the lot, to compare sizes: side 0 is
  // the left, 1 the right ('' for none).
  setNeighbor(side: 0 | 1, buildingId: string) {
    this.neighborIds[side] = buildingId
    this.stageKey = ''
    this.updateStage()
  }

  get neighborsShown(): [string, string] {
    return [...this.neighborIds]
  }

  // The big grass ground, drawn once.
  private buildGround() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: COLORS.grass, roughness: 1 }))
    ground.receiveShadow = true
    ground.position.y = -0.002
    this.scene.add(ground)
  }

  // The lot (its size can change), the tile grid, the street in front,
  // and the neighbors. Rebuilt only when one of those changes.
  private updateStage() {
    const size = this.editor.design.size
    const key = JSON.stringify([size, this.showStreet, this.neighborIds])
    if (key === this.stageKey) return
    this.stageKey = key
    for (const child of [...this.stage.children]) {
      child.removeFromParent()
      if (child.userData.building) disposeBuildingObject(child)
      else disposeGeometry(child)
    }

    // The lot: paler grass, with a dashed orange edge.
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(size.x, size.z).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: COLORS.lot, roughness: 1 }))
    lot.receiveShadow = true
    lot.position.y = 0.001
    const hx = size.x / 2
    const hz = size.z / 2
    const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-hx, 0.004, -hz), new THREE.Vector3(hx, 0.004, -hz), new THREE.Vector3(hx, 0.004, hz), new THREE.Vector3(-hx, 0.004, hz)]), new THREE.LineDashedMaterial({ color: COLORS.border, dashSize: 0.08, gapSize: 0.05 }))
    edge.computeLineDistances()
    this.stage.add(lot, edge)

    // A faint line between tiles, ten tiles round.
    const lines: number[] = []
    const reach = 10
    for (let i = -reach; i <= reach; i++) {
      const x = i + (size.x % 2 ? 0.5 : 0)
      const z = i + (size.z % 2 ? 0.5 : 0)
      lines.push(x, 0.003, -reach, x, 0.003, reach, -reach, 0.003, z, reach, 0.003, z)
    }
    const grid = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)), new THREE.LineBasicMaterial({ color: COLORS.grid, transparent: true, opacity: 0.18 }))
    this.stage.add(grid)

    // A street along the front (+z), as buildings face their road in the game.
    if (this.showStreet) {
      const front = hz
      const box = (w: number, h: number, d: number, x: number, z: number, color: string) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }))
        mesh.position.set(x, 0, z)
        mesh.receiveShadow = true
        this.stage.add(mesh)
      }
      box(24, 0.05, 0.16, 0, front + 0.08, COLORS.sidewalk)
      box(24, 0.03, 0.68, 0, front + 0.5, COLORS.asphalt)
      box(24, 0.05, 0.16, 0, front + 0.92, COLORS.sidewalk)
      for (let x = -11.85; x < 12; x += 0.3) box(0.14, 0.032, 0.025, x, front + 0.5, COLORS.dash)
    }

    // Buildings from the game next door, their fronts in line with the lot's.
    this.neighborIds.forEach((id, side) => {
      const type = id ? BUILDINGS_BY_ID.get(id) : undefined
      if (!type) return
      const building = createBuildingObject(type)
      building.userData.building = true
      building.position.set((side === 0 ? -1 : 1) * (hx + type.size.x / 2), 0, hz - type.size.z / 2)
      this.stage.add(building)
      ;(building.userData.ready as Promise<void> | undefined)?.then(() => (this.dirty = true))
    })
    this.placePerson()
    this.dirty = true
  }

  // The resident stands on the sidewalk at the front right corner of the lot.
  private placePerson() {
    if (!this.person) {
      const character = makeCharacter()
      if (!character) return
      character.play('idle', 0)
      character.mixer.update(0.4)
      this.person = character.root
      this.scene.add(this.person)
    }
    const size = this.editor.design.size
    this.person.position.set(size.x / 2 - 0.12, this.showStreet ? 0.05 : 0, size.z / 2 + 0.08)
    this.person.rotation.y = rad(20)
    this.person.visible = this.showPerson
    this.dirty = true
  }

  // ---- Placing, picking and moving

  // Start placing a part from the library: it follows the pointer until a click.
  startPlacing(preset: Preset) {
    this.stopPlacing()
    if (this.gameLook) this.setGameLook(false)
    this.mode = { kind: 'placing', preset, ghost: new THREE.Group(), shape: '' }
    this.setGhost(preset.values ?? {})
    this.mode.ghost.visible = false
    this.renderer.domElement.style.cursor = 'copy'
    this.onStatus()
  }

  // The see-through part following the pointer, built with these settings
  // (rebuilt only when they change: a roof takes the size of each building
  // it's held over).
  private setGhost(values: Values) {
    const mode = this.mode
    if (mode.kind !== 'placing') return
    const full = { ...KINDS[mode.preset.kind].defaults, ...mode.preset.values, ...values }
    const shape = JSON.stringify(full)
    if (shape === mode.shape) return
    const kit = new Kit()
    buildPart(kit, { id: 0, kind: mode.preset.kind, x: 0, y: 0, z: 0, turn: 0, values: full }, false)
    const ghost = kit.build()
    ghost.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.material = ghostMaterial(o.material as THREE.Material)
        o.castShadow = false
      }
    })
    ghost.position.copy(mode.ghost.position)
    ghost.rotation.copy(mode.ghost.rotation)
    ghost.visible = mode.ghost.visible
    mode.ghost.removeFromParent()
    disposeGeometry(mode.ghost)
    this.scene.add(ghost)
    mode.ghost = ghost
    mode.shape = shape
  }

  // Where the part being placed would go, and with what settings: a roof
  // held over a building fits it (placement.ts roofFit).
  private placingAt(mode: Extract<Mode, { kind: 'placing' }>): { at: Placement; values: Values; building?: Values } | null {
    const at = this.placementFor(KINDS[mode.preset.kind].mount, new Set(), 0)
    if (!at) return null
    const fit = at.face === 'top' && at.on !== undefined ? roofFit(mode.preset.kind, this.editor.part(at.on)) : null
    if (!fit) return { at, values: mode.preset.values ?? {} }
    return { at: { ...at, ...fit.at }, values: { ...mode.preset.values, ...fit.values }, building: fit.building }
  }

  stopPlacing() {
    if (this.mode.kind !== 'placing') return
    this.mode.ghost.removeFromParent()
    disposeGeometry(this.mode.ghost)
    this.mode = { kind: 'idle' }
    this.renderer.domElement.style.cursor = ''
    this.dirty = true
    this.onStatus()
  }

  // Start moving the selected part with the pointer (the G key): it follows
  // until a click, or Esc puts it back.
  grab() {
    const part = this.editor.selection
    if (!part || this.mode.kind !== 'idle') return
    this.startMoving(part.id, true)
  }

  // Esc: stop placing, or put a part being moved back where it was.
  cancel() {
    if (this.mode.kind === 'placing') return this.stopPlacing()
    if (this.mode.kind === 'moving') {
      const changed = this.editor.canUndo
      this.mode = { kind: 'idle' }
      this.editor.end()
      if (changed) this.editor.undo()
      this.renderer.domElement.style.cursor = ''
      this.onStatus()
      return
    }
    this.editor.select(null)
  }

  private startMoving(id: number, grab: boolean) {
    this.editor.begin()
    this.mode = { kind: 'moving', id, grab, family: new Set(this.editor.family(id).map((p) => p.id)), offset: null }
    this.renderer.domElement.style.cursor = 'grabbing'
    this.onStatus()
  }

  private finishMoving() {
    this.mode = { kind: 'idle' }
    this.editor.end()
    this.renderer.domElement.style.cursor = ''
    this.onStatus()
  }

  private pointerDown(e: PointerEvent) {
    this.setPointer(e)
    if (e.button !== 0) return // the right button slides the view (the camera's)
    this.down = { x: e.clientX, y: e.clientY }
    // While placing or grabbing, a click is ours: the camera stays put.
    if (this.mode.kind !== 'idle') {
      this.controls.enabled = false
      return
    }
    const id = this.pick()
    this.pressed = id
    if (id !== null) {
      this.editor.select(id)
      this.controls.enabled = false
    }
  }

  private pointerMove(e: PointerEvent) {
    this.setPointer(e)
    const mode = this.mode
    if (mode.kind === 'placing') {
      const placing = this.placingAt(mode)
      if (placing) this.setGhost(placing.values)
      mode.ghost.visible = placing !== null
      if (placing) {
        mode.ghost.position.set(placing.at.x, placing.at.y, placing.at.z)
        mode.ghost.rotation.y = rad(placing.at.turn)
      }
      this.dirty = true
      return
    }
    if (mode.kind === 'moving') return this.moveTo(mode)
    // Pressed on a part and dragged far enough: start moving it.
    if (this.pressed !== null && this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > CLICK) {
      this.startMoving(this.pressed, false)
      this.pressed = null
      return
    }
    if (!this.down) this.renderer.domElement.style.cursor = this.pick() !== null ? 'grab' : ''
  }

  private pointerUp(e: PointerEvent) {
    if (e.button !== 0) return
    const click = this.down !== null && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) <= CLICK
    const mode = this.mode
    if (mode.kind === 'placing' && click) {
      const kind = KINDS[mode.preset.kind]
      const placing = this.placingAt(mode)
      if (placing) {
        // One step for Undo, even when the building loses its rim too.
        this.editor.begin()
        if (placing.building && placing.at.on !== undefined) this.editor.setValues(placing.at.on, placing.building)
        this.editor.add(mode.preset.kind, placing.values, placing.at, mode.preset.name !== kind.name ? mode.preset.name : undefined)
        this.editor.end()
        // Shift-click places another of the same; a plain click is done.
        if (!e.shiftKey) this.stopPlacing()
      }
    } else if (mode.kind === 'moving' && (!mode.grab || click)) this.finishMoving()
    else if (mode.kind === 'idle' && this.pressed === null && click) this.editor.select(null)
    this.pressed = null
    this.down = null
    this.controls.enabled = true
  }

  // Move the part being moved to wherever the pointer is.
  private moveTo(mode: Extract<Mode, { kind: 'moving' }>) {
    const part = this.editor.part(mode.id)
    if (!part) return this.finishMoving()
    const mount = KINDS[part.kind]?.mount ?? 'ground'
    const at = this.placementFor(mount, mode.family, part.turn)
    if (!at) return
    // Things on the ground keep the spot you took hold of under the pointer,
    // rather than jumping to put their middle there.
    if (mount === 'ground') {
      mode.offset ??= new THREE.Vector2(part.x - at.x, part.z - at.z)
      at.x = snap(at.x + mode.offset.x, this.snapStep)
      at.z = snap(at.z + mode.offset.y, this.snapStep)
    }
    this.editor.place(part.id, at)
  }

  private hideGhost() {
    if (this.mode.kind !== 'placing') return
    this.mode.ghost.visible = false
    this.dirty = true
  }

  private setPointer(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
  }

  // The part under the pointer, or null.
  private pick(): number | null {
    if (this.gameLook) return null
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hit = this.raycaster.intersectObject(this.parts, true).find((h) => h.object instanceof THREE.Mesh)
    return hit ? (hit.object.userData.partId as number) : null
  }

  // Where a part would go if dropped at the pointer. Parts that stand go on
  // the first top (a floor, a roof, the ground) under the pointer; parts for
  // walls go flat on the first wall, facing out. `skip`: the parts being
  // moved, which mustn't land on themselves. `turn`: a standing part's turn.
  private placementFor(mount: 'ground' | 'wall', skip: Set<number>, turn: number): Placement | null {
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hits = this.raycaster.intersectObject(this.parts, true).filter((h) => h.object instanceof THREE.Mesh && !skip.has(h.object.userData.partId as number))
    const step = this.snapStep
    const hit = hits[0]
    if (hit?.face) {
      const owner = this.editor.part(hit.object.userData.partId as number)
      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
      if (owner && mount === 'wall' && isWall(normal.y)) {
        // Flat on the wall, facing out. Snapped along the wall and up it,
        // counting from the part it's on, so a row of windows lines up.
        const along = new THREE.Vector3(normal.z, 0, -normal.x).normalize()
        const from = new THREE.Vector3(owner.x, owner.y, owner.z)
        const point = hit.point.clone()
        const run = point.clone().sub(from).dot(along)
        point.addScaledVector(along, snap(run, step) - run)
        point.y = owner.y + snap(point.y - owner.y, step)
        return { x: round(point.x), y: round(point.y), z: round(point.z), turn: wallTurn(normal.x, normal.z), on: owner.id, face: faceOf(normal.x, normal.y, normal.z, owner.turn) }
      }
      if (owner && isTop(normal.y)) return { x: snap(hit.point.x, step), y: round(hit.point.y), z: snap(hit.point.z, step), turn, on: owner.id, face: 'top' }
    }
    // On the ground.
    const point = this.raycaster.ray.intersectPlane(GROUND, new THREE.Vector3())
    if (!point) return null
    return { x: snap(point.x, step), y: 0, z: snap(point.z, step), turn, on: undefined, face: undefined }
  }

  // ---- Pictures of the view, for checking it

  get partCount() {
    return this.shown.size
  }
}

// Edge lines: bright where they show, faint where they're behind something.
const OUTLINE = {
  selected: new THREE.LineBasicMaterial({ color: COLORS.selected }),
  attached: new THREE.LineBasicMaterial({ color: COLORS.attached, transparent: true, opacity: 0.7 }),
  behind: new THREE.LineBasicMaterial({ color: COLORS.selected, transparent: true, opacity: 0.22, depthTest: false }),
}

// What a part is built from, as text: if it's the same, the part needn't be rebuilt.
function shapeKey(part: Part): string {
  return JSON.stringify([part.kind, part.values, part.repeat ?? null])
}

// See-through copies of the kit's materials, for the ghost of a part being placed.
const ghosts = new WeakMap<THREE.Material, THREE.Material>()
function ghostMaterial(material: THREE.Material): THREE.Material {
  let ghost = ghosts.get(material)
  if (!ghost) {
    ghost = material.clone()
    ghost.transparent = true
    ghost.opacity = 0.55
    ghost.depthWrite = false
    ghosts.set(material, ghost)
  }
  return ghost
}

// Free the shapes of something no longer drawn (the materials are shared,
// so they stay).
function disposeGeometry(object: THREE.Object3D) {
  object.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments || o instanceof THREE.Line) o.geometry.dispose()
  })
}
