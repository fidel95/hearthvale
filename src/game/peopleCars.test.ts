import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { at, b, richGame } from '../tests/helpers'
import { PeopleView } from './PeopleView'
import { RoadSpace } from './roadSpace'

// A street with a home and a shop, and the people who walk it.
function street() {
  const state = richGame()
  const put = (id: string, x: number, z: number) => state.city.place(b(id), at(x, z), { free: true })
  for (let x = 0; x < 10; x++) put('road', x, 4)
  put('cottage', 1, 2)
  put('bakery', 7, 2)
  for (const made of state.city.all()) made.construction = null // all built already
  const scene = new THREE.Scene()
  const space = new RoadSpace()
  const people = new PeopleView(scene, state.city, space)
  const camera = new THREE.OrthographicCamera(-60, 60, 60, -60, 0.1, 200)
  camera.position.set(0, 100, 0)
  camera.lookAt(0, 0, 0)
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 30; i++) people.update(1 / 30, camera)
  }
  const walkers = () => (people as unknown as { walkers: { object: THREE.Object3D; waiting: number }[] }).walkers
  return { scene, space, people, run, walkers }
}

describe('Residents and cars', () => {
  // The same walk every time: a fixed 0.2 in place of every random number
  // sends the first walker from the cottage along the street to the bakery.
  beforeEach(() => void vi.spyOn(Math, 'random').mockReturnValue(0.2))
  afterEach(() => void vi.restoreAllMocks())

  it('a walker waits rather than walk into a parked vehicle, then squeezes past', () => {
    const { scene, space, run, walkers } = street()
    run(1)
    const walker = walkers()[0]
    expect(walker).toBeDefined()
    // A vehicle so long and placed so that it covers both sidewalks ahead.
    const from = walker.object.position.clone()
    run(0.5)
    const way = walker.object.position.clone().sub(from).setY(0).normalize()
    const truck = new THREE.Object3D()
    truck.position.copy(walker.object.position).addScaledVector(way, 0.45)
    truck.rotation.y = Math.atan2(way.x, way.z) // lying across their path
    scene.add(truck)
    space.add(truck, 0.3)
    run(2)
    expect(walker.waiting).toBeGreaterThan(0)
    const held = walker.object.position.clone()
    run(1)
    expect(walker.object.position.distanceTo(held)).toBeLessThan(0.05)
    run(5) // waited long enough: on they go
    expect(walker.object.position.distanceTo(held)).toBeGreaterThan(0.2)
  })

  it('walkers who go home are taken off the list of vehicles', () => {
    const { space, people, run } = street()
    run(30)
    people.setVisible(false)
    expect((space as unknown as { movers: Map<unknown, unknown> }).movers.size).toBe(0)
  })
})
