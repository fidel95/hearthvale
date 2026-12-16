import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import type { City } from './City'
import { setStill } from './liveState'
import { GRASS, placeAnimal, placeEagle, wildModels, type WildModel, type WildPose } from './wildlifeModels'
import { circling, EAGLE_FLIGHT, REACH, WildlifeView } from './WildlifeView'

// The wild animals (wildlifeModels.ts, WildlifeView.ts): built from the
// Kit's parts and posed by turning their pieces.

const models = wildModels() // (the same shapes the view draws)
const KINDS = ['deer', 'stag', 'goat', 'rabbit'] as const
// Computers round numbers a tiny bit: a hoof on the ground can come out at a
// height of -0.0000000007. Close enough to 0.
const ROUNDING = 1e-6
// As a leg starts to swing, the back corner of its hoof dips a hair: the
// hoof is a box, wider than the line it turns about. Under 2 thousandths
// (a fifth of the grass's height) is too little to see.
const HAIR = 0.002

// A pose: standing at the middle of the world facing +x, unless told otherwise.
function pose(changes: Partial<WildPose> = {}): WildPose {
  return { position: new THREE.Vector3(), heading: 0, lift: 0, dip: 0, stride: 0, walking: 0, ...changes }
}

// An animal's pieces in a pose, each its shape moved to where it goes
// (placeAnimal reuses its matrices, so each is copied as it comes).
function pieces(model: WildModel, p: WildPose): { body: THREE.Box3; head: THREE.Box3; legs: THREE.Matrix4[]; all: THREE.Box3 } {
  const out = { body: new THREE.Box3(), head: new THREE.Box3(), legs: [] as THREE.Matrix4[], all: new THREE.Box3() }
  placeAnimal(model, p, (shape, matrix) => {
    const box = new THREE.Box3().setFromBufferAttribute(shape.clone().applyMatrix4(matrix).attributes.position as THREE.BufferAttribute)
    out.all.union(box)
    if (shape === model.body) out.body = box
    else if (shape === model.head) out.head = box
    else out.legs.push(matrix.clone())
  })
  return out
}

// Where a leg's hoof is: the bottom of the leg, a hip's height below its hip.
function hoof(model: WildModel, leg: THREE.Matrix4): THREE.Vector3 {
  return new THREE.Vector3(0, -model.hips[0].y, 0).applyMatrix4(leg)
}

// A town that owns no land at all: everywhere is countryside.
const NO_TOWN = { ownsTile: () => false, onChange: () => {} } as unknown as City
const ALL_TOWN = { ownsTile: () => true, onChange: () => {} } as unknown as City

// The view's shapes, each drawn many times (InstancedMesh), by what they are.
function drawn(scene: THREE.Scene) {
  const meshes = scene.getObjectsByProperty('isInstancedMesh', true) as THREE.InstancedMesh[]
  const of = (shape: THREE.BufferGeometry) => meshes.find((m) => m.geometry === shape)!
  return { meshes, of }
}

afterEach(() => setStill(false))

describe('wild animals', () => {
  it('stand on the ground', () => {
    for (const kind of KINDS) {
      const { all, legs } = pieces(models[kind], pose())
      expect(Math.abs(all.min.y), kind).toBeLessThan(ROUNDING)
      // Every hoof (deer and goats) on the ground, right under its hip.
      for (const leg of legs) {
        expect(Math.abs(hoof(models[kind], leg).y), kind).toBeLessThan(ROUNDING)
      }
    }
  })

  it('have their legs and neck joined on inside the body', () => {
    for (const kind of KINDS) {
      const model = models[kind]
      const body = new THREE.Box3().setFromBufferAttribute(model.body.attributes.position as THREE.BufferAttribute)
      expect(body.containsPoint(model.neck), `${kind} neck`).toBe(true)
      for (const hip of model.hips) expect(body.containsPoint(hip), `${kind} hip`).toBe(true)
    }
  })

  it('graze with the nose in the grass, never under the ground', () => {
    for (const kind of KINDS) {
      const model = models[kind]
      const { head, all } = pieces(model, pose({ dip: model.graze }))
      expect(head.min.y, kind).toBeGreaterThan(GRASS - 0.002)
      expect(head.min.y, kind).toBeLessThan(GRASS + 0.002)
      expect(all.min.y, kind).toBeGreaterThan(-ROUNDING)
      // Head up, it's well clear of the grass.
      expect(pieces(model, pose()).head.min.y, kind).toBeGreaterThan(0.03)
      // And down in front of the front legs, not between them.
      if (model.hips.length) expect(head.max.x, kind).toBeGreaterThan(model.hips[0].x + 0.05)
    }
  })

  it('a stag has antlers, and they stay out of the ground when it grazes', () => {
    const doe = pieces(models.deer, pose())
    const stag = pieces(models.stag, pose())
    expect(stag.head.max.y - doe.head.max.y).toBeGreaterThan(0.08)
    expect(pieces(models.stag, pose({ dip: models.stag.graze })).head.min.y).toBeGreaterThan(0)
  })

  it('walk with opposite corners stepping together, hooves never in the ground', () => {
    for (const kind of ['deer', 'goat'] as const) {
      const model = models[kind]
      for (let stride = 0; stride < Math.PI * 2; stride += 0.3) {
        const { legs, all } = pieces(model, pose({ stride, walking: 1 }))
        // How far forward of its hip each hoof is.
        const ahead = legs.map((leg, i) => hoof(model, leg).x - model.hips[i].x)
        expect(ahead[0], kind).toBeCloseTo(ahead[3])
        expect(ahead[1], kind).toBeCloseTo(ahead[2])
        expect(ahead[0], kind).toBeCloseTo(-ahead[1])
        expect(all.min.y, kind).toBeGreaterThan(-HAIR)
      }
      // At the top of the stride, each leg is swung all the way (model.swing):
      // its hoof a leg's length times sin(swing) ahead of its hip.
      const { legs } = pieces(model, pose({ stride: Math.PI / 2, walking: 1 }))
      expect(hoof(model, legs[0]).x - model.hips[0].x, kind).toBeCloseTo(model.hips[0].y * Math.sin(model.swing))
      expect(model.swing, kind).toBeGreaterThan(0.3)
      // Standing (not walking), they hang straight down, whatever the stride.
      const still = pieces(model, pose({ stride: 1, walking: 0 }))
      still.legs.forEach((leg, i) => expect(hoof(model, leg).x, kind).toBeCloseTo(model.hips[i].x))
    }
  })

  it('fit in the ball the view checks against the camera, whatever they do', () => {
    // How far each piece's farthest corner is from the middle of the ball
    // (REACH, half as high as its size above the feet).
    const farthest = (middle: THREE.Vector3, place: (put: (shape: THREE.BufferGeometry, matrix: THREE.Matrix4) => void) => void) => {
      let far = 0
      place((shape, matrix) => {
        const position = shape.attributes.position
        for (let i = 0; i < position.count; i++) far = Math.max(far, new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix).distanceTo(middle))
      })
      return far
    }
    for (const kind of KINDS) {
      const model = models[kind]
      const reach = REACH[kind === 'stag' ? 'deer' : kind]
      for (const dip of [0, model.graze]) {
        for (const stride of [0, 1, 2, 3, 4, 5]) {
          // (A rabbit's hop lifts it 0.06 at most; a step, less.)
          const p = pose({ dip, stride, walking: 1, lift: kind === 'rabbit' ? 0.06 : 0.008 })
          expect(farthest(new THREE.Vector3(0, reach / 2, 0), (put) => placeAnimal(model, p, put)), kind).toBeLessThan(reach)
        }
      }
    }
    for (const flap of [-0.5, 0, 0.5]) {
      const far = farthest(new THREE.Vector3(0, REACH.eagle / 2, 0), (put) => placeEagle(models.eagle, new THREE.Vector3(), 0, EAGLE_FLIGHT.bank, flap, put))
      expect(far).toBeLessThan(REACH.eagle)
    }
  })

  it('face the way they turn', () => {
    // WildlifeView turns an animal to atan2(-dz, dx) to walk toward (dx, dz).
    const toward = new THREE.Vector3(0.3, 0, 0.8).normalize()
    const { head, body } = pieces(models.deer, pose({ heading: Math.atan2(-toward.z, toward.x) }))
    const facing = head.getCenter(new THREE.Vector3()).sub(body.getCenter(new THREE.Vector3())).setY(0).normalize()
    expect(facing.dot(toward)).toBeGreaterThan(0.95)
  })
})

describe('eagles', () => {
  // The tips of the two wings (the points farthest out to each side).
  function tips(flap: number, heading = 0, bank = 0, at = new THREE.Vector3()) {
    const wings: THREE.Vector3[][] = []
    placeEagle(models.eagle, at, heading, bank, flap, (shape, matrix) => {
      if (shape !== models.eagle.wing) return
      const position = shape.attributes.position
      const points = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix))
      wings.push(points)
    })
    // Each wing's tip: the middle of its points farthest from the shoulder
    // (the tip's top and bottom corners: the wing is a slab 0.012 thick).
    const shoulder = models.eagle.shoulder.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), heading).add(at)
    return wings.map((points) => {
      const farthest = Math.max(...points.map((p) => p.distanceTo(shoulder)))
      const tip = points.filter((p) => p.distanceTo(shoulder) > farthest - 0.002)
      return tip.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(tip.length)
    })
  }

  it('flap both wings alike, tips up for a positive flap', () => {
    for (const flap of [0, 0.3, -0.4]) {
      const [right, left] = tips(flap)
      expect(right.z).toBeGreaterThan(0.3)
      expect(left.z).toBeCloseTo(-right.z)
      expect(left.y).toBeCloseTo(right.y)
      expect(Math.sign(right.y - models.eagle.shoulder.y)).toBe(flap === 0 ? Math.sign(right.y - models.eagle.shoulder.y) : Math.sign(flap))
    }
  })

  it('fly along their circle and lean into the turn', () => {
    const center = new THREE.Vector3(5, 3, -2)
    for (const angle of [0, 1, 2.5, 4]) {
      const now = circling(center, 2, angle)
      const next = circling(center, 2, angle + 0.01)
      // Facing the way it's going (it faces +x at heading 0).
      const facing = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), now.heading)
      const going = next.position.clone().sub(now.position).setY(0).normalize()
      expect(facing.dot(going)).toBeGreaterThan(0.99)
      // The wing on the inside of the circle (nearer the middle) is the lower one.
      const [a, b] = tips(0, now.heading, EAGLE_FLIGHT.bank, now.position)
      const inside = a.distanceTo(center) < b.distanceTo(center) ? a : b
      const outside = inside === a ? b : a
      expect(inside.y).toBeLessThan(outside.y - 0.05)
    }
  })
})

describe('the view', () => {
  it('draws each shape once (one InstancedMesh), however many animals', async () => {
    const scene = new THREE.Scene()
    const view = new WildlifeView(scene, NO_TOWN)
    await view.ready
    view.update(0.016)
    const { meshes, of } = drawn(scene)
    // Deer (body, legs, head, stag head), goats (3), rabbits (2), eagles (2).
    expect(meshes.length).toBe(11)
    const deer = of(models.deer.body).count
    const goats = of(models.goat.body).count
    expect(deer).toBe(21) // seven herds of three
    expect(of(models.stag.head).count).toBe(7) // a stag in each
    expect(of(models.deer.head).count).toBe(14)
    expect(goats).toBeGreaterThan(0)
    expect(of(models.deer.leg!).count).toBe(deer * 4)
    expect(of(models.goat.leg!).count).toBe(goats * 4)
    expect(of(models.rabbit.body).count).toBeGreaterThan(0)
    expect(of(models.eagle.wing).count).toBe(of(models.eagle.body).count * 2)
  })

  it("leaves out what the camera can't see, and everything when the land is the town's", async () => {
    const scene = new THREE.Scene()
    const view = new WildlifeView(scene, NO_TOWN)
    await view.ready
    // A camera looking at a little patch far outside the world: nothing to draw.
    const camera = new THREE.OrthographicCamera(-0.1, 0.1, 0.1, -0.1, 0.1, 50)
    camera.position.set(500, 10, 500)
    camera.lookAt(500, 0, 500)
    view.update(0.016, camera)
    for (const mesh of drawn(scene).meshes) {
      expect(mesh.count).toBe(0)
      expect(mesh.visible).toBe(false)
    }
    // A town that owns every tile: no animals, just the eagles over the peaks.
    const owned = new THREE.Scene()
    const town = new WildlifeView(owned, ALL_TOWN)
    await town.ready
    town.update(0.016)
    const { meshes, of } = drawn(owned)
    const eagles = [of(models.eagle.body), of(models.eagle.wing)]
    for (const mesh of meshes) if (!eagles.includes(mesh)) expect(mesh.count).toBe(0)
    expect(eagles[0].count).toBe(3)
  })

  it('holds still with Reduce motion, and moves without', async () => {
    const scene = new THREE.Scene()
    const view = new WildlifeView(scene, NO_TOWN)
    await view.ready
    // Where every copy of every shape is (its matrix's numbers).
    const snapshot = () => drawn(scene).meshes.map((m) => Array.from(m.instanceMatrix.array.slice(0, m.count * 16)))
    // Let them wander for a while first, so some are mid-step or mid-hop.
    for (let i = 0; i < 300; i++) view.update(0.05)
    setStill(true)
    view.update(0.05)
    const before = snapshot()
    for (let i = 0; i < 100; i++) view.update(0.05)
    expect(snapshot()).toEqual(before)
    // Nobody's left in the air: every rabbit is down (their bodies' lowest point on the ground).
    const rabbits = drawn(scene).of(models.rabbit.body)
    for (let i = 0; i < rabbits.count; i++) {
      const matrix = new THREE.Matrix4()
      rabbits.getMatrixAt(i, matrix)
      expect(new THREE.Vector3().setFromMatrixPosition(matrix).y).toBeCloseTo(0)
    }
    setStill(false)
    for (let i = 0; i < 100; i++) view.update(0.05)
    expect(snapshot()).not.toEqual(before)
  })
})
