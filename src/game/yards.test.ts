import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BUILDINGS_BY_ID } from './buildings'
import { buildYard, yardKind } from './yards'

// A stand-in for a fitted model: a box filling the middle of a 2×2 lot.
function fittedBox(w: number, d: number) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, 1, d).translate(0, 0.5, 0))
}

describe('yards', () => {
  it('gives houses yards and shops street props, and nothing to our own models', () => {
    expect(yardKind(BUILDINGS_BY_ID.get('cottage')!)).toBe('home')
    expect(yardKind(BUILDINGS_BY_ID.get('bakery')!)).toBe('shop')
    expect(yardKind(BUILDINGS_BY_ID.get('mountain-lodge')!)).toBeNull()
    expect(yardKind(BUILDINGS_BY_ID.get('town-hall')!)).toBeNull()
  })

  it('keeps every yard piece inside its lot', () => {
    for (const id of ['cottage', 'manor', 'bakery', 'cafe', 'restaurant', 'supermarket', 'apartment-block']) {
      const type = BUILDINGS_BY_ID.get(id)!
      for (let look = 0; look < 3; look++) {
        const yard = buildYard(type, fittedBox(type.size.x * 0.8, type.size.z * 0.8), look)!
        const box = new THREE.Box3().setFromObject(yard)
        expect(box.isEmpty(), id).toBe(false)
        expect(box.max.x, id).toBeLessThanOrEqual(type.size.x / 2 + 0.01)
        expect(box.min.x, id).toBeGreaterThanOrEqual(-type.size.x / 2 - 0.01)
        // (A shop's street props may lean a little out over the pavement in front.)
        const overFront = yardKind(type) === 'shop' ? 0.12 : 0.01
        expect(box.max.z, id).toBeLessThanOrEqual(type.size.z / 2 + overFront)
        expect(box.min.z, id).toBeGreaterThanOrEqual(-type.size.z / 2 - 0.01)
      }
    }
  })
})
