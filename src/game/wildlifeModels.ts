import * as THREE from 'three'
import { Kit, type Paint } from './kit'

// The wild animals' shapes (WildlifeView.ts walks them about the
// countryside): deer (the first of each herd a stag, with antlers), mountain
// goats, rabbits and eagles. They're built from the Kit's parts, like the
// town's own models: chunky bevelled boxes and balls in plain colors.
//
// Why build them here instead of downloading models? Quaternius's deer
// (CC0, the same artist as the farm animals) couldn't be downloaded (Google
// Drive, where he keeps them, refused: "quota exceeded"), and neither he
// nor Kenney (whose models the town is mostly made of) has goats, rabbits
// or eagles that match the town's look.
//
// Each animal is a few pieces, so parts of it can move on their own: its
// body; its head, with the neck, which dips to graze; and its legs, which
// swing as it walks. An eagle is a body and two wings. WildlifeView draws
// each piece as an InstancedMesh: one shape drawn many times in a single
// draw call, so all the deer bodies in the countryside cost one call, the
// same as one deer would.
//
// Like the Kit, this file is only downloaded when it's needed: WildlifeView
// asks for it once the game has started.
//
// Coordinates, for every shape here: x is the way the animal faces, y is up,
// z is to its side (+z is its right). It stands on y = 0, its middle over
// x = z = 0.

export type WildKind = 'deer' | 'goat' | 'rabbit'

// One animal's pieces.
export interface WildModel {
  body: THREE.BufferGeometry // everything that only moves with the whole animal
  head: THREE.BufferGeometry // the neck and head, built round the neck's joint at (0, 0, 0)
  neck: THREE.Vector3 // where that joint is on the body
  leg: THREE.BufferGeometry | null // one leg, its hip at (0, 0, 0), its hoof on the ground below (the same shape for all four); null: legs that don't swing (they're in the body)
  hips: THREE.Vector3[] // where the legs hang from: front left, front right, back left, back right
  swing: number // how far the legs swing forward and back when it walks (radians)
  graze: number // how far the head turns down to eat (radians): far enough that its lowest point touches the grass
}

// An eagle's pieces: its body (with head and tail), and one wing.
export interface EagleModel {
  body: THREE.BufferGeometry
  wing: THREE.BufferGeometry // the right wing (+z), from the shoulder at (0, 0, 0); the left is the same shape turned half a turn
  shoulder: THREE.Vector3 // where the wings join the body
}

export interface WildModels {
  deer: WildModel
  stag: WildModel // a deer with antlers: the same body and legs, another head
  goat: WildModel
  rabbit: WildModel
  eagle: EagleModel
  material: THREE.Material // the Kit's matte paint (every shape is colored per corner)
}

// How high above the ground a grazing head's lowest point comes: a hair
// above it, so the nose is at the grass, not in the soil.
export const GRASS = 0.01

// The colors. (Paint takes any '#rrggbb', not only the Kit's palette.)
const C = {
  deer: '#a8693a', deerLeg: '#8a5530', rump: '#f4efe6', antler: '#e8dcc0',
  goat: '#f1ede4', goatLeg: '#d8d2c4', horn: '#5b5048',
  rabbit: '#9c8a74', rabbitFoot: '#7d6d5a', tail: '#f7f4ee', pink: '#e8a0a8',
  eagle: '#5a3e28', wingTip: '#2e2116', head: '#f4f1ea', beak: '#f2b33a',
  nose: '#2b2d33', eye: '#1f1f24', hoof: '#3a2c24',
} satisfies Record<string, Paint>

// Their sizes, in world units (a tile is 1 wide; a townsperson is 0.24 tall).
// hip: how high the legs' tops are (so how long the legs are); neck: where
// the head's joint is.
export const DEER = { hip: 0.19, neck: new THREE.Vector3(0.11, 0.22, 0) }
export const GOAT = { hip: 0.12, neck: new THREE.Vector3(0.08, 0.15, 0) }
export const RABBIT = { neck: new THREE.Vector3(0.03, 0.05, 0) }
export const EAGLE = { shoulder: new THREE.Vector3(0.01, 0.012, 0) }

// ---- Building the shapes

// Run `draw` with a fresh Kit and merge everything it made into one shape.
// (The Kit merges a model's parts by finish; these are all matte paint, so
// there's one mesh, and its shape is the one we want.)
function shape(draw: (kit: Kit) => void): { geometry: THREE.BufferGeometry; material: THREE.Material } {
  const kit = new Kit()
  draw(kit)
  const mesh = kit.build().children[0] as THREE.Mesh
  return { geometry: mesh.geometry, material: mesh.material as THREE.Material }
}

// Four hips: front left, front right, back left, back right. (+z is right.)
function hips(front: number, back: number, y: number, side: number): THREE.Vector3[] {
  return [new THREE.Vector3(front, y, -side), new THREE.Vector3(front, y, side), new THREE.Vector3(back, y, -side), new THREE.Vector3(back, y, side)]
}

function deerBody(k: Kit) {
  // The body (lighter on top, like the town's paint), deeper at the chest.
  k.ball(0.07, -0.02, 0.23, 0, C.deer, { sx: 2.1, sy: 0.95, gradient: true })
  k.ball(0.072, 0.08, 0.23, 0, C.deer, { sy: 0.98 })
  // The white rump, and the short tail above it.
  k.box(0.02, 0.07, 0.075, -0.142, 0.19, 0, C.rump)
  k.box(0.025, 0.05, 0.03, -0.15, 0.235, 0, C.deer)
}

function deerLeg(k: Kit) {
  // From the hip (y = 0) down to the hoof (y = -DEER.hip): a thigh, a thin
  // shin and a dark hoof. (Boxes are placed by the middle of their base.)
  k.cyl(0.0248, 0.09, 0, -0.09, 0, C.deer, { seg: 10 })
  k.cyl(0.0132, 0.085, 0, -0.175, 0, C.deerLeg, { seg: 10 })
  k.cyl(0.0165, 0.015, 0.003, -0.19, 0, C.hoof, { seg: 10 })
}

function deerHead(k: Kit, antlers: boolean) {
  // A ball at the joint, so the neck meets the body the same way however far
  // the head is down; the long neck, up and forward to the head, thicker
  // where it starts.
  k.ball(0.036, 0, 0, 0, C.deer, { seg: 8 })
  k.strut([0, 0, 0], [0.085, 0.145, 0], 0.027, C.deer, { seg: 10 })
  k.strut([0, -0.01, 0], [0.04, 0.07, 0], 0.036, C.deer, { seg: 10 })
  // The head, the muzzle and a black nose.
  k.ball(0.05, 0.11, 0.166, 0, C.deer, { sy: 0.9, gradient: true })
  k.box(0.05, 0.042, 0.046, 0.16, 0.131, 0, C.deer)
  k.box(0.012, 0.02, 0.03, 0.186, 0.15, 0, C.nose)
  for (const side of [-1, 1]) {
    // An eye on each side of the head, and the big ears, out to the sides.
    k.ball(0.014, 0.135, 0.18, side * 0.042, C.rump)
    k.ball(0.009, 0.142, 0.18, side * 0.048, C.eye)
    k.strut([0.09, 0.185, side * 0.022], [0.076, 0.23, side * 0.068], 0.013, C.deer, { seg: 10 })
    if (!antlers) continue
    // A stag's antlers: a beam up and out from the top of the head, with a
    // tine forward from its middle and a fork at its top.
    const beam: [number, number, number] = [0.08, 0.3, side * 0.075]
    k.strut([0.105, 0.19, side * 0.018], beam, 0.008, C.antler, { seg: 10 })
    k.strut([0.094, 0.24, side * 0.044], [0.13, 0.275, side * 0.05], 0.006, C.antler, { seg: 10 })
    k.strut(beam, [0.06, 0.335, side * 0.07], 0.006, C.antler, { seg: 10 })
    k.strut(beam, [0.105, 0.33, side * 0.09], 0.006, C.antler, { seg: 10 })
  }
}

function goatBody(k: Kit) {
  // A stocky body with a shaggy chest, and a short tail that sticks up.
  k.ball(0.072, -0.02, 0.163, 0, C.goat, { sx: 1.6, gradient: true })
  k.ball(0.072, 0.055, 0.16, 0, C.goat)
  k.box(0.02, 0.045, 0.025, -0.115, 0.19, 0, C.goat)
}

function goatLeg(k: Kit) {
  // Short legs (GOAT.hip long): a thigh, a shin and a hoof.
  k.cyl(0.0220, 0.06, 0, -0.06, 0, C.goat, { seg: 10 })
  k.cyl(0.0132, 0.045, 0, -0.105, 0, C.goatLeg, { seg: 10 })
  k.cyl(0.0154, 0.015, 0.002, -0.12, 0, C.hoof, { seg: 10 })
}

function goatHead(k: Kit) {
  // The joint, a short thick neck, the head, muzzle, nose and beard.
  k.ball(0.034, 0, 0, 0, C.goat, { seg: 8 })
  k.strut([0, 0, 0], [0.06, 0.09, 0], 0.03, C.goat, { seg: 10 })
  k.ball(0.044, 0.083, 0.113, 0, C.goat, { gradient: true })
  k.box(0.035, 0.04, 0.042, 0.122, 0.081, 0, C.goat)
  k.box(0.01, 0.015, 0.024, 0.14, 0.1, 0, C.nose)
  k.box(0.02, 0.04, 0.018, 0.11, 0.047, 0, C.goatLeg)
  for (const side of [-1, 1]) {
    // Eyes, ears out to the sides, and horns that curve back.
    k.ball(0.009, 0.112, 0.128, side * 0.038, C.eye)
    k.strut([0.065, 0.125, side * 0.025], [0.05, 0.113, side * 0.07], 0.01, C.goat, { seg: 10 })
    k.strut([0.07, 0.133, side * 0.014], [0.045, 0.175, side * 0.022], 0.009, C.horn, { seg: 10 })
    k.strut([0.045, 0.175, side * 0.022], [0.005, 0.165, side * 0.03], 0.007, C.horn, { seg: 10 })
  }
}

function rabbitBody(k: Kit) {
  // Sitting hunched: a round body, round haunches, long hind feet flat on
  // the ground, little front paws, and a white tail.
  k.ball(0.045, -0.01, 0.044, 0, C.rabbit, { sx: 1.3, sy: 0.95, seg: 8 })
  for (const side of [-1, 1]) {
    k.ball(0.028, -0.032, 0.03, side * 0.03, C.rabbit, { seg: 10 })
    k.box(0.055, 0.014, 0.02, -0.018, 0, side * 0.033, C.rabbitFoot)
    k.box(0.016, 0.03, 0.014, 0.038, 0, side * 0.016, C.rabbit)
  }
  k.ball(0.016, -0.068, 0.055, 0, C.tail, { seg: 10 })
}

function rabbitHead(k: Kit) {
  // The head out in front, a pink nose, eyes, and the long ears, up and back.
  k.ball(0.028, 0.022, 0.012, 0, C.rabbit, { sx: 1.15, seg: 8 })
  k.box(0.008, 0.008, 0.012, 0.054, 0.006, 0, C.pink)
  for (const side of [-1, 1]) {
    k.box(0.008, 0.01, 0.004, 0.036, 0.02, side * 0.022, C.eye)
    k.strut([0.012, 0.03, side * 0.01], [-0.014, 0.098, side * 0.02], 0.01, C.rabbit, { seg: 10 })
  }
}

function eagleBody(k: Kit) {
  // A long dark body, the white head with a yellow hooked beak, and a white
  // tail fanned out flat behind.
  k.ball(0.045, 0, 0, 0, C.eagle, { sx: 1.9, sy: 0.8, seg: 8 })
  k.ball(0.03, 0.085, 0.012, 0, C.head, { seg: 8 })
  k.rod(0.012, 0.03, 0.118, 0.008, 0, C.beak, 'x', { rEnd: 0.003, seg: 10 })
  k.slab([[-0.06, -0.022], [-0.13, -0.05], [-0.14, 0], [-0.13, 0.05], [-0.06, 0.022]], -0.006, 0.01, C.head)
}

function eagleWing(k: Kit) {
  // The right wing, from the shoulder (inside the body) out along +z: broad,
  // and its long feathers dark at the tip. Flat, and the same color on both
  // sides, so the same shape turned half a turn makes the left wing.
  k.slab([[0.035, 0], [0.04, 0.12], [0.02, 0.24], [-0.06, 0.24], [-0.065, 0.12], [-0.05, 0]], -0.006, 0.012, C.eagle)
  k.slab([[0.02, 0.24], [-0.005, 0.36], [-0.035, 0.38], [-0.06, 0.33], [-0.06, 0.24]], -0.006, 0.012, C.wingTip)
}

// How far a head turns down (about its joint, nose first) before its lowest
// point touches the grass: tried a little at a time, from upright down.
// (Turning a point (x, y) down by `angle` about the joint moves it to
// height y·cos(angle) - x·sin(angle) from the joint.)
export function grazeAngle(head: THREE.BufferGeometry, neck: THREE.Vector3): number {
  const position = head.attributes.position
  const lowest = (angle: number) => {
    let low = Infinity
    for (let i = 0; i < position.count; i++) low = Math.min(low, position.getY(i) * Math.cos(angle) - position.getX(i) * Math.sin(angle))
    return neck.y + low
  }
  for (let angle = 0; angle < Math.PI; angle += 0.002) if (lowest(angle) <= GRASS) return angle
  return Math.PI / 2 // (a neck too short to reach: as far as it goes)
}

// Every animal's shapes, made the first time they're asked for, then shared.
let built: WildModels | null = null
export function wildModels(): WildModels {
  built ??= buildWildModels()
  return built
}

function buildWildModels(): WildModels {
  const deer = shape(deerBody)
  const deerLegShape = shape(deerLeg).geometry
  const deerHeadShape = shape((k) => deerHead(k, false)).geometry
  const stagHeadShape = shape((k) => deerHead(k, true)).geometry
  const goatHeadShape = shape(goatHead).geometry
  const rabbitHeadShape = shape(rabbitHead).geometry
  const deerHips = hips(0.095, -0.105, DEER.hip, 0.032)
  return {
    deer: { body: deer.geometry, head: deerHeadShape, neck: DEER.neck, leg: deerLegShape, hips: deerHips, swing: 0.45, graze: grazeAngle(deerHeadShape, DEER.neck) },
    // The stag grazes as far as the doe: its antlers are above its head, out of the way.
    stag: { body: deer.geometry, head: stagHeadShape, neck: DEER.neck, leg: deerLegShape, hips: deerHips, swing: 0.45, graze: grazeAngle(deerHeadShape, DEER.neck) },
    goat: { body: shape(goatBody).geometry, head: goatHeadShape, neck: GOAT.neck, leg: shape(goatLeg).geometry, hips: hips(0.07, -0.075, GOAT.hip, 0.038), swing: 0.4, graze: grazeAngle(goatHeadShape, GOAT.neck) },
    rabbit: { body: shape(rabbitBody).geometry, head: rabbitHeadShape, neck: RABBIT.neck, leg: null, hips: [], swing: 0, graze: grazeAngle(rabbitHeadShape, RABBIT.neck) },
    eagle: { body: shape(eagleBody).geometry, wing: shape(eagleWing).geometry, shoulder: EAGLE.shoulder },
    // A copy of the Kit's paint, for these alone: drawing many copies at once
    // needs a slightly different program on the graphics card, and a material
    // shared with ordinary meshes would keep switching between the two.
    material: deer.material.clone(),
  }
}

// ---- Posing them

// How an animal stands at one moment.
export interface WildPose {
  position: THREE.Vector3 // where it stands, on the ground
  heading: number // which way it faces: radians about the vertical, 0 = +x
  lift: number // how far off the ground it is (a step's bob, a rabbit's hop)
  dip: number // how far its head is down (radians; 0 = up, model.graze = eating)
  stride: number // where its legs are in their walking cycle (radians)
  walking: number // how much it's walking: 0 standing (legs straight down) to 1
}

// Each piece's place in the world for a pose: `put(shape, matrix)` is called
// once for every piece (the body, the head and each leg). A matrix holds a
// move and a turn together; multiplying two does one, then the other.
// (The same few matrices are reused for every animal, so nothing new is made
// each frame: `put` has to copy a matrix if it keeps it.)
const ROOT = new THREE.Matrix4()
const PIECE = new THREE.Matrix4()
const STEP = new THREE.Matrix4()
export function placeAnimal(model: WildModel, pose: WildPose, put: (shape: THREE.BufferGeometry, matrix: THREE.Matrix4) => void) {
  // The whole animal: turned to face its way, moved to its spot (lifted).
  ROOT.makeRotationY(pose.heading).setPosition(pose.position.x, pose.position.y + pose.lift, pose.position.z)
  put(model.body, ROOT)
  // The head turns about the joint, nose down (a turn about z that takes +x toward -y).
  PIECE.copy(ROOT).multiply(STEP.makeTranslation(model.neck)).multiply(STEP.makeRotationZ(-pose.dip))
  put(model.head, PIECE)
  if (!model.leg) return
  model.hips.forEach((hip, i) => {
    // Opposite corners step together (front left with back right), the other
    // pair the other way: a turn about z swings the hoof forward (+x) or back.
    const together = i === 0 || i === 3 ? 1 : -1
    const swing = Math.sin(pose.stride) * model.swing * pose.walking * together
    PIECE.copy(ROOT).multiply(STEP.makeTranslation(hip)).multiply(STEP.makeRotationZ(swing))
    put(model.leg!, PIECE)
  })
}

// An eagle's pieces for a moment of its flight: leaning `bank` (radians,
// about its own length: its right wing goes down), its wings `flap` up
// (radians; 0 = flat).
export function placeEagle(model: EagleModel, position: THREE.Vector3, heading: number, bank: number, flap: number, put: (shape: THREE.BufferGeometry, matrix: THREE.Matrix4) => void) {
  ROOT.makeRotationY(heading).multiply(STEP.makeRotationX(bank)).setPosition(position)
  put(model.body, ROOT)
  // The right wing turns about the body's length (x): a turn of -flap lifts
  // its tip (+z goes toward +y). The left wing is the same shape turned half
  // a turn (so it reaches out along -z), then lifted the other way.
  PIECE.copy(ROOT).multiply(STEP.makeTranslation(model.shoulder)).multiply(STEP.makeRotationX(-flap))
  put(model.wing, PIECE)
  PIECE.copy(ROOT).multiply(STEP.makeTranslation(model.shoulder)).multiply(STEP.makeRotationX(Math.PI + flap))
  put(model.wing, PIECE)
}
