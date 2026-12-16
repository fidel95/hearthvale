import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Kit, type Paint } from './kit'
import { clockHour, isStill } from './liveState'
import { markShared } from './modelLoading'
import { easeOut } from './motion'
import { windowGlow } from './windowGlow'

// Moving parts for a few code-built buildings: the Clock Tower's hands, the
// Lighthouse's beam at night, the ducks on the Duck Pond and the Fountain's
// falling water.
//
// Why aren't they drawn with the rest of the model (kitModels.ts)? A model
// is built once, and every building is a copy of it (clone()). A copy keeps
// shapes, names and numbers, but not functions, and a moving part needs one:
// userData.animate(seconds), which CityView calls every frame. So these are
// made fresh for every building (createBuildingObject, models.ts) and added
// to it, in the model's own coordinates.
//
// They're cheap: their shapes and materials are made once and shared, so a
// building only adds a few small objects of its own. Like the kit models,
// this file is only downloaded once a town has one of these buildings.
//
// What they follow (the hour on show, Reduce motion) is set by Game in
// liveState.ts.

// ---- Sizes shared with the models (kitModels.ts draws the parts that stay still)

// The Clock Tower's faces: how high their middles are, and how far out from
// the tower's middle the hands turn (on the gold hub of each face).
export const CLOCK_FACE = { y: 1.91, out: 0.43 }

// The middle of the Lighthouse's lamp room, where the beam shines from.
export const LIGHTHOUSE_LAMP = { x: 0.25, y: 2.56, z: 0.1 }

// The Fountain's water: the basin's (its radius and surface: just above the
// stone, inside the white rim), and each bowl's: its rim (radius and top),
// and its water (radius and surface). The falling water spills over each
// rim and lands on the water below.
export const FOUNTAIN = {
  basin: { r: 0.56, water: 0.245 },
  lower: { rim: 0.34, top: 0.54, r: 0.29, water: 0.55 },
  upper: { rim: 0.17, top: 0.79, r: 0.14, water: 0.797 },
}

// The Skating Rink's ice: how wide (x) and deep (z) it is, the height of
// its surface, and how far toward the front its middle is.
export const SKATING_ICE = { w: 1.46, d: 1.2, y: 0.05, z: 0.1 }

// ---- Which buildings have them

const BUILDERS: Record<string, () => THREE.Object3D> = {
  'kit:clock-tower': clockHands,
  'kit:lighthouse': lighthouseBeam,
  'kit:pond': ducks,
  'kit:fountain': fountainWater,
  'kit:skating-rink': skaters,
}

// The models (their addresses) that have moving parts.
export const LIVE_MODELS = Object.keys(BUILDERS)

// The moving parts for a building's model (its address, like "kit:pond"),
// or null if it has none. (A new look from the Design Studio replaces the
// model, and these with it: its pond may have no water where the ducks swim.)
export function createLiveParts(model: string): THREE.Object3D | null {
  return BUILDERS[model]?.() ?? null
}

// ---- The Clock Tower's hands

// Each hand's size: how long and how wide, and how far in front of the
// face it lies (the minute hand lies on top of the hour hand). Very
// different lengths: seen from an angle, a face looks squashed sideways, and
// a minute hand lying sideways must still look the longer of the two.
const HOUR_HAND = { length: 0.1, width: 0.026, out: 0 }
const MINUTE_HAND = { length: 0.17, width: 0.016, out: 0.008 }
const HAND_THICKNESS = 0.008
// A tick of the minute hand takes this long (milliseconds), easing to a stop.
export const TICK_MS = 300
// The four faces, by the way each looks: its turn about the vertical from
// looking along +z (front, right side, back, left side).
const FACE_TURNS = [0, Math.PI / 2, Math.PI, -Math.PI / 2]

// How far round each hand is at a time, in minutes since midnight (noon is
// 720): 0 pointing at twelve, a whole turn (2π) all the way round.
export function handAngles(minutes: number): { hour: number; minute: number } {
  return {
    hour: (((minutes / 60) % 12) / 12) * Math.PI * 2,
    minute: ((minutes % 60) / 60) * Math.PI * 2,
  }
}

// The time a clock shows, in minutes. It follows the hour on show; when that
// moves on a minute, the hands tick over to it (TICK_MS, easing out) instead
// of jumping. Bigger changes (a new time of day in Settings, coming back to
// the game after a while) just jump there, as does everything with Reduce
// motion.
export class ClockTime {
  // The minutes on show: between two whole minutes while the hands tick over.
  shown: number
  private from: number
  private to: number
  private start = -Infinity

  constructor(minutes: number) {
    this.shown = this.from = this.to = minutes
  }

  // Called every frame with the time it should show (whole minutes) and the
  // time now (performance.now). Returns whether the hands need moving.
  update(minutes: number, now: number, still: boolean): boolean {
    if (minutes !== this.to) {
      const ahead = minutes - this.to
      const tick = !still && ahead > 0 && ahead <= 2
      // A tick starts from wherever the hands are; a jump goes straight there.
      this.from = tick ? this.shown : minutes
      this.start = tick ? now : -Infinity
      this.to = minutes
    }
    if (this.shown === this.to) return false
    const t = (now - this.start) / TICK_MS
    this.shown = t >= 1 ? this.to : this.from + (this.to - this.from) * easeOut(t)
    return true
  }
}

// All eight hands (two on each face) are copies of one shape: a thin navy
// bar standing on its end, 1 long, which each copy stretches to its size.
// They're drawn as ONE object, an InstancedMesh: a shape drawn many times
// in one go (one draw call), each copy with its own place, turn and size.
let handShape: THREE.Mesh | null = null

function clockHands(): THREE.Object3D {
  if (!handShape) {
    const k = new Kit()
    k.box(1, 1, 1, 0, 0, 0, 'navy', { bevel: 0 })
    handShape = k.build().children[0] as THREE.Mesh
  }
  const hands = new THREE.InstancedMesh(handShape.geometry, handShape.material, FACE_TURNS.length * 2)
  hands.name = 'clock-hands'
  hands.userData.noShadow = true // too thin for a shadow worth drawing
  // Where the hands can be (round the clock faces), for working out whether
  // they're on screen: they're one object, which might otherwise be measured
  // from where they happened to point when it was made.
  hands.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, CLOCK_FACE.y, 0), CLOCK_FACE.out + MINUTE_HAND.length + 0.05)
  const time = new ClockTime(Math.floor(clockHour() * 60))
  setHands(hands, time.shown)
  hands.userData.animate = () => {
    if (time.update(Math.floor(clockHour() * 60), performance.now(), isStill())) setHands(hands, time.shown)
  }
  return hands
}

// Scratch objects for working out each hand's place, reused every time.
const UP = new THREE.Vector3(0, 1, 0)
const FORWARD = new THREE.Vector3(0, 0, 1)
const place = new THREE.Vector3()
const turn = new THREE.Quaternion()
const round = new THREE.Quaternion()
const size = new THREE.Vector3()
const matrix = new THREE.Matrix4()

// Point the hands at a time (minutes since midnight).
function setHands(hands: THREE.InstancedMesh, minutes: number) {
  const angles = handAngles(minutes)
  FACE_TURNS.forEach((faceTurn, face) => {
    for (const [i, hand, angle] of [[0, HOUR_HAND, angles.hour], [1, MINUTE_HAND, angles.minute]] as const) {
      // Out from the tower's middle to this face's hub, and a little more for this hand.
      const out = CLOCK_FACE.out + hand.out
      place.set(Math.sin(faceTurn) * out, CLOCK_FACE.y, Math.cos(faceTurn) * out)
      // Turned to look out of this face, then clockwise (as you look at the
      // face) by the hand's angle: that's backward about the face's own
      // forward direction, so -angle.
      turn.setFromAxisAngle(UP, faceTurn).multiply(round.setFromAxisAngle(FORWARD, -angle))
      size.set(hand.width, hand.length, HAND_THICKNESS)
      hands.setMatrixAt(face * 2 + i, matrix.compose(place, turn, size))
    }
  })
  hands.instanceMatrix.needsUpdate = true // send the new places to the graphics card
}

// ---- The Lighthouse's beam

// One turn takes this long (seconds). How bright it is at most (a faint
// light in the night air, not a searchlight), and how far it reaches and spreads.
export const BEAM_SECONDS = 8
export const BEAM_OPACITY = 0.25
const BEAM_LENGTH = 4.5
const BEAM_RADIUS = 0.5

// Which way the beam points at a time (radians about the vertical):
// clockwise seen from above, one turn every BEAM_SECONDS.
export function beamTurn(seconds: number): number {
  return -((seconds / BEAM_SECONDS) % 1) * Math.PI * 2
}

let beamGeometry: THREE.BufferGeometry | null = null
let beamMaterial: THREE.MeshBasicMaterial | null = null

function lighthouseBeam(): THREE.Object3D {
  const lamp = new THREE.Group()
  lamp.name = 'lighthouse-lamp'
  lamp.position.set(LIGHTHOUSE_LAMP.x, LIGHTHOUSE_LAMP.y, LIGHTHOUSE_LAMP.z)
  // The beam is only made the first time it's dark. So it's never in the
  // build menu's picture or the see-through ghost you place (they don't move).
  let beam: THREE.Mesh | null = null
  lamp.userData.animate = (seconds: number) => {
    // It fades in as the street lamps come on (windowGlow: 0 by day, 1 at night).
    const glow = windowGlow()
    if (glow < 0.01 || isStill()) {
      if (beam) beam.visible = false
      return
    }
    if (!beam) {
      beam = new THREE.Mesh(beamShape(), beamLight())
      beam.name = 'lighthouse-beam'
      beam.userData.flies = true // left out when CityView measures the building (like a rocket)
      beam.raycast = () => {} // taps go straight through the light
      lamp.add(beam)
    }
    beam.visible = true
    beamLight().opacity = BEAM_OPACITY * glow // (shared, so every lighthouse's beam is alike)
    beam.rotation.y = beamTurn(seconds)
  }
  return lamp
}

// The beam's shape: a cone lying on its side, its point in the lamp,
// opening out along +x. It fades away along its length: each corner's color
// has a fourth number, its opacity, from 1 at the lamp to 0 at the far end.
function beamShape(): THREE.BufferGeometry {
  if (beamGeometry) return beamGeometry
  const g = new THREE.ConeGeometry(BEAM_RADIUS, BEAM_LENGTH, 20, 8, true)
  g.translate(0, -BEAM_LENGTH / 2, 0) // the point at the middle, the cone hanging below it
  g.rotateZ(Math.PI / 2) // ...and turned on its side, opening along +x
  const position = g.getAttribute('position')
  const colors = new Float32Array(position.count * 4)
  for (let i = 0; i < position.count; i++) {
    const along = position.getX(i) / BEAM_LENGTH // 0 at the lamp, 1 at the far end
    colors.set([1, 1, 1, (1 - along) ** 2], i * 4)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 4))
  markShared(g)
  return (beamGeometry = g)
}

function beamLight(): THREE.MeshBasicMaterial {
  beamMaterial ??= new THREE.MeshBasicMaterial({
    color: '#fff1c8', // warm lamplight
    vertexColors: true, // (for the fade along its length)
    transparent: true,
    opacity: 0,
    depthWrite: false, // see-through: it never hides what's behind it
    blending: THREE.AdditiveBlending, // it adds light to what's behind it, like a real beam
    side: THREE.DoubleSide,
  })
  return beamMaterial
}

// ---- The Duck Pond's ducks

// The loop they swim round the middle of the pond: an oval clear of the
// lily pads and the shore (kitModels.ts draws them; the tests check). Its
// middle, its half-widths, and how long one lap takes (seconds).
export const DUCK_LOOP = { x: 0.05, z: 0.05, rx: 0.2, rz: 0.16, seconds: 28 }
// How far behind its mother the duckling swims (radians round the loop).
export const DUCKLING_LAG = 1

// Where a duck is at a time: (x, z), and its turn about the vertical so it
// faces the way it swims. `lag` puts it that far back round the loop.
export function duckAt(seconds: number, lag = 0): { x: number; z: number; heading: number } {
  const a = (seconds / DUCK_LOOP.seconds) * Math.PI * 2 - lag
  // Which way it's going: the loop's direction at this point.
  const dx = -DUCK_LOOP.rx * Math.sin(a)
  const dz = DUCK_LOOP.rz * Math.cos(a)
  return {
    x: DUCK_LOOP.x + DUCK_LOOP.rx * Math.cos(a),
    z: DUCK_LOOP.z + DUCK_LOOP.rz * Math.sin(a),
    // A duck's model faces +x; turning it by h about the vertical points it
    // along (cos h, -sin h), so h is the angle of (dx, -dz).
    heading: Math.atan2(-dz, dx),
  }
}

let duckModels: { mother: THREE.Object3D; duckling: THREE.Object3D } | null = null

// A duck, facing +x: a body, a head and a beak, `s` times the size of a
// grown duck (the same shapes the pond was drawn with before they swam).
function duckModel(s: number, body: Paint): THREE.Object3D {
  const k = new Kit()
  k.ball(0.07 * s, 0, 0.07, 0, body, { sx: 1.35, sy: 0.75 })
  k.ball(0.04 * s, 0.07 * s, 0.11 * s + 0.05, 0, body === 'white' ? 'leaf' : body)
  k.cyl(0.018 * s, 0.04 * s, 0.11 * s, 0.1 * s + 0.05, 0, 'orange', { rTop: 0.008 * s, seg: 6 })
  return k.build()
}

function ducks(): THREE.Object3D {
  duckModels ??= { mother: duckModel(1, 'white'), duckling: duckModel(0.6, 'sunny') }
  const group = new THREE.Group()
  group.name = 'ducks'
  // Copies: their own place and turn, sharing the shapes.
  const swimmers = [
    { duck: duckModels.mother.clone(), lag: 0 },
    { duck: duckModels.duckling.clone(), lag: DUCKLING_LAG },
  ]
  for (const { duck } of swimmers) group.add(duck)
  const swim = (seconds: number) => {
    for (const { duck, lag } of swimmers) {
      const at = duckAt(seconds, lag)
      // ...bobbing a few millimeters on the water as they paddle.
      duck.position.set(at.x, 0.004 * Math.sin(seconds * 1.9 + lag * 4), at.z)
      duck.rotation.y = at.heading
    }
  }
  swim(0)
  group.userData.animate = (seconds: number) => {
    if (!isStill()) swim(seconds) // (with Reduce motion they stay where they are)
  }
  return group
}

// ---- The Fountain's water

// How fast the water falls and the ripples spread (texture lengths a
// second), and how far apart the streaks and the rings are (world units).
export const FALL_SPEED = 0.9
export const RIPPLE_SPEED = 0.5
const STREAK_SPACING = 0.08
const RIPPLE_SPACING = 0.07

// Built the first time a fountain is: shared by every fountain.
let water: ReturnType<typeof makeWater> | null = null

function fountainWater(): THREE.Object3D {
  const w = (water ??= makeWater())
  const group = new THREE.Group()
  group.name = 'fountain-water'
  const sheets = new THREE.Mesh(w.sheets, w.sheetMaterial)
  const rings = new THREE.Mesh(w.rings, w.ringMaterial)
  const jet = w.jet.clone()
  jet.position.y = FOUNTAIN.upper.top
  // Water casts no shadow (and so costs nothing to draw in the shadows).
  for (const part of [sheets, rings, ...jet.children]) part.userData.noShadow = true
  group.add(sheets, rings, jet)
  group.userData.animate = (seconds: number) => {
    if (isStill()) return
    // The water slides by moving its textures along (texture.offset). They're
    // shared by every fountain, so they go by the clock, not each fountain's
    // own time: then every fountain agrees on where they are.
    const t = performance.now() / 1000
    w.fall.offset.y = (t * FALL_SPEED) % 1 // streaks move down
    w.spread.offset.x = -((t * RIPPLE_SPEED) % 1) // rings move out
    // The jet spurts: a little taller, a little shorter, never quite in a rhythm.
    jet.scale.y = 1 + 0.07 * Math.sin(seconds * 5.1) + 0.04 * Math.sin(seconds * 8.3)
  }
  return group
}

function makeWater() {
  // Streaks of falling water, and thin rings for ripples (see stripes()).
  const fall = stripes(false, (t) => 0.22 + 0.4 * Math.max(0, Math.sin(t * Math.PI * 4)) ** 3 + 0.12 * Math.max(0, Math.sin(t * Math.PI * 10 + 1)))
  const spread = stripes(true, (t) => 0.7 * Math.max(0, Math.sin(t * Math.PI * 2)) ** 6)
  const { basin, lower, upper } = FOUNTAIN
  // Over each bowl's rim, and down onto the water below it (a little wider
  // at the bottom, as falling water spreads)...
  const sheets = mergeGeometries([
    sheet(lower.rim + 0.005, lower.top - 0.01, lower.rim + 0.035, basin.water),
    sheet(upper.rim + 0.005, upper.top - 0.005, upper.rim + 0.03, lower.water),
  ])!
  // ...and rings spreading out from where it lands.
  const rings = mergeGeometries([
    ripples(lower.rim + 0.045, basin.r - 0.005, basin.water + 0.003),
    ripples(upper.rim + 0.04, lower.r - 0.005, lower.water + 0.003),
  ])!
  markShared(sheets)
  markShared(rings)
  // The jet springing up from the top bowl, and the splash at its top.
  const k = new Kit()
  k.cyl(0.03, 0.14, 0, 0, 0, 'paleblue', { seg: 8, rTop: 0.01, finish: 'shiny' })
  k.ball(0.04, 0, 0.15, 0, 'paleblue', { finish: 'shiny' })
  return { fall, spread, sheets, rings, jet: k.build(), sheetMaterial: waterMaterial(fall), ringMaterial: waterMaterial(spread) }
}

// A strip of see-through stripes for moving water: 32 steps along one way
// (u, or else v), each a pale blue with its own opacity (alpha, from the
// `alpha` function, 0 to 1, for t from 0 to 1). It repeats, so sliding it
// along never runs out. Across the stripes it's 8 pixels, a little more or
// less see-through each, for streaks the other way. A DataTexture is a
// picture made from numbers, no drawing needed.
function stripes(alongU: boolean, alpha: (t: number) => number): THREE.DataTexture {
  const steps = 32
  const across = 8
  const width = alongU ? steps : across
  const height = alongU ? across : steps
  const data = new Uint8Array(width * height * 4) // red, green, blue, alpha for each pixel
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = (alongU ? x : y) / steps
      // Each streak's own share (0.7 to 1), the same every time (no Math.random).
      const streak = 0.7 + 0.3 * Math.abs(Math.sin((alongU ? y : x) * 12.9898) * 43758.5453 % 1)
      data.set([200, 232, 250, Math.round(255 * Math.min(1, alpha(t) * streak))], (y * width + x) * 4)
    }
  }
  const texture = new THREE.DataTexture(data, width, height)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = texture.minFilter = THREE.LinearFilter // smooth between pixels
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

// Moving water: lit like everything else (so it darkens at night), see-through.
function waterMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map,
    vertexColors: true, // (each corner's opacity: a fade, see sheet() and ripples())
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide, // its inside shows through it too
    roughness: 0.15,
    metalness: 0,
  })
}

// A falling sheet of water: an open tube from a rim (radius, height) down to
// where it lands (radius, height). Its streaks are spaced alike however tall
// it is (v counts STREAK_SPACINGs up from the bottom), and it thins out as it falls.
function sheet(rim: number, top: number, landing: number, bottom: number): THREE.BufferGeometry {
  const h = top - bottom
  const g = new THREE.CylinderGeometry(rim, landing, h, 24, 1, true)
  g.translate(0, bottom + h / 2, 0)
  const position = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  const colors = new Float32Array(position.count * 4)
  for (let i = 0; i < position.count; i++) {
    const up = (position.getY(i) - bottom) / h // 0 where it lands, 1 at the rim
    // Three times round the texture going round the tube (24 streaks), and
    // its stripes STREAK_SPACING apart going down.
    uv.setXY(i, uv.getX(i) * 3, (position.getY(i) - bottom) / STREAK_SPACING)
    colors.set([1, 1, 1, 0.5 + 0.4 * up], i * 4)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 4))
  return g
}

// Ripples where falling water lands: a flat ring on the water from `inner`
// to `outer`, at height y. u counts RIPPLE_SPACINGs outward, so sliding the
// texture along u moves the rings out; they fade away toward the outside.
function ripples(inner: number, outer: number, y: number): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(inner, outer, 32, 3)
  const position = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  const colors = new Float32Array(position.count * 4)
  for (let i = 0; i < position.count; i++) {
    // (The ring is made standing up, in x and y; it's laid down below.)
    const r = Math.hypot(position.getX(i), position.getY(i))
    uv.setXY(i, (r - inner) / RIPPLE_SPACING, 0)
    colors.set([1, 1, 1, 1 - (r - inner) / (outer - inner)], i * 4)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 4))
  g.rotateX(-Math.PI / 2) // lying flat, facing up
  g.translate(0, y, 0)
  return g
}

// ---- The Skating Rink's skaters

// How many go round, and how long one lap takes (seconds), more or less.
const SKATERS = 5
const LAP_SECONDS = 14

// Skaters in winter coats and hats: one model per coat color, built the
// first time a rink is, and shared by every rink.
let skaterModels: THREE.Object3D[] | null = null

function skaterModel(coat: Paint, hat: Paint): THREE.Object3D {
  const k = new Kit()
  // Skates, legs, a coat, a scarf, a head and a bobble hat. About as tall as
  // the people walking about town. The skater faces +x, the way it glides.
  for (const s of [-1, 1]) {
    k.box(0.05, 0.008, 0.016, 0.005, 0, s * 0.018, 'steel', { bevel: 0 })
    k.box(0.035, 0.025, 0.02, 0, 0.008, s * 0.018, 'black', { bevel: 0 })
    k.box(0.02, 0.06, 0.02, 0, 0.03, s * 0.018, 'navy', { bevel: 0 })
  }
  k.cyl(0.035, 0.08, 0, 0.09, 0, coat, { seg: 8, rTop: 0.028 })
  k.ring(0.026, 0.008, 0, 0.17, 0, 'red', 'y', { seg: 10 })
  k.ball(0.028, 0, 0.2, 0, 'peach', { seg: 10 })
  k.cyl(0.03, 0.025, 0, 0.215, 0, hat, { seg: 10, rTop: 0.012 })
  k.ball(0.011, 0, 0.245, 0, 'white', { seg: 6 })
  return k.build()
}

function skaters(): THREE.Object3D {
  skaterModels ??= ([
    ['red', 'white'],
    ['blue', 'sunny'],
    ['green', 'red'],
    ['purple', 'aqua'],
    ['orange', 'blue'],
  ] as [Paint, Paint][]).map(([coat, hat]) => skaterModel(coat, hat))
  const group = new THREE.Group()
  group.name = 'skaters'
  const { w, d, y, z } = SKATING_ICE
  // Each goes round its own oval (some nearer the boards than others), at
  // its own speed, starting at its own place round it.
  const rink = Array.from({ length: SKATERS }, (_, i) => {
    const skater = skaterModels![i % skaterModels!.length].clone()
    group.add(skater)
    const inset = 0.12 + (i % 3) * 0.1
    return { skater, rx: w / 2 - inset, rz: d / 2 - inset, speed: (Math.PI * 2) / (LAP_SECONDS * (0.85 + (i % 4) * 0.1)), start: (i / SKATERS) * Math.PI * 2 }
  })
  const skate = (seconds: number) => {
    for (const r of rink) {
      // Round the oval, counterclockwise seen from above.
      const a = r.start + seconds * r.speed
      r.skater.position.set(Math.cos(a) * r.rx, y, z - Math.sin(a) * r.rz)
      // Facing the way it's going: the direction the oval runs at this point.
      r.skater.rotation.y = Math.atan2(Math.cos(a) * r.rz, -Math.sin(a) * r.rx)
      // Leaning into the turn, and swaying from one skate to the other.
      r.skater.rotation.x = 0.12 + Math.sin(seconds * 3 + r.start) * 0.05
    }
  }
  skate(0)
  group.userData.animate = (seconds: number) => {
    if (!isStill()) skate(seconds) // (with Reduce motion they stand where they are)
  }
  return group
}
