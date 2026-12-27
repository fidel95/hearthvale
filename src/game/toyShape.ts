// The toy look for shapes the game draws itself: boxes get fat rounded edges,
// like the cartoon models.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Returns a rounded copy of a plain box (freeing the old one), or the shape
// itself if it's something else, too thin to show an edge, or already turned
// or moved (rounding would lose that).
export function toyShape(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geometry.type !== 'BoxGeometry') return geometry
  const { width, height, depth } = (geometry as THREE.BoxGeometry).parameters
  const thinnest = Math.min(width, height, depth)
  if (thinnest < 0.06) return geometry
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox!
  const same = (a: number, b: number) => Math.abs(a - b) < 1e-4
  if (!same(max.x, width / 2) || !same(max.y, height / 2) || !same(max.z, depth / 2) || !same(min.x, -width / 2)) return geometry
  geometry.dispose()
  return new RoundedBoxGeometry(width, height, depth, 2, Math.min(thinnest * 0.25, 0.06))
}
