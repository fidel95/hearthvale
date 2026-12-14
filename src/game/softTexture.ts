import * as THREE from 'three'

// A soft round spot: white, see-through by how far from the middle a pixel
// is, following `stops` (pairs of [share of the way out, how solid there]),
// in a straight line between them. Drawn pixel by pixel into a small picture
// (a DataTexture) rather than on a canvas, so it needs no web page (the
// tests run without one). For street lamps' glow (lampGlow.ts), vehicles'
// lights (vehicleLights.ts) and the smudges under people and vehicles
// (groundShadows.ts, which tints it black).
export function softTexture(stops: [number, number][], size = 64): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4)
  const middle = size / 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // How far out this pixel's middle is, as a share of the way to the edge.
      const out = Math.hypot(x + 0.5 - middle, y + 0.5 - middle) / middle
      let solid = 0
      for (let i = 0; i + 1 < stops.length; i++) {
        const [from, a] = stops[i]
        const [to, b] = stops[i + 1]
        if (out >= from && out <= to) {
          solid = a + ((b - a) * (out - from)) / (to - from)
          break
        }
      }
      const p = (y * size + x) * 4
      data[p] = data[p + 1] = data[p + 2] = 255
      data[p + 3] = Math.round(solid * 255)
    }
  }
  const texture = new THREE.DataTexture(data, size, size)
  // Smooth when stretched or shrunk (a DataTexture is blocky unless told).
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
