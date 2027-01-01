import * as THREE from 'three'
import { Kit } from './kit'
import type { BuildingType } from './buildings'

// A finishing touch for the big places drawn from their own models (rides,
// station, ski resort and so on): flowering bushes in the back corners, like
// the town's other buildings. (Their rounded base and stone rim are part of
// each model: Kit.plate, and hv.plate in Blender.) One shape for each lot
// size, shared.

// Lots that reach into water, or that are only ground.
const BARE = new Set(['dock', 'fishing-pier', 'boatyard', 'ferry-terminal', 'marina', 'oil-refinery', 'farm-plot', 'public-beach', 'magic-castle', 'pond', 'airport'])
const lots = new Map<string, THREE.Group>()

export function lotDressing(type: BuildingType): THREE.Group | null {
  if (BARE.has(type.id) || type.category === 'road') return null
  const { x: w, z: d } = type.size
  const key = `${w}x${d}-${type.category}`
  let lot = lots.get(key)
  if (!lot) {
    const kit = new Kit()
    for (const side of [-1, 1]) {
      const x = side * (w / 2 - 0.14)
      kit.bush(x, -d / 2 + 0.14, 0.09, 'hedge', side > 0 ? 'rose' : 'sunny', 0.02)
      // The rides' front corners are clear too: a smaller tuft in each.
      if (type.category === 'attraction') kit.bush(x, d / 2 - 0.14, 0.07, 'hedge', side > 0 ? 'white' : 'violet', 0.02)
    }
    lots.set(key, (lot = kit.build()))
  }
  return lot.clone()
}
