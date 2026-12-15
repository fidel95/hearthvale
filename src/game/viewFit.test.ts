import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BUILDINGS_BY_ID } from './buildings'
import { OFFSET } from './CameraController'
import { NEIGHBORS, planTown } from './neighborData'
import { barInsets, farthestZoom, fitView, townBox, type GroundBox, type Insets } from './viewFit'

// World units from the top of the screen to the bottom at zoom 1 (VIEW_SIZE in Game.ts).
const VIEW_SIZE = 24
// The camera's farthest zoom on a wide screen (MIN_ZOOM in CameraController.ts).
const WIDE_ZOOM = 0.4

const DESKTOP = { width: 1280, height: 800 }
const PHONE = { width: 390, height: 844 }
// Roughly what the bars cover: the top bar, and the toolbar or visit bar.
const DESKTOP_BARS: Insets = { top: 60, bottom: 100, left: 0, right: 0 }
const PHONE_BARS: Insets = { top: 98, bottom: 95, left: 0, right: 0 }
// The usual corner view, turned a quarter at a time, and once twisted by hand.
const TURNS = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, 0.4]

const turned = (yaw: number) => OFFSET.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
const minZoomFor = (screen: { width: number; height: number }) => farthestZoom(WIDE_ZOOM, screen.width / screen.height)

// Fit a box the way CameraController.fit does.
function fit(box: GroundBox, screen: { width: number; height: number }, insets: Insets, yaw: number) {
  return fitView(box, turned(yaw), VIEW_SIZE, screen, insets, minZoomFor(screen), 1)
}

// Where the 8 corners of a box land on screen, in pixels, through a real
// three.js camera set up the way Game and CameraController set theirs up.
function cornersOnScreen(box: GroundBox, view: { target: THREE.Vector3; zoom: number }, screen: { width: number; height: number }, yaw: number) {
  const aspect = screen.width / screen.height
  const camera = new THREE.OrthographicCamera((-VIEW_SIZE * aspect) / 2, (VIEW_SIZE * aspect) / 2, VIEW_SIZE / 2, -VIEW_SIZE / 2, -100, 200)
  camera.zoom = view.zoom
  camera.updateProjectionMatrix()
  camera.position.copy(view.target).add(turned(yaw))
  camera.lookAt(view.target)
  camera.updateMatrixWorld()
  const points: { x: number; y: number }[] = []
  for (const x of [box.minX, box.maxX]) {
    for (const y of [0, box.height]) {
      for (const z of [box.minZ, box.maxZ]) {
        const p = new THREE.Vector3(x, y, z).project(camera) // -1..1 across the screen
        points.push({ x: ((p.x + 1) / 2) * screen.width, y: ((1 - p.y) / 2) * screen.height })
      }
    }
  }
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
}

// A town of w × d tiles with its corner at (x, z), and things 2 tiles tall on it.
const box = (x: number, z: number, w: number, d: number): GroundBox => ({ minX: x, maxX: x + w, minZ: z, maxZ: z + d, height: 2 })

describe('fitting a whole town on screen', () => {
  it('shows every corner of the town between the bars, on a desktop and a phone, however the view is turned', () => {
    // A grown town for the phone, and a big one for the desktop (a desktop
    // shows a grown town at the normal zoom, with room to spare).
    for (const [screen, bars, town] of [
      [DESKTOP, DESKTOP_BARS, box(-30, -26, 44, 40)],
      [PHONE, PHONE_BARS, box(-21, -17, 22, 18)],
    ] as const) {
      for (const yaw of TURNS) {
        const view = fit(town, screen, bars, yaw)
        const shown = cornersOnScreen(town, view, screen, yaw)
        const where = `${screen.width}×${screen.height}, turned ${yaw.toFixed(2)}`
        expect(shown.left, where).toBeGreaterThanOrEqual(bars.left - 0.5)
        expect(shown.right, where).toBeLessThanOrEqual(screen.width - bars.right + 0.5)
        expect(shown.top, where).toBeGreaterThanOrEqual(bars.top - 0.5)
        expect(shown.bottom, where).toBeLessThanOrEqual(screen.height - bars.bottom + 0.5)
        // And as big as it can be (it had to zoom out, but not to the limit):
        // it reaches right across the free area one way or the other.
        expect(view.zoom, where).toBeLessThan(1)
        expect(view.zoom, where).toBeGreaterThan(minZoomFor(screen))
        const fillsWidth = Math.abs(shown.right - shown.left - (screen.width - bars.left - bars.right)) < 1
        const fillsHeight = Math.abs(shown.bottom - shown.top - (screen.height - bars.top - bars.bottom)) < 1
        expect(fillsWidth || fillsHeight, where).toBe(true)
      }
    }
  })

  it('never zooms closer than the normal view, and puts a small town in the middle of the free area', () => {
    const town = box(-3, -2, 5, 4)
    for (const [screen, bars] of [[DESKTOP, DESKTOP_BARS], [PHONE, { top: 140, bottom: 90, left: 0, right: 0 }]] as const) {
      const view = fit(town, screen, bars, 0)
      expect(view.zoom).toBe(1)
      const shown = cornersOnScreen(town, view, screen, 0)
      expect((shown.left + shown.right) / 2).toBeCloseTo((bars.left + screen.width - bars.right) / 2, 3)
      expect((shown.top + shown.bottom) / 2).toBeCloseTo((bars.top + screen.height - bars.bottom) / 2, 3)
    }
  })

  it('shows a town too big for the farthest zoom as far out as allowed, still in the middle', () => {
    const world = box(-40, -40, 80, 80)
    const view = fit(world, PHONE, PHONE_BARS, 0)
    expect(view.zoom).toBe(minZoomFor(PHONE))
    const shown = cornersOnScreen(world, view, PHONE, 0)
    expect((shown.left + shown.right) / 2).toBeCloseTo(PHONE.width / 2, 3)
    expect((shown.top + shown.bottom) / 2).toBeCloseTo((PHONE_BARS.top + PHONE.height - PHONE_BARS.bottom) / 2, 3)
  })

  it('lets a phone held upright zoom out until its width shows as much as a wide screen shows top to bottom', () => {
    expect(farthestZoom(WIDE_ZOOM, 1280 / 800)).toBe(WIDE_ZOOM) // wide screens: as before
    expect(farthestZoom(WIDE_ZOOM, 844 / 390)).toBe(WIDE_ZOOM) // a phone turned sideways too
    const aspect = PHONE.width / PHONE.height
    const zoom = farthestZoom(WIDE_ZOOM, aspect)
    expect((VIEW_SIZE * aspect) / zoom).toBeCloseTo(VIEW_SIZE / WIDE_ZOOM) // 60 world units across
    expect(farthestZoom(WIDE_ZOOM, NaN)).toBe(WIDE_ZOOM) // before the screen has a size
  })

  it("fits every neighbor's town on a phone without reaching the zoom limit", () => {
    for (const n of NEIGHBORS) {
      for (const level of [1, 7, 20]) {
        const town = townBox(planTown(n, level, 'd'))!
        const view = fit(town, PHONE, PHONE_BARS, 0)
        expect(view.zoom, `${n.name} at level ${level}`).toBeGreaterThan(minZoomFor(PHONE))
        const shown = cornersOnScreen(town, view, PHONE, 0)
        expect(shown.left).toBeGreaterThanOrEqual(-0.5)
        expect(shown.right).toBeLessThanOrEqual(PHONE.width + 0.5)
      }
    }
  })
})

describe('townBox', () => {
  it('wraps every building, with turned ones taking their turned footprint', () => {
    const farm = BUILDINGS_BY_ID.get('farm-plot')!
    const wide = [...BUILDINGS_BY_ID.values()].find((t) => t.size.x !== t.size.z)!
    // At tile (40, 40) a footprint starts at world (0, 0): tiles run from -40 to 40.
    const plain = townBox([{ type: wide, tile: { x: 40, z: 40 }, rotation: 0 }])!
    expect([plain.maxX, plain.maxZ]).toEqual([wide.size.x, wide.size.z])
    const turnedBox = townBox([{ type: wide, tile: { x: 40, z: 40 }, rotation: 1 }])!
    expect([turnedBox.maxX, turnedBox.maxZ]).toEqual([wide.size.z, wide.size.x])
    const two = townBox([
      { type: farm, tile: { x: 30, z: 31 } },
      { type: farm, tile: { x: 45, z: 38 } },
    ])!
    expect([two.minX, two.minZ, two.maxX, two.maxZ]).toEqual([-10, -9, 5 + farm.size.x, -2 + farm.size.z])
  })

  it('is null for a town with nothing built', () => {
    expect(townBox([])).toBeNull()
  })
})

describe('barInsets', () => {
  const screen = { left: 0, top: 0, right: 390, bottom: 844 }

  it('counts each bar against the edge it sits by, with a little room to spare', () => {
    const topBar = { left: 0, top: 0, right: 390, bottom: 82 }
    const toolbar = { left: 45, top: 760, right: 345, bottom: 832 }
    // The coach's card is wide and sits low: it counts against the bottom,
    // even though it's nearer the left edge (12 px) than the bottom (96 px).
    const coach = { left: 12, top: 640, right: 378, bottom: 748 }
    expect(barInsets(screen, [topBar, toolbar, coach])).toEqual({ top: 90, bottom: 212, left: 0, right: 0 })
  })

  it('counts a tall bar (the toolbar on a phone held sideways) against the side it is on', () => {
    const wide = { left: 0, top: 0, right: 844, bottom: 390 }
    expect(barInsets(wide, [{ left: 8, top: 60, right: 80, bottom: 330 }])).toEqual({ top: 0, bottom: 0, left: 88, right: 0 })
  })

  it('ignores hidden bars, which measure 0 × 0', () => {
    expect(barInsets(screen, [{ left: 0, top: 0, right: 0, bottom: 0 }])).toEqual({ top: 0, bottom: 0, left: 0, right: 0 })
  })
})
