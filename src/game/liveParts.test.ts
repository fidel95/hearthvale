import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BUILDING_TYPES, BUILDINGS_BY_ID, PRIZE_TYPES } from './buildings'
import { Kit } from './kit'
import { KIT_MODELS, LILY_PAD_RADIUS, LILY_PADS, POND_WATER, pondShore } from './kitModels'
import {
  BEAM_OPACITY,
  BEAM_SECONDS,
  ClockTime,
  CLOCK_FACE,
  createLiveParts,
  DUCK_LOOP,
  DUCKLING_LAG,
  duckAt,
  FOUNTAIN,
  handAngles,
  LIGHTHOUSE_LAMP,
  LIVE_MODELS,
  beamTurn,
  TICK_MS,
} from './liveParts'
import { setClockHour, setStill } from './liveState'
import { createBuildingObject, disposeBuildingObject } from './models'
import { setWindowGlow } from './windowGlow'

// Buildings' moving parts (liveParts.ts): the Clock Tower's hands, the
// Lighthouse's beam, the Duck Pond's ducks and the Fountain's water.

afterEach(() => {
  setStill(false)
  setWindowGlow(0)
  vi.restoreAllMocks()
})

// Call a part's animate hook (as CityView does every frame).
const animate = (part: THREE.Object3D, seconds: number) => part.userData.animate(seconds)
// A model as the game builds it (kitModels.ts), without its moving parts.
function model(name: string): THREE.Group {
  const kit = new Kit()
  KIT_MODELS[name](kit)
  return kit.build()
}

describe('which buildings move', () => {
  it('only models that buildings use have moving parts', () => {
    for (const url of LIVE_MODELS) expect([...BUILDING_TYPES, ...PRIZE_TYPES].some((t) => t.model === url), url).toBe(true)
  })

  it('every other model has none, and nor does a new look from the Design Studio', () => {
    expect(createLiveParts('kit:statue')).toBeNull()
    expect(createLiveParts('design:my-pond')).toBeNull()
    expect(createLiveParts('/models/suburban/building-type-a.glb')).toBeNull()
  })

  it('come with the building, on its lot', async () => {
    for (const id of ['clock-tower', 'lighthouse', 'pond', 'fountain']) {
      const obj = createBuildingObject(BUILDINGS_BY_ID.get(id)!)
      await obj.userData.ready
      const parts: THREE.Object3D[] = []
      obj.traverse((o) => typeof o.userData.animate === 'function' && parts.push(o))
      expect(parts, id).toHaveLength(1)
      const box = new THREE.Box3().setFromObject(parts[0])
      if (!box.isEmpty()) expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z), id).toBeLessThan(1)
    }
  })

  it('free what is theirs when the building goes, and keep what is shared', () => {
    const hands = createLiveParts('kit:clock-tower') as THREE.InstancedMesh
    const group = new THREE.Group().add(hands)
    const freed = vi.spyOn(hands, 'dispose')
    const shapeFreed = vi.spyOn(hands.geometry, 'dispose')
    disposeBuildingObject(group)
    expect(freed).toHaveBeenCalled() // its list of where each hand goes
    expect(shapeFreed).not.toHaveBeenCalled() // the hands' shape, shared by every clock
  })
})

describe('the Clock Tower', () => {
  it('works out how far round each hand is', () => {
    expect(handAngles(12 * 60)).toEqual({ hour: 0, minute: 0 })
    expect(handAngles(15 * 60).hour).toBeCloseTo(Math.PI / 2, 10) // three o'clock
    expect(handAngles(10 * 60 + 15).minute).toBeCloseTo(Math.PI / 2, 10) // a quarter past
    expect(handAngles(9 * 60 + 30).hour).toBeCloseTo((9.5 / 12) * Math.PI * 2, 10) // half past: halfway to ten
  })

  // Which way a hand points, in the world, and which way it should, as you
  // look at its face: clockwise from twelve, the face's right being your right.
  function hands(hour: number) {
    setClockHour(hour)
    const mesh = createLiveParts('kit:clock-tower') as THREE.InstancedMesh
    const matrix = new THREE.Matrix4()
    return [0, 1, 2, 3].flatMap((face) =>
      [0, 1].map((i) => {
        mesh.getMatrixAt(face * 2 + i, matrix)
        const base = new THREE.Vector3().setFromMatrixPosition(matrix)
        const pointing = new THREE.Vector3(0, 1, 0).applyMatrix4(matrix).sub(base)
        const out = new THREE.Vector3(base.x, 0, base.z).normalize() // the face looks this way
        const right = out.clone().negate().cross(new THREE.Vector3(0, 1, 0)) // your right, looking at it
        const angle = i === 0 ? handAngles(hour * 60).hour : handAngles(hour * 60).minute
        const should = right.multiplyScalar(Math.sin(angle)).add(new THREE.Vector3(0, Math.cos(angle), 0))
        return { base, out, length: pointing.length(), pointing: pointing.normalize(), should }
      }),
    )
  }

  it('shows the time on all four faces, clockwise as you look at each', () => {
    for (const hour of [10 + 10 / 60, 15.75, 0, 6.5]) {
      for (const hand of hands(hour)) expect(hand.pointing.distanceTo(hand.should), `${hour}`).toBeLessThan(1e-6)
    }
  })

  it('has a hand pair on each face, on the hub, with the minute hand the longer', () => {
    const all = hands(12)
    const faces = new Set(all.map((h) => h.out.toArray().map(Math.round).join(',')))
    expect(faces.size).toBe(4)
    for (const hand of all) {
      expect(hand.base.y).toBeCloseTo(CLOCK_FACE.y, 5) // (the graphics card keeps places to about 7 digits)
      expect(Math.hypot(hand.base.x, hand.base.z)).toBeGreaterThanOrEqual(CLOCK_FACE.out - 1e-6)
      expect(Math.hypot(hand.base.x, hand.base.z)).toBeLessThan(CLOCK_FACE.out + 0.02)
    }
    expect(all[1].length).toBeGreaterThan(all[0].length * 1.5)
  })

  it('ticks over to the next minute, easing to a stop', () => {
    const time = new ClockTime(600)
    expect(time.update(600, 0, false)).toBe(false) // nothing new
    time.update(601, 1000, false)
    expect(time.shown).toBe(600) // just starting
    time.update(601, 1000 + TICK_MS / 4, false)
    expect(time.shown).toBeGreaterThan(600.5) // most of the way in the first quarter
    time.update(601, 1000 + TICK_MS, false)
    expect(time.shown).toBe(601)
  })

  it('jumps for bigger changes, and with Reduce motion', () => {
    const time = new ClockTime(600)
    time.update(720, 0, false) // the time of day changed to Day in Settings
    expect(time.shown).toBe(720)
    time.update(721, 100, true) // Reduce motion: no tick
    expect(time.shown).toBe(721)
    time.update(700, 200, false) // backward: straight there
    expect(time.shown).toBe(700)
  })

  it('carries on from where the hands are if another minute comes mid-tick', () => {
    const time = new ClockTime(600)
    time.update(601, 0, false)
    time.update(601, TICK_MS / 2, false)
    const halfway = time.shown
    time.update(602, TICK_MS / 2, false)
    expect(time.shown).toBe(halfway) // no jump back
    time.update(602, TICK_MS * 2, false)
    expect(time.shown).toBe(602)
  })

  it('follows the hour the game shows', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(0)
    setClockHour(10)
    const mesh = createLiveParts('kit:clock-tower') as THREE.InstancedMesh
    const before = new THREE.Matrix4()
    mesh.getMatrixAt(1, before)
    setClockHour(10 + 1 / 60)
    animate(mesh, 0)
    now.mockReturnValue(TICK_MS)
    animate(mesh, 0)
    const after = new THREE.Matrix4()
    mesh.getMatrixAt(1, after)
    expect(after.equals(before)).toBe(false) // the minute hand moved on
  })
})

describe('the Lighthouse', () => {
  it('shines from its lamp room', () => {
    // The lamp room's glowing glass is the model's only glowing part.
    const glow = model('lighthouse').children.find((o) => (o as THREE.Mesh).material instanceof THREE.MeshBasicMaterial) as THREE.Mesh
    const center = new THREE.Box3().setFromObject(glow).getCenter(new THREE.Vector3())
    expect(center.distanceTo(new THREE.Vector3(LIGHTHOUSE_LAMP.x, LIGHTHOUSE_LAMP.y, LIGHTHOUSE_LAMP.z))).toBeLessThan(0.01)
  })

  it('has no beam until it is dark (so none in pictures or the ghost you place)', () => {
    const lamp = createLiveParts('kit:lighthouse')!
    expect(lamp.getObjectByName('lighthouse-beam')).toBeUndefined()
    setWindowGlow(0)
    animate(lamp, 1)
    expect(lamp.getObjectByName('lighthouse-beam')).toBeUndefined()
  })

  it('fades in with the street lamps, and goes again by day', () => {
    const lamp = createLiveParts('kit:lighthouse')!
    setWindowGlow(0.5)
    animate(lamp, 1)
    const beam = lamp.getObjectByName('lighthouse-beam') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
    expect(beam.visible).toBe(true)
    expect(beam.material.opacity).toBeCloseTo(BEAM_OPACITY / 2, 10)
    setWindowGlow(1)
    animate(lamp, 1)
    expect(beam.material.opacity).toBeCloseTo(BEAM_OPACITY, 10)
    setWindowGlow(0)
    animate(lamp, 1)
    expect(beam.visible).toBe(false)
  })

  it('sweeps round once every BEAM_SECONDS, clockwise from above', () => {
    expect(beamTurn(0)).toBeCloseTo(0, 10)
    expect(beamTurn(BEAM_SECONDS / 4)).toBeCloseTo(-Math.PI / 2, 10)
    expect(beamTurn(BEAM_SECONDS * 3)).toBeCloseTo(0, 10)
  })

  it('is left out with Reduce motion', () => {
    const lamp = createLiveParts('kit:lighthouse')!
    setWindowGlow(1)
    animate(lamp, 1)
    setStill(true)
    animate(lamp, 2)
    expect(lamp.getObjectByName('lighthouse-beam')!.visible).toBe(false)
  })

  it("can't be tapped, and isn't counted in the building's size", () => {
    const lamp = createLiveParts('kit:lighthouse')!
    setWindowGlow(1)
    animate(lamp, 1)
    const beam = lamp.getObjectByName('lighthouse-beam')!
    expect(beam.userData.flies).toBe(true) // CityView leaves it out when it measures
    lamp.updateMatrixWorld(true)
    const ray = new THREE.Raycaster(new THREE.Vector3(LIGHTHOUSE_LAMP.x + 2, 10, LIGHTHOUSE_LAMP.z), new THREE.Vector3(0, -1, 0))
    beam.rotation.y = 0 // pointing along +x, under the ray
    lamp.updateMatrixWorld(true)
    expect(ray.intersectObject(beam)).toEqual([])
  })
})

describe('the Duck Pond', () => {
  // Is (x, z) inside the outline? (A ray from the point crosses the edge an odd number of times.)
  function inside([x, z]: [number, number], outline: [number, number][]): boolean {
    let crossings = 0
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [xi, zi] = outline[i]
      const [xj, zj] = outline[j]
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) crossings++
    }
    return crossings % 2 === 1
  }
  // A grown duck is 0.095 from its middle to its tail or beak, a duckling 0.057.
  const DUCK = 0.095
  const DUCKLING = 0.057
  const lap = Array.from({ length: 200 }, (_, i) => (i / 200) * DUCK_LOOP.seconds)

  it('the ducks stay in the water, clear of the shore and the lily pads', () => {
    const water = pondShore().map(([x, z]) => [x * POND_WATER, z * POND_WATER] as [number, number])
    for (const t of lap) {
      for (const [lag, size] of [[0, DUCK], [DUCKLING_LAG, DUCKLING]]) {
        const { x, z } = duckAt(t, lag)
        // Its beak and tail, and either side, all in the water.
        for (const [dx, dz] of [[size, 0], [-size, 0], [0, size], [0, -size]]) expect(inside([x + dx, z + dz], water), `${t}`).toBe(true)
        for (const [px, pz] of LILY_PADS) expect(Math.hypot(x - px, z - pz), `${t}`).toBeGreaterThan(LILY_PAD_RADIUS + size)
      }
    }
  })

  it('the duckling follows its mother without bumping into her', () => {
    for (const t of lap) {
      const mother = duckAt(t)
      const duckling = duckAt(t, DUCKLING_LAG)
      expect(Math.hypot(mother.x - duckling.x, mother.z - duckling.z)).toBeGreaterThan(DUCK + DUCKLING)
    }
  })

  it('they face the way they swim', () => {
    for (const t of [0, 3, 9.5, 20]) {
      const now = duckAt(t)
      const next = duckAt(t + 0.01)
      // A duck faces +x; turned by its heading, it faces (cos, -sin).
      const facing = new THREE.Vector2(Math.cos(now.heading), -Math.sin(now.heading))
      const going = new THREE.Vector2(next.x - now.x, next.z - now.z).normalize()
      expect(facing.dot(going)).toBeGreaterThan(0.999)
    }
  })

  it('they swim with time, and hold still with Reduce motion', () => {
    const ducks = createLiveParts('kit:pond')!
    const mother = ducks.children[0]
    animate(ducks, 5)
    const at = mother.position.clone()
    animate(ducks, 6)
    expect(mother.position.distanceTo(at)).toBeGreaterThan(0.01)
    setStill(true)
    const still = mother.position.clone()
    animate(ducks, 9)
    expect(mother.position.equals(still)).toBe(true)
  })
})

describe('the Fountain', () => {
  // The water parts: falling sheets and ripples (with a sliding texture each), and the jet.
  function parts() {
    const water = createLiveParts('kit:fountain')!
    const [sheets, rings, jet] = water.children as [THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, THREE.Object3D]
    return { water, sheets, rings, jet }
  }

  it('the water falls and the ripples spread', () => {
    const { water, sheets, rings, jet } = parts()
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    animate(water, 1)
    const fall = sheets.material.map!.offset.y
    const spread = rings.material.map!.offset.x
    const jetHeight = jet.scale.y
    now.mockReturnValue(1100)
    animate(water, 1.1)
    expect(sheets.material.map!.offset.y).toBeGreaterThan(fall) // streaks slide down
    expect(rings.material.map!.offset.x).toBeLessThan(spread) // rings slide outward
    expect(jet.scale.y).not.toBe(jetHeight) // the jet spurts
  })

  it('holds still with Reduce motion', () => {
    const { water, sheets, jet } = parts()
    vi.spyOn(performance, 'now').mockReturnValue(5000)
    animate(water, 5)
    setStill(true)
    const fall = sheets.material.map!.offset.y
    const jetHeight = jet.scale.y
    vi.spyOn(performance, 'now').mockReturnValue(9000)
    animate(water, 9)
    expect(sheets.material.map!.offset.y).toBe(fall)
    expect(jet.scale.y).toBe(jetHeight)
  })

  it('falls from the bowls into the basin, and casts no shadow', () => {
    const { sheets, rings, jet } = parts()
    for (const part of [sheets, rings, ...jet.children]) expect(part.userData.noShadow).toBe(true)
    const box = new THREE.Box3().setFromObject(sheets)
    expect(Math.max(box.max.x, box.max.z)).toBeLessThan(FOUNTAIN.basin.r) // inside the basin
    expect(box.min.y).toBeCloseTo(FOUNTAIN.basin.water, 5) // landing on its water
    expect(box.max.y).toBeLessThan(FOUNTAIN.upper.top) // from no higher than the top bowl
  })

  it("the basin's water shows: it's above the stone, not inside it", () => {
    // Straight down into the basin, between the falling water and the rim:
    // the first thing hit is shiny water, not the matte stone.
    const fountain = model('fountain')
    fountain.updateMatrixWorld(true)
    const ray = new THREE.Raycaster(new THREE.Vector3(0.48, 3, 0), new THREE.Vector3(0, -1, 0))
    const first = ray.intersectObject(fountain, true)[0]
    expect(first.point.y).toBeCloseTo(FOUNTAIN.basin.water, 5)
    expect(((first.object as THREE.Mesh).material as THREE.MeshStandardMaterial).roughness).toBeLessThan(0.5)
  })
})
