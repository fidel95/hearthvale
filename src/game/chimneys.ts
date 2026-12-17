import * as THREE from 'three'
import type { City, PlacedBuilding } from './City'
import { clockHour } from './liveState'

// Where smoke comes out: the tops of buildings' real chimneys.
//
// A chimney is marked by a "marker": an empty object (no shape, nothing to
// draw) named CHIMNEY inside the building's model, sitting at the middle of
// the chimney's top. Nothing sees it except AmbientView, which asks where it
// is in the world when it puffs smoke from it. So the smoke always leaves the
// chimney itself, however the building is turned, sized or moved.
//
// Models built in code mark their chimneys as they draw them (kit.ts
// `chimney()`). The Kenney kits' models are .glb files we don't change, so
// their chimneys are listed below (CHIMNEY_TOPS) and marked when the file
// loads (modelLoading.ts).

export const CHIMNEY = 'chimney'

// One chimney's top, in its model's own coordinates (before it's sized to
// fit its lot), and how wide the chimney is: a factory's wide stack puffs
// bigger clouds than a cottage's chimney.
export interface ChimneyTop {
  x: number
  y: number
  z: number
  width: number
}

// The chimneys in the Kenney models that smoke, by file (the part of the
// address after "models/"). They were found by splitting each model into its
// separate pieces and keeping the small upright ones on the roof: every
// Kenney house chimney is the same little 0.089 × 0.118 box. Houses without
// a chimney (the bungalow, eco-house, villa and high-rise) don't smoke.
export const CHIMNEY_TOPS: Record<string, ChimneyTop[]> = {
  'suburban/building-type-g': [{ x: -0.59, y: 0.768, z: 0.218, width: 0.089 }], // Cottage
  'suburban/building-type-k': [{ x: 0.286, y: 0.983, z: 0.283, width: 0.089 }], // Townhouse
  'suburban/building-type-a': [{ x: -0.326, y: 0.686, z: -0.054, width: 0.089 }], // Family House
  'suburban/building-type-p': [
    // Modern House: two chimneys side by side
    { x: 0.462, y: 0.918, z: -0.168, width: 0.089 },
    { x: 0.362, y: 0.918, z: -0.168, width: 0.089 },
  ],
  'suburban/building-type-c': [{ x: -0.304, y: 0.617, z: 0.14, width: 0.089 }], // Duplex
  'suburban/building-type-t': [{ x: -0.479, y: 1.156, z: -0.036, width: 0.088 }], // Manor
  'commercial/building-l': [
    // Apartment Block: two chimneys on the roof
    { x: -0.342, y: 2.093, z: -0.272, width: 0.089 },
    { x: -0.242, y: 2.093, z: -0.272, width: 0.089 },
  ],
  'industrial/building-c': [
    // Cannery: two stacks
    { x: 0.341, y: 1.25, z: 0.169, width: 0.3 },
    { x: 0.341, y: 1.25, z: -0.181, width: 0.3 },
  ],
  'industrial/building-m': [
    // Textile Mill: three tall stacks in a row
    { x: 0.329, y: 1.519, z: -0.4, width: 0.2 },
    { x: 0.329, y: 1.519, z: 0, width: 0.2 },
    { x: 0.329, y: 1.519, z: 0.4, width: 0.2 },
  ],
  'industrial/building-h': [{ x: -0.984, y: 0.518, z: 0.713, width: 0.089 }], // Furniture Workshop
  'industrial/building-f': [{ x: -1.103, y: 1.925, z: -0.121, width: 0.4 }], // Power Plant: one big stack
}

// A marker for one chimney.
export function chimneyMarker(top: ChimneyTop): THREE.Object3D {
  const marker = new THREE.Object3D()
  marker.name = CHIMNEY
  marker.position.set(top.x, top.y, top.z)
  // Kept in userData, which copies of the model keep too (clone() copies plain data).
  marker.userData.width = top.width
  return marker
}

// The CHIMNEY_TOPS key for a model's address: "…/models/suburban/building-type-g.glb"
// is "suburban/building-type-g". null for an address that isn't a model file.
export function chimneyKey(url: string): string | null {
  return url.match(/models\/(.+)\.glb$/)?.[1] ?? null
}

// Mark the chimneys of a model that's just loaded, if it's one with chimneys.
// It's done once, on the loaded original: every building made from it is a
// copy, and gets the markers with the rest of the model.
export function markChimneys(model: THREE.Object3D, url: string) {
  const key = chimneyKey(url)
  for (const top of (key && CHIMNEY_TOPS[key]) || []) model.add(chimneyMarker(top))
}

// Is this building smoking right now? Homes and the Power Plant smoke while
// they're working (built and not damaged); factories only while a batch is
// being made, so an idle one, or one waiting for you to collect, goes quiet.
// A shop kitchen's flue steams at its busy hours.
// (Only buildings with a chimney marker are asked.)
export function isSmoking(city: City, b: PlacedBuilding, now: number): boolean {
  if (!city.isOperating(b)) return false
  // A shop kitchen's flue steams only at its busy hours.
  const hours = STEAM_HOURS[b.type.id]
  if (hours) return isBusy(hours, clockHour())
  return b.type.factory ? city.production.factoryState(b, now) === 'working' : true
}

// The shops with a kitchen flue (shopFronts.ts), and the hours it steams:
// the bakery early in the morning, the café at breakfast and in the
// afternoon, the restaurant at lunch and dinner, the deli at lunchtime.
export const STEAM_HOURS: Record<string, [number, number][]> = {
  bakery: [[5, 11]],
  cafe: [[7, 11], [14, 17]],
  restaurant: [[11, 14.5], [17.5, 22]],
  deli: [[10, 14]],
}

// Is this hour (0 to 24) inside one of these spans?
export function isBusy(hours: [number, number][], hour: number): boolean {
  return hours.some(([from, to]) => hour >= from && hour < to)
}

// How big a chimney's puffs are, from its width in the world: 1 for a
// house chimney (about 0.1 wide), up to a little over twice that for the
// Power Plant's stack. (Grows more slowly than the width, or the big stacks'
// smoke would swamp the town.)
export function puffSize(worldWidth: number): number {
  return Math.min(2.2, Math.max(0.8, (worldWidth / 0.1) ** 0.6))
}
