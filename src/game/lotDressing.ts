import * as THREE from 'three'
import { Kit } from './kit'
import type { BuildingType } from './buildings'

// The cartoon look's finishing touches for the big places still drawn from
// their own models (rides, harbor, airport and so on): a pale stone curb
// round the lot, with round bushes and flowers in the back corners, like the
// town's other buildings. One shape for each lot size, shared.

// Lots that reach into water, or that are only ground.
const BARE = new Set(['dock', 'fishing-pier', 'boatyard', 'ferry-terminal', 'marina', 'oil-refinery', 'farm-plot', 'public-beach', 'magic-castle', 'pond', 'airport'])
const lots = new Map<string, THREE.Group>()

export function lotDressing(type: BuildingType): THREE.Group | null {
  if (BARE.has(type.id) || type.category === 'road') return null
  const { x: w, z: d } = type.size
  const key = `${w}x${d}`
  let lot = lots.get(key)
  if (!lot) {
    const kit = new Kit()
    for (const side of [-1, 1]) {
      kit.box(w - 0.02, 0.05, 0.05, 0, 0, side * (d / 2 - 0.035), 'stone', { bevel: 0.015 })
      kit.box(0.05, 0.05, d - 0.12, side * (w / 2 - 0.035), 0, 0, 'stone', { bevel: 0.015 })
      kit.bush(side * (w / 2 - 0.13), -d / 2 + 0.13, 0.09, 'hedge', side > 0 ? 'rose' : 'sunny')
    }
    lots.set(key, (lot = kit.build()))
  }
  return lot.clone()
}
