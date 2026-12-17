import * as THREE from 'three'

// Painted-on surface detail for the bought-in building models.
//
// The Kenney houses, shops and factories are smooth boxes painted in flat
// colors: from the town's camera they read as plain cardboard. Real walls have
// texture: wooden boards on a house, rows of bricks on a shop, shingles on a
// roof, and a little dirt splashed up near the ground. Modelling all that
// would cost thousands of extra triangles; instead the shader (the tiny
// program the graphics card runs for every pixel) draws it, as thin darker
// lines worked out from where each pixel is in the world:
//   - boards: a thin dark line every so often up the wall (homes),
//   - bricks: rows of mortar, each row's joints shifted by half a brick,
//     and every brick a touch lighter or darker than its neighbours (shops),
//   - shingles on every sloping roof, in staggered rows,
//   - and every wall a little darker near the ground.
// Windows are left clear: they're the parts that light up at night, so the
// same night-light map (windowGlow.ts) tells us where they are.

export type WallStyle = 'boards' | 'bricks' | 'plain'

// Which style a model gets, from where its file is.
export function wallStyleOf(url: string | undefined): WallStyle | null {
  if (!url) return null
  if (url.includes('/models/suburban/')) return 'boards'
  if (url.includes('/models/commercial/')) return 'bricks'
  if (url.includes('/models/industrial/')) return 'plain'
  return null
}

const STYLE_NUMBER: Record<WallStyle, number> = { boards: 0, bricks: 1, plain: 2 }

// Vertex shader: the point's place in the world and which way it faces there.
export const DETAIL_VERTEX = /* glsl */ `
  vDetailPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vDetailN = normalize(mat3(modelMatrix) * objectNormal);
`

// Fragment shader: how much darker each pixel is made (detail: 1 = unchanged).
export const DETAIL_FRAGMENT = /* glsl */ `
  {
    vec3 n = normalize(vDetailN);
    float y = vDetailPos.y;
    // Windows (where the night-light map is white) stay clear.
    float isWindow = 0.0;
    #ifdef USE_EMISSIVEMAP
      isWindow = step(0.5, texture2D(emissiveMap, vEmissiveMapUv).r);
    #endif
    // Upright walls, and sloping roofs (not flat tops, not walls).
    float wall = 1.0 - smoothstep(0.2, 0.35, abs(n.y));
    float roof = smoothstep(0.35, 0.5, n.y) * (1.0 - smoothstep(0.93, 0.97, n.y));
    // The distance along the wall: x on walls facing along z, z on the others.
    float along = abs(n.x) > abs(n.z) ? vDetailPos.z : vDetailPos.x;
    float detail = 1.0;
    #if DETAIL_STYLE == 0
      // Boards: a soft dark line at the bottom edge of each board.
      float board = fract(y * 11.0);
      detail -= wall * (1.0 - smoothstep(0.0, 0.16, board)) * 0.17;
    #elif DETAIL_STYLE == 1
      // Bricks: mortar lines between rows, joints shifted every other row,
      // and each brick its own shade.
      float row = y * 16.0;
      float shift = 0.5 * mod(floor(row), 2.0);
      float mortar = max(1.0 - smoothstep(0.0, 0.16, fract(row)), 1.0 - smoothstep(0.0, 0.07, fract(along * 8.0 + shift)));
      float brick = fract(sin(dot(floor(vec2(along * 8.0 + shift, row)), vec2(12.9898, 78.233))) * 43758.5453);
      detail -= wall * (mortar * 0.1 + (brick - 0.5) * 0.07);
    #endif
    // Shingles: rows up the roof, each row's tabs shifted by half.
    float shingleRow = y * 14.0;
    float tab = fract(along * 7.0 + 0.5 * mod(floor(shingleRow), 2.0));
    detail -= roof * ((1.0 - smoothstep(0.0, 0.22, fract(shingleRow))) * 0.22 + (1.0 - smoothstep(0.0, 0.07, tab)) * 0.12);
    // A little darker near the ground, as real walls get.
    detail *= mix(1.0, mix(0.84, 1.0, smoothstep(0.0, 0.45, y)), wall);
    diffuseColor.rgb *= mix(detail, 1.0, isWindow);
  }
`

// The materials already given detail (kept here, not as a mark on the
// material: copying a material copies marks, not its shader change).
const detailed = new WeakSet<THREE.Material>()

export function hasSurfaceDetail(material: THREE.Material) {
  return detailed.has(material)
}

// Give one material its walls' and roof's detail.
export function addSurfaceDetail(material: THREE.Material, style: WallStyle) {
  if (!(material instanceof THREE.MeshStandardMaterial) || !material.map || detailed.has(material)) return
  detailed.add(material)
  const before = material.onBeforeCompile
  const beforeKey = material.customProgramCacheKey
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDetailPos;\nvarying vec3 vDetailN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + DETAIL_VERTEX)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#define DETAIL_STYLE ${STYLE_NUMBER[style]}\nvarying vec3 vDetailPos;\nvarying vec3 vDetailN;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + DETAIL_FRAGMENT)
  }
  material.customProgramCacheKey = () => beforeKey.call(material) + '|detail-' + style
  material.needsUpdate = true
}

// Give a whole building its detail (every material in it).
export function detailBuilding(object: THREE.Object3D, style: WallStyle) {
  object.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) addSurfaceDetail(m, style)
  })
}
