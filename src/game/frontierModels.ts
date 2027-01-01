import { addPlate, heapGeometry, toyShape } from './toyShape'
import * as THREE from 'three'
import { Kit } from './kit'
import { mountainHeight, type Peak } from './terrain'
import { toyColor } from './toyColor'

// The Highlands buildings and the Spaceport: a Mountain Lodge, a Cable Car up
// the mountainside, the Tunnel Works (a tunnel boring machine drilling into
// the mountain) and a Spaceport whose rocket lifts off now and then. Built in
// the building's own coordinates (its center at the origin, front toward +z)
// by createPlaceholder in models.ts, like quarryModels.ts.
//
// Highland buildings face their mountain: the part that does (the cable, the
// drill) sits in a group named AIM, which CityView turns so its +x points at
// the nearest peak, calling its userData.aim(distance, peak) with how far
// away its middle is. Moving parts have userData.animate(seconds), called every frame.

type Add = (geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => THREE.Mesh
type Animate = (seconds: number) => void
export const AIM = 'aim-mountain'
// What aim is told: how far the peak's middle is from the building's middle
// (in tiles), and the peak.
export type Aim = (distance: number, peak: Peak) => void

// Where a peak's rock begins, from its middle (MountainView draws it a little
// wider than its rock tiles).
const footOf = (peak: Peak) => peak.radius + 0.4

const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp01 = (t: number) => Math.max(0, Math.min(1, t))

// A shape of its own (its bottom at y), for the moving parts.
function part(geometry: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, material?: THREE.Material): THREE.Mesh {
  geometry = toyShape(geometry)
  geometry.computeBoundingBox()
  const mesh = new THREE.Mesh(geometry, material ?? new THREE.MeshStandardMaterial({ color: toyColor(color), roughness: 0.45 }))
  mesh.position.set(x, y - geometry.boundingBox!.min.y, z)
  mesh.castShadow = true
  return mesh
}

// ---- The Mountain Lodge: a timber chalet with a steep roof and a balcony.

export function buildLodge(add: Add, w: number, d: number) {
  add(new THREE.BoxGeometry(w * 0.9, 0.04, d * 0.9), '#9a8f7c', 0, 0, 0) // stone terrace
  add(new THREE.BoxGeometry(1.2, 0.18, 1.0), '#8f948c', 0, 0.04, -0.1) // stone base
  add(new THREE.BoxGeometry(1.1, 0.55, 0.92), '#9b6a3f', 0, 0.22, -0.1)
  // Two roof slopes, steep and deep, meeting at a ridge along x.
  for (const side of [-1, 1]) {
    const slope = add(new THREE.BoxGeometry(1.36, 0.06, 0.66), '#c8463a', 0, 0, -0.1 + side * 0.24)
    slope.position.y = 0.94
    slope.rotation.x = side * 0.75
  }
  add(new THREE.BoxGeometry(1.12, 0.04, 0.2), '#7a5233', 0, 0.42, 0.42) // balcony
  for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) add(new THREE.BoxGeometry(0.03, 0.14, 0.03), '#7a5233', x, 0.46, 0.51)
  add(new THREE.BoxGeometry(1.12, 0.03, 0.03), '#7a5233', 0, 0.6, 0.51)
  for (const x of [-0.3, 0.3]) add(new THREE.BoxGeometry(0.22, 0.2, 0.02), '#9fd3f0', x, 0.55, 0.37) // windows
  add(new THREE.BoxGeometry(0.2, 0.3, 0.02), '#5a3a22', 0, 0.22, 0.37) // door
  add(new THREE.BoxGeometry(0.14, 0.5, 0.14), '#8f948c', 0.38, 0.6, -0.3) // chimney
  for (const [x, z] of [[-0.7, 0.65], [0.72, 0.6]]) {
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 5), '#6b4a2b', x, 0, z)
    add(new THREE.ConeGeometry(0.18, 0.5, 7), '#3f7a45', x, 0.1, z)
  }
}

// A snowy pine or a flowering bush, the same as on the kit's sites (kit.ts):
// drawn once, then copied wherever one is wanted.
const plants = new Map<string, THREE.Group>()
function plant(group: THREE.Group, kind: 'pine' | 'bush', x: number, y: number, z: number, size = 1) {
  let shape = plants.get(kind)
  if (!shape) {
    const kit = new Kit()
    if (kind === 'pine') kit.pine(0, 0, 1, { snow: true })
    else kit.bush(0, 0, 0.12, 'hedge', 'sunny')
    plants.set(kind, (shape = kit.build()))
  }
  const copy = shape.clone()
  // Its own paint, so demolishing this building doesn't free everyone else's.
  copy.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = (o.material as THREE.Material).clone()
  })
  copy.position.set(x, y, z)
  copy.scale.setScalar(size)
  group.add(copy)
}

// ---- The Cable Car: a valley station, a cable up the mountainside to a top
// station, and two cabins that pass each other halfway.

export function buildCableCar(group: THREE.Group, add: Add) {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => add(new THREE.BoxGeometry(w, h, d), color, x, y, z)
  // A paved plaza inside a stone rim, its corners rounded.
  addPlate(add, 1.86, 1.86, '#cfc7b4', 0.06)
  for (const k of [-0.6, -0.2, 0.2, 0.6]) box(1.74, 0.005, 0.01, 0, 0.06, k, '#b8af9b') // paving lines

  // The valley station: an alpine hall like the Mountain Lodge, a stone
  // base and timber walls under a steep red roof, with a row of windows.
  const hall = { x: -0.3, z: 0.15, w: 0.95, d: 0.8 }
  box(hall.w + 0.06, 0.14, hall.d + 0.06, hall.x, 0.06, hall.z, '#8f948c')
  box(hall.w, 0.36, hall.d, hall.x, 0.2, hall.z, '#a8723f')
  for (const y of [0.29, 0.38, 0.47]) box(hall.w + 0.005, 0.008, hall.d + 0.005, hall.x, y, hall.z, '#8a5a32') // board lines
  for (const side of [-1, 1]) {
    const slope = add(new THREE.BoxGeometry(hall.w + 0.2, 0.05, hall.d * 0.62), '#c8463a', hall.x, 0, hall.z + side * hall.d * 0.24)
    slope.position.y = 0.66
    slope.rotation.x = side * 0.62
  }
  box(hall.w + 0.22, 0.04, 0.07, hall.x, 0.76, hall.z, '#7a3229') // the ridge cap
  // Front: windows either side of a double door, and a sign over it.
  const front = hall.z + hall.d / 2 + 0.006
  for (const dx of [-0.3, 0.3]) {
    box(0.2, 0.15, 0.012, hall.x + dx, 0.3, front, '#5a3a22')
    box(0.17, 0.12, 0.014, hall.x + dx, 0.315, front, '#9fd3f0')
  }
  box(0.22, 0.26, 0.014, hall.x, 0.2, front, '#5a3a22')
  box(0.18, 0.22, 0.016, hall.x, 0.2, front, '#7fb8d8')
  box(0.42, 0.11, 0.02, hall.x, 0.5, front + 0.005, '#c8463a')
  box(0.12, 0.06, 0.022, hall.x, 0.525, front + 0.006, '#f4f1e8') // a little cabin on the sign
  // Flower boxes under the windows.
  for (const dx of [-0.3, 0.3]) box(0.2, 0.04, 0.05, hall.x + dx, 0.26, front + 0.025, '#d9534a')

  // The bullwheel tower where the cable starts: two steel A-frames, a
  // deck, and the big wheel the cable runs round (yellow-rimmed).
  for (const dx of [-0.16, 0.16]) for (const dz of [-0.2, 0.2]) box(0.045, 0.52, 0.045, 0.45 + dx, 0.04, -0.1 + dz, '#4a4f57')
  for (const dz of [-0.2, 0.2]) box(0.36, 0.03, 0.03, 0.45, 0.3, -0.1 + dz, '#4a4f57') // braces
  box(0.42, 0.04, 0.5, 0.45, 0.56, -0.1, '#3a3d42')
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 20), '#e0a030', 0.45, 0.6, -0.1)
  add(new THREE.CylinderGeometry(0.16, 0.16, 0.035, 20), '#3a3d42', 0.45, 0.6, -0.1)
  // A queue of rails to the door, a ticket booth and benches.
  for (const z of [0.68, 0.8]) box(0.44, 0.012, 0.012, 0.1, 0.16, z, '#4a4f57')
  for (const x of [-0.12, 0.1, 0.32]) for (const z of [0.68, 0.8]) box(0.015, 0.12, 0.015, x, 0.06, z, '#4a4f57')
  box(0.22, 0.26, 0.2, 0.68, 0.06, 0.66, '#e8e2d4')
  box(0.26, 0.03, 0.24, 0.68, 0.32, 0.66, '#c8463a')
  box(0.12, 0.08, 0.01, 0.68, 0.18, 0.765, '#9fd3f0')
  // Snowy pines round the edge.
  for (const [x, z] of [[-0.76, -0.72], [-0.78, 0.68], [0.76, 0.74], [-0.1, -0.76]]) plant(group, 'pine', x, 0.06, z, 0.66)

  const aim = new THREE.Group()
  aim.name = AIM
  aim.position.set(0.45, 0, -0.1)
  group.add(aim)
  const line = new THREE.MeshStandardMaterial({ color: toyColor('#2b2d33') })
  const cabinColors = ['#c8463a', '#e0a030']
  const cabins = cabinColors.map((c) => {
    const cabin = new THREE.Group()
    cabin.add(part(new THREE.BoxGeometry(0.02, 0.14, 0.02), '#2b2d33', 0, -0.14, 0))
    cabin.add(part(new THREE.BoxGeometry(0.2, 0.16, 0.16), c, 0, -0.3, 0))
    cabin.add(part(new THREE.BoxGeometry(0.21, 0.07, 0.17), '#bfe3f5', 0, -0.22, 0))
    aim.add(cabin)
    return cabin
  })
  let from = new THREE.Vector3()
  let to = new THREE.Vector3()
  const cables: THREE.Mesh[] = []
  const top = new THREE.Group()
  top.add(
    part(new THREE.BoxGeometry(0.4, 0.8, 0.4), '#8f948c', 0, -0.8, 0), // footings down the slope
    part(new THREE.BoxGeometry(0.5, 0.35, 0.5), '#e8e2d4', 0, 0, 0),
    part(new THREE.BoxGeometry(0.56, 0.05, 0.56), '#c8463a', 0, 0.35, 0),
  )
  aim.add(top)
  aim.userData.aim = ((distance, peak) => {
    // The top station sits up the flank, just below the steep summit.
    const up = footOf(peak) * 0.55
    const reach = Math.max(1.2, distance - up - 0.45)
    const height = mountainHeight(peak, distance - 0.45 - reach)
    top.position.set(reach, height - 0.05, 0)
    from = new THREE.Vector3(0, 0.62, 0)
    to = new THREE.Vector3(reach, height + 0.3, 0)
    for (const c of cables) {
      c.geometry.dispose()
      c.removeFromParent()
    }
    cables.length = 0
    for (const z of [-0.12, 0.12]) {
      const length = from.distanceTo(to)
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, length, 4), line)
      cable.position.copy(from).lerp(to, 0.5).setZ(z)
      cable.rotation.z = -Math.atan2(to.x - from.x, to.y - from.y)
      aim.add(cable)
      cables.push(cable)
    }
  }) satisfies Aim
  aim.userData.animate = ((seconds) => {
    // Each cabin rides up one cable and down the other, waiting at each end.
    const trip = 14
    const t = (seconds % (trip * 2)) / trip
    const u = t < 1 ? smooth(clamp01((t - 0.1) / 0.8)) : 1 - smooth(clamp01((t - 1.1) / 0.8))
    cabins.forEach((cabin, i) => {
      const k = i === 0 ? u : 1 - u
      cabin.position.copy(from).lerp(to, k).setZ(i === 0 ? -0.12 : 0.12)
      cabin.rotation.x = Math.sin(seconds * 2 + i) * 0.04 // a gentle sway
    })
  }) satisfies Animate
}

// ---- The Tunnel Works: a tunnel boring machine half into the mountain, its
// cutter head turning, with a conveyor carrying the rock out to a spoil heap,
// stacks of tunnel lining rings, and a site office.

export function buildTunnelWorks(group: THREE.Group, add: Add, w: number, d: number) {
  addPlate(add, w * 0.96, d * 0.96, '#a4825c', 0.04) // the dirt yard
  add(new THREE.BoxGeometry(0.7, 0.32, 0.45), '#e8e2d4', -0.95, 0.04, 1.05) // site office
  add(new THREE.BoxGeometry(0.72, 0.04, 0.47), '#3a6fb0', -0.95, 0.36, 1.05)
  // Lining rings, stacked.
  for (const [x, z] of [[-1.1, 0.2], [-1.1, -0.25]]) {
    for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.17, 0.05, 10, 20).rotateX(Math.PI / 2), '#b0b4b8', x, 0.04 + i * 0.1, z)
  }
  add(heapGeometry(0.42, 0.36), '#7d6b5a', 0.9, 0.04, 1.0) // spoil heap

  const aim = new THREE.Group()
  aim.name = AIM
  group.add(aim)
  // The tunnel mouth: a concrete portal set into the mountainside.
  const portal = new THREE.Group()
  portal.add(part(new THREE.BoxGeometry(0.2, 1.0, 1.1), '#a9adb1', 0, 0, 0))
  portal.add(part(new THREE.CylinderGeometry(0.4, 0.4, 0.22, 24).rotateZ(Math.PI / 2), '#1d1e22', -0.01, 0.06, 0))
  aim.add(portal)
  // The machine: a long yellow shield, a backup gantry behind it, and the cutter head.
  const machine = new THREE.Group()
  machine.add(part(new THREE.CylinderGeometry(0.34, 0.34, 1.2, 24).rotateZ(Math.PI / 2), '#e0a030', 0, 0.06, 0))
  machine.add(part(new THREE.BoxGeometry(0.9, 0.36, 0.5), '#3a3d42', -0.95, 0.06, 0))
  machine.add(part(new THREE.BoxGeometry(0.9, 0.06, 0.56), '#e0a030', -0.95, 0.42, 0))
  const cutter = new THREE.Group()
  cutter.position.set(0.62, 0.4, 0)
  cutter.add(part(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 24).rotateZ(Math.PI / 2), '#3a3d42', 0, -0.38, 0))
  for (let i = 0; i < 6; i++) {
    const tooth = part(new THREE.BoxGeometry(0.05, 0.8, 0.07), '#c8463a', 0.04, -0.4, 0)
    const arm = new THREE.Group()
    arm.rotation.x = (i * Math.PI) / 6
    arm.add(tooth)
    cutter.add(arm)
  }
  machine.add(cutter)
  aim.add(machine)
  // The conveyor out to the spoil heap, with rocks riding along it.
  const belt = new THREE.Group()
  const rocks: THREE.Mesh[] = []
  for (let i = 0; i < 6; i++) {
    const rock = part(new THREE.DodecahedronGeometry(0.05), '#6e5d4c')
    belt.add(rock)
    rocks.push(rock)
  }
  group.add(belt)
  const beltFrom = new THREE.Vector3()
  const beltTo = new THREE.Vector3(0.9, 0.42, 1.0)
  let beam: THREE.Mesh | null = null
  aim.userData.aim = ((distance, peak) => {
    // Up against the mountain: the portal where the rock begins, and the
    // machine's cutter biting into it.
    const face = Math.max(0.5, distance - footOf(peak) * 0.92)
    portal.position.set(face, 0, 0)
    machine.position.set(face - 0.62, 0, 0)
    // The conveyor starts behind the machine, wherever it ended up.
    const start = new THREE.Vector3(face - 1.5, 0.48, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), aim.rotation.y)
    beltFrom.copy(start)
    if (beam) {
      beam.geometry.dispose()
      beam.removeFromParent()
    }
    const length = beltFrom.distanceTo(beltTo)
    beam = new THREE.Mesh(new THREE.BoxGeometry(length, 0.04, 0.12), new THREE.MeshStandardMaterial({ color: toyColor('#3a3d42') }))
    beam.position.copy(beltFrom).lerp(beltTo, 0.5).setY(0.4)
    beam.rotation.y = -Math.atan2(beltTo.z - beltFrom.z, beltTo.x - beltFrom.x)
    belt.add(beam)
  }) satisfies Aim
  aim.userData.animate = ((seconds) => {
    cutter.rotation.x = seconds * 1.2
    rocks.forEach((rock, i) => {
      const k = (seconds * 0.25 + i / rocks.length) % 1
      rock.position.copy(beltFrom).lerp(beltTo, k).setY(0.44 + Math.sin(k * Math.PI) * 0.02)
    })
  }) satisfies Animate
}

// ---- The Spaceport: a launch pad with a rocket and its tower, a control
// building with a dish, and fuel tanks. Every few minutes the rocket lifts
// off in fire and smoke, and a new one is rolled out.

export const LAUNCH_CYCLE = 100 // seconds (game time)

export function buildSpaceport(group: THREE.Group, add: Add) {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => add(new THREE.BoxGeometry(w, h, d), color, x, y, z)
  // The apron: concrete, with painted lines and a yellow safety ring.
  addPlate(add, 3.85, 3.85, '#b9bec4', 0.05)
  for (const [x, z] of [[-1.7, -1.72], [1.7, 1.68], [0.2, 1.72]]) plant(group, 'bush', x, 0.04, z, 1.45)
  for (const k of [-1.3, -0.4, 0.5, 1.4]) box(3.8, 0.004, 0.015, 0, 0.05, k, '#a6abb2') // slab joints
  const pad = { x: 0.55, z: -0.55 }
  add(new THREE.CylinderGeometry(1.08, 1.08, 0.012, 24), '#f2c230', pad.x, 0.05, pad.z)
  add(new THREE.CylinderGeometry(0.95, 1.05, 0.22, 8), '#8f969d', pad.x, 0.05, pad.z)
  add(new THREE.CylinderGeometry(0.7, 0.7, 0.012, 8), '#7d848b', pad.x, 0.27, pad.z)
  box(0.5, 0.02, 1.2, pad.x, 0.27, pad.z + 0.6, '#2b2d33') // flame trench
  box(0.56, 0.05, 0.06, pad.x, 0.05, pad.z + 1.2, '#f2c230')

  // The launch tower: a red steel lattice, four corner posts with cross
  // braces, three arms reaching to the rocket, and a light on top.
  const tower = { x: pad.x + 0.68, z: pad.z - 0.2 }
  for (const dx of [-0.13, 0.13]) for (const dz of [-0.13, 0.13]) box(0.04, 3.3, 0.04, tower.x + dx, 0.27, tower.z + dz, '#c8463a')
  for (let y = 0.5; y < 3.5; y += 0.4) {
    box(0.3, 0.03, 0.03, tower.x, 0.27 + y, tower.z + 0.13, '#a8372d')
    box(0.3, 0.03, 0.03, tower.x, 0.27 + y, tower.z - 0.13, '#a8372d')
    box(0.03, 0.03, 0.3, tower.x + 0.13, 0.27 + y, tower.z, '#a8372d')
    box(0.03, 0.03, 0.3, tower.x - 0.13, 0.27 + y, tower.z, '#a8372d')
  }
  box(0.34, 0.06, 0.34, tower.x, 3.57, tower.z, '#3a3d42')
  add(new THREE.SphereGeometry(0.05, 8, 6), '#ff5a4a', tower.x, 3.63, tower.z)
  for (const y of [1.0, 1.9, 2.7]) box(0.5, 0.06, 0.1, pad.x + 0.38, 0.27 + y, pad.z - 0.1, '#3a3d42')

  // Mission control: a white hall with a band of windows, a blue stripe,
  // a door, rooftop units, an aerial and a flag.
  const hq = { x: -1.0, z: 1.05 }
  box(1.3, 0.55, 0.9, hq.x, 0.05, hq.z, '#eef0f2')
  box(1.34, 0.05, 0.94, hq.x, 0.6, hq.z, '#c9ced4')
  box(1.32, 0.14, 0.02, hq.x, 0.38, hq.z + 0.46, '#3a6fb0')
  box(1.2, 0.12, 0.02, hq.x, 0.2, hq.z + 0.46, '#5b8fd6') // windows
  for (let i = -5; i <= 5; i++) box(0.012, 0.12, 0.024, hq.x + i * 0.11, 0.2, hq.z + 0.46, '#e8ecf0') // window bars
  box(0.18, 0.2, 0.025, hq.x + 0.45, 0.05, hq.z + 0.46, '#3a3d42')
  for (const dx of [-0.3, 0.1]) box(0.18, 0.1, 0.16, hq.x + dx, 0.65, hq.z - 0.1, '#9aa1a8')
  box(0.015, 0.4, 0.015, hq.x - 0.5, 0.65, hq.z + 0.25, '#9aa1a8')
  box(0.02, 0.6, 0.02, hq.x + 0.75, 0.05, hq.z + 0.4, '#d9dde2') // flagpole
  box(0.18, 0.11, 0.008, hq.x + 0.85, 0.5, hq.z + 0.4, '#3a6fb0')
  box(0.06, 0.04, 0.01, hq.x + 0.8, 0.56, hq.z + 0.405, '#f4f6f8')
  box(0.06, 0.5, 0.06, -1.25, 0.6, 0.85, '#9aa1a8')
  const dish = new THREE.Group()
  dish.position.set(-1.25, 1.15, 0.85)
  const bowl = part(new THREE.SphereGeometry(0.3, 24, 10, 0, Math.PI * 2, 0, Math.PI / 3), '#f4f6f8')
  bowl.position.set(0, -0.3, 0)
  bowl.rotation.x = -0.9
  dish.add(bowl)
  dish.userData.animate = ((seconds) => (dish.rotation.y = seconds * 0.25)) satisfies Animate
  group.add(dish)
  // Fuel tanks.
  for (const z of [-1.3, -0.6]) {
    add(new THREE.SphereGeometry(0.28, 24, 16), '#f4f6f8', -1.3, 0.25, z)
    for (const dx of [-0.15, 0.15]) add(new THREE.BoxGeometry(0.04, 0.3, 0.04), '#9aa1a8', -1.3 + dx, 0.05, z)
  }
  // A pipe from the tanks to the pad.
  box(0.04, 0.04, 1.4, -0.95, 0.08, -0.95, '#c8d0d8')
  box(1.0, 0.04, 0.04, -0.45, 0.08, -0.3, '#c8d0d8')
  // Bleachers for the crowd, with a striped canopy.
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(1.0, 0.08, 0.16), '#3a6fb0', 1.1, 0.05 + i * 0.08, 1.1 + i * 0.16)
  for (const x of [0.62, 1.58]) box(0.03, 0.5, 0.03, x, 0.05, 1.5, '#d9dde2')
  for (let i = 0; i < 5; i++) box(0.2, 0.025, 0.5, 0.7 + i * 0.2, 0.55, 1.3, i % 2 ? '#f4f6f8' : '#c8463a')
  // Floodlight masts at two corners.
  for (const [x, z] of [[1.75, -1.75], [-1.75, -0.2]]) {
    box(0.04, 1.1, 0.04, x, 0.05, z, '#9aa1a8')
    box(0.2, 0.08, 0.06, x, 1.15, z, '#3a3d42')
    box(0.16, 0.05, 0.065, x, 1.165, z + 0.002, '#fff6c8')
  }
  // A crawler that carries rockets out to the pad, parked.
  box(0.6, 0.1, 0.42, 1.25, 0.05, 0.2, '#5a5e66')
  box(0.55, 0.06, 0.38, 1.25, 0.15, 0.2, '#9aa1a8')
  for (const dz of [-0.17, 0.17]) box(0.62, 0.07, 0.06, 1.25, 0.05, 0.2 + dz, '#2b2e33')

  // The rocket (its base at the pad's top).
  const rocket = new THREE.Group()
  rocket.userData.flies = true // CityView leaves it out when it measures the building
  const body = new THREE.Group()
  body.add(part(new THREE.CylinderGeometry(0.2, 0.2, 2.0, 24), '#f7f8fa', 0, 0.12, 0))
  body.add(part(new THREE.ConeGeometry(0.2, 0.55, 24), '#c8463a', 0, 2.12, 0))
  body.add(part(new THREE.CylinderGeometry(0.205, 0.205, 0.12, 24), '#2b2d33', 0, 1.5, 0))
  body.add(part(new THREE.CylinderGeometry(0.13, 0.18, 0.14, 12), '#3a3d42', 0, 0, 0))
  for (let i = 0; i < 4; i++) {
    const fin = part(new THREE.BoxGeometry(0.02, 0.4, 0.2), '#c8463a', 0, 0.12, 0.24)
    const holder = new THREE.Group()
    holder.rotation.y = (i * Math.PI) / 2
    holder.add(fin)
    body.add(holder)
  }
  rocket.add(body)
  const flame = new THREE.Group()
  const fire = (color: string, r: number, h: number) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10).rotateX(Math.PI).translate(0, -h / 2, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }))
    flame.add(m)
  }
  fire('#ff8a2a', 0.17, 0.9)
  fire('#ffe27a', 0.1, 0.55)
  rocket.add(flame)
  rocket.position.set(pad.x, 0.27, pad.z)
  group.add(rocket)

  // Smoke puffs that billow out at lift-off.
  const smoke: { mesh: THREE.Mesh; dir: THREE.Vector3 }[] = []
  const puffs = new THREE.Group()
  puffs.userData.flies = true
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), new THREE.MeshStandardMaterial({ color: '#f1f1ee', transparent: true, opacity: 0, roughness: 0.45, depthWrite: false }))
    mesh.position.set(pad.x, 0.35, pad.z)
    puffs.add(mesh)
    smoke.push({ mesh, dir: new THREE.Vector3(Math.cos(a), 0.15 + (i % 3) * 0.1, Math.sin(a)) })
  }
  group.add(puffs)

  const IGNITE = 70
  const LIFT = 74
  const GONE = 92
  rocket.userData.animate = ((seconds) => {
    const t = seconds % LAUNCH_CYCLE
    const firing = t >= IGNITE && t < GONE
    flame.visible = firing
    if (firing) {
      const grow = clamp01((t - IGNITE) / 2)
      flame.scale.set(1 + Math.sin(seconds * 40) * 0.08, grow * (1 + Math.sin(seconds * 31) * 0.15), 1 + Math.cos(seconds * 37) * 0.08)
    }
    const flying = Math.max(0, t - LIFT)
    rocket.position.y = 0.27 + 0.35 * flying * flying
    rocket.position.x = pad.x + 0.004 * flying * flying * flying // a gentle arc downrange
    rocket.rotation.z = -Math.min(0.5, flying * 0.03)
    rocket.visible = t < GONE
    // Rolled out on the pad again: grows in over the first second and a half.
    const back = clamp01(t / 1.5)
    rocket.scale.setScalar(t < 1.5 ? smooth(back) : 1)
    for (const { mesh, dir } of smoke) {
      const k = clamp01((t - IGNITE - 1) / 16)
      const material = mesh.material as THREE.MeshStandardMaterial
      material.opacity = k > 0 && k < 1 ? 0.85 * (1 - k) : 0
      mesh.visible = material.opacity > 0
      mesh.position.set(pad.x + dir.x * k * 1.6, 0.35 + dir.y * k * 1.6, pad.z + dir.z * k * 1.6)
      mesh.scale.setScalar(0.6 + k * 2)
    }
  }) satisfies Animate
}
