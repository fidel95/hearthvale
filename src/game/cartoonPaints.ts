// Homes get their own colors: the cartoon models are painted per corner, so a
// home's walls and roof are found by their color and repainted with one of the
// town's home schemes (models.ts), picked by the building's id.
import * as THREE from 'three'
import { markShared } from './modelLoading'

// The wall and roof colors each model was made with (assets-src/cartoon).
export const CARTOON_PAINTS: Record<string, { wall: string; roof?: string }> = {
  cottage: { wall: '#f4e6c2', roof: '#c9563f' },
  townhouse: { wall: '#c96a52', roof: '#4d5666' },
  'family-house': { wall: '#9fc4dd', roof: '#6b4a5a' },
  'modern-house': { wall: '#f6f3ea', roof: '#70808c' },
  bungalow: { wall: '#e9b45f', roof: '#7a5138' },
  duplex: { wall: '#8fbf8a', roof: '#4d5666' },
  'eco-house': { wall: '#d9b98a', roof: '#4f9a55' },
  villa: { wall: '#f7dcc0', roof: '#d9693f' },
  manor: { wall: '#b9574a', roof: '#414a5c' },
  'apartment-block': { wall: '#e8c9a0' },
}

// The shades a color is used in (kit.js shade).
const SHADES = [1, 0.9, 0.82]
const painted = new Map<string, THREE.BufferGeometry>()

// How many corners were repainted (for the tests).
export function repaint(geometry: THREE.BufferGeometry, swaps: [string, string][]): number {
  const color = geometry.getAttribute('color')
  if (!color) return 0
  const from = swaps.map(([a, b]) => [new THREE.Color(a), new THREE.Color(b)])
  let changed = 0
  for (let i = 0; i < color.count; i++) {
    const r = color.getX(i)
    const g = color.getY(i)
    const b = color.getZ(i)
    search: for (const [old, next] of from) {
      for (const k of SHADES) {
        if (Math.abs(r - old.r * k) > 0.012 || Math.abs(g - old.g * k) > 0.012 || Math.abs(b - old.b * k) > 0.012) continue
        color.setXYZ(i, next.r * k, next.g * k, next.b * k)
        changed++
        break search
      }
    }
  }
  return changed
}

// Repaint a copy of a home's model in a scheme. The repainted shapes are
// shared by every home of the same kind and scheme.
export function paintHome(model: THREE.Object3D, id: string, scheme: number, colors: { walls: string; roof: string }): THREE.Object3D {
  const own = CARTOON_PAINTS[id]
  if (!own) return model
  const swaps: [string, string][] = [[own.wall, colors.walls]]
  if (own.roof) swaps.push([own.roof, colors.roof])
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.geometry.getAttribute('color')) return
    const key = `${o.geometry.uuid}:${scheme}`
    let geometry = painted.get(key)
    if (!geometry) {
      geometry = o.geometry.clone() as THREE.BufferGeometry
      repaint(geometry, swaps)
      markShared(geometry)
      painted.set(key, geometry)
    }
    o.geometry = geometry
  })
  return model
}
