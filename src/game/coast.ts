import * as THREE from 'three'
import { GRID_SIZE } from './grid'
import { shoreZ } from './terrain'

// The coast as it's drawn: the sea, the beach, and the foam where the waves
// meet the sand. All three follow the smooth shoreline (shoreZ in terrain.ts)
// instead of the tiles' staircase. LandView puts them in the scene and keeps
// the waves moving.

const HALF = GRID_SIZE / 2
// How far the sea, its beach and its foam reach past the world's sides and
// south edge, so they fade into the haze: as far as the countryside does
// (LandView's sheet past the edge), or the sea would stop in a straight line
// when the view is zoomed out.
const BEYOND = 90
// The sea's resting height: a little above the ground (y = 0), so it covers the
// land under it. Boats, swimmers and the port are made to sit at this height.
export const SEA_LEVEL = 0.06
// How high the waves rise and fall. ShipView's boats ride the same swell.
const SWELL = 0.03

// Water colors by distance from the shore, in tiles: turquoise over the sand
// in the shallows, deepening to dark blue out at sea.
const DEPTHS: [number, THREE.Color][] = (
  [
    [0, '#74dbd2'],
    [1.2, '#46c1dc'],
    [3.5, '#2fa3e0'],
    [9, '#2489d2'],
    [20, '#1d72bd'],
  ] as const
).map(([d, c]) => [d, new THREE.Color(c)])

// The water's color this far from the shore: a blend of the two nearest DEPTHS.
function depthColor(d: number): THREE.Color {
  for (let i = 1; i < DEPTHS.length; i++) {
    const [d1, c1] = DEPTHS[i]
    if (d <= d1) {
      const [d0, c0] = DEPTHS[i - 1]
      return new THREE.Color().lerpColors(c0, c1, Math.max(0, (d - d0) / (d1 - d0)))
    }
  }
  return DEPTHS[DEPTHS.length - 1][1].clone()
}

// A gentle, repeatable unevenness (0 to 1), so open water isn't one flat color.
function ripple(x: number, z: number): number {
  return 0.5 + 0.25 * Math.sin(x * 0.31 + z * 0.17) + 0.25 * Math.sin(x * -0.13 + z * 0.29 + 2)
}

// A mesh from a grid of points: `columns` columns of `rows` points each, in
// order (all of the first column, then the next), joined into triangles.
function gridGeometry(positions: number[], columns: number, rows: number): THREE.BufferGeometry {
  const indices: number[] = []
  for (let i = 0; i + 1 < columns; i++) {
    for (let j = 0; j + 1 < rows; j++) {
      const a = i * rows + j // this point
      const b = a + rows // the same row, next column
      indices.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  return geometry
}

// ---- The sea

// How far out from the shore (in tiles) each row of the sea's points lies:
// close together by the shore, where the color changes fastest; a tile apart
// out to sea, so the waves show as facets; wider far out, in the haze.
function seaRows(): number[] {
  const rows = [0, 0.3, 0.7, 1.2, 1.8]
  for (let d = 2.6; d < 30; d++) rows.push(d)
  for (let d = 30; d <= 82; d += 2) rows.push(d)
  return rows
}

// The time the waves are drawn at, shared by the sea and the foam (LandView
// sets it every frame). An object, so the shaders all see the same value.
export type WaveClock = { value: number }

// The sea: a sheet of points from the shoreline out past the world's edge,
// colored by depth. The waves are moved by the graphics card, in the shader:
// a few extra lines added to three.js's own (onBeforeCompile), so no work is
// done per point on the main thread each frame. `tint` (shared, like the
// foam's) deepens its colors at night, when bright turquoise would look lit up.
export function createSea(clock: WaveClock, tint = new THREE.Color('#ffffff')): THREE.Mesh {
  const rows = seaRows()
  const positions: number[] = []
  const colors: number[] = []
  let columns = 0
  for (let x = -BEYOND; x <= GRID_SIZE + BEYOND; x += 0.5) {
    const shore = shoreZ(x)
    for (const d of rows) {
      const wx = x - HALF
      const wz = shore + d - HALF
      positions.push(wx, SEA_LEVEL, wz)
      colors.push(...depthColor(d).multiplyScalar(0.96 + 0.08 * ripple(wx, wz)).toArray())
    }
    columns++
  }
  const geometry = gridGeometry(positions, columns, rows.length)
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  // flatShading: each triangle is lit as one flat face, so the waves show as facets.
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1, flatShading: true })
  // The material's color multiplies the points' colors: shared with LandView,
  // so changing that one color tints the whole sea.
  material.color = tint
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = clock
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSea;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vSea = position.xz;
          // A slow swell rolling across the sea (ShipView's boats ride the same one).
          transformed.y += ${SWELL.toFixed(3)} * sin(uTime * 1.2 + position.x * 0.6 + position.z * 0.4);`,
        )
    // The water's surface, drawn per pixel: long soft bands of lighter water
    // drifting across it, and small glints that wink on and off where the
    // light catches a ripple. Both are scaled by the tint (material.color,
    // "diffuse" in the shader), so at night they dim with the rest of the sea.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec2 vSea;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 p = vSea;
        float bands = 0.5 + 0.5 * sin(p.x * 0.9 - p.y * 1.4 + uTime * 0.6 + sin(p.y * 0.7 + uTime * 0.4) * 2.0);
        float wink = sin(p.x * 5.3 + uTime * 1.7) * sin(p.y * 4.6 - uTime * 1.3) * sin((p.x + p.y) * 3.1 + uTime * 0.9);
        float glint = smoothstep(0.86, 0.98, wink);
        diffuseColor.rgb += diffuse * (bands * bands * 0.05 + glint * 0.4);`,
      )
  }
  return new THREE.Mesh(geometry, material)
}

// ---- The beach

// Across the beach, from inland (negative, in tiles from the water's edge) to
// a little under the water (so no gap shows when the waves dip).
const BEACH_ROWS = [-1.9, -1.5, -0.9, -0.45, -0.15, 0.1, 0.35]
const SAND = { dry: new THREE.Color('#f6e3a4'), wet: new THREE.Color('#d5bd86') }

// A band of sand along the shore: dry and pale up the beach, darker where the
// waves wet it, and fading softly into the grass at the top.
export function createBeach(): THREE.Mesh {
  const positions: number[] = []
  const colors: number[] = []
  let columns = 0
  for (let x = -BEYOND; x <= GRID_SIZE + BEYOND; x += 0.25) {
    const shore = shoreZ(x)
    for (const d of BEACH_ROWS) {
      positions.push(x - HALF, 0.012, shore + d - HALF)
      const wet = THREE.MathUtils.smoothstep(d, -0.9, -0.15)
      const fade = THREE.MathUtils.smoothstep(d, -1.9, -1.5)
      colors.push(...new THREE.Color().lerpColors(SAND.dry, SAND.wet, wet).toArray(), fade)
    }
    columns++
  }
  const geometry = gridGeometry(positions, columns, BEACH_ROWS.length)
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  geometry.computeVertexNormals()
  // See-through only at its top edge (vertex alpha); it still hides what's under it.
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true }))
  mesh.receiveShadow = true
  return mesh
}

// ---- The foam

// From up the beach (negative) to out on the water, in tiles from the edge.
const FOAM_FROM = -0.3
const FOAM_TO = 0.55

// Foam where the waves meet the sand: a white band that runs up the beach and
// slides back with the swell, a little out of step along the shore, with a
// lacy edge. Drawn with a small shader of its own (it's just white with a
// changing see-through-ness), with the haze (fog) like everything else.
// It isn't lit, so `tint` (shared: change it and the foam changes) dims it at
// night, or it would glow white in the dark.
export function createFoam(clock: WaveClock, tint = new THREE.Color('#ffffff')): THREE.Mesh {
  const positions: number[] = []
  const across: number[] = []
  let columns = 0
  for (let x = -BEYOND; x <= GRID_SIZE + BEYOND; x += 0.25) {
    const shore = shoreZ(x)
    for (const d of [FOAM_FROM, -0.1, 0.1, 0.3, FOAM_TO]) {
      positions.push(x - HALF, SEA_LEVEL + SWELL + 0.004, shore + d - HALF)
      across.push(d)
    }
    columns++
  }
  const geometry = gridGeometry(positions, columns, 5)
  geometry.setAttribute('across', new THREE.Float32BufferAttribute(across, 1))
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: clock, uColor: { value: tint } },
    vertexShader: /* glsl */ `
      attribute float across;
      varying float vAcross; // tiles from the water's edge (negative: up the sand)
      varying float vAlong;  // where along the shore
      #include <fog_pars_vertex>
      void main() {
        vAcross = across;
        vAlong = position.x;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying float vAcross;
      varying float vAlong;
      #include <fog_pars_fragment>
      void main() {
        // How far up the sand the wash reaches now: in and out with the swell.
        float swell = 0.5 + 0.5 * sin(uTime * 1.2 + vAlong * 0.6 + 1.3);
        float reach = mix(-0.04, -0.26, swell);
        // Solid behind the wash's edge, thinning out over the water.
        float foam = smoothstep(reach - 0.03, reach + 0.05, vAcross) * (1.0 - smoothstep(0.05, 0.5, vAcross));
        // A lacy, uneven band, drifting slowly.
        float lace = 0.72 + 0.28 * sin(vAlong * 7.3 + uTime * 0.5) * sin(vAlong * 2.9 - uTime * 0.3 + vAcross * 6.0);
        // And a brighter line right at the wash's edge.
        float line = 1.0 - smoothstep(0.0, 0.05, abs(vAcross - reach - 0.02));
        float alpha = clamp(foam * lace * 0.75 + line * 0.35, 0.0, 0.9);
        gl_FragColor = vec4(uColor, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    fog: true,
  })
  return new THREE.Mesh(geometry, material)
}
