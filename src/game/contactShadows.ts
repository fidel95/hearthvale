import * as THREE from 'three'
import type { PlacedBuilding } from './City'
import { isDrawn, isPlot } from './buildings'

// Soft "contact shadows": a gentle darkening of the ground right round the
// foot of each building, as if the walls kept a little of the daylight off
// it. The sun's shadows fall off to one side; this is the soft shade where a
// building meets the ground, which makes it look as if it stands on the grass
// instead of hovering over it. It also grounds the buildings when the sun's
// shadows are switched off to save battery.
//
// All of them are one InstancedMesh: one flat square drawn once per building
// (stretched to fit round the model), which costs about as much as drawing one.

// A hair above the town's grass (y 0.005), and below the roads (0.015 and up)
// and the thin bases most models stand on: so it shades the grass round a
// building, and the base and the roads hide it where they cover it.
const Y = 0.0058
// How far the shade reaches out from the model, in tiles, on each side.
const REACH = 0.3
// Where the shade is darkest: just inside the model's outline, so the darkest
// part is hidden under the walls and what shows is the fade out from them.
const INSET = 0.05
// How dark it is at its darkest (0: not at all, 1: black).
const DARKNESS = 0.3

// The shade is worked out by the graphics card for every pixel, from how far
// that pixel is from the model's outline, in tiles: so it's the same soft
// band round a small cottage and a big factory. (A stretched picture would
// stretch its soft edge too.) Each copy's size is read from its matrix: the
// square is stretched to the model's size plus REACH on each side.
const VERTEX = /* glsl */ `
  varying vec2 vLocal; // where this point is, in tiles from the model's middle
  varying vec2 vHalf;  // half the darkest part's size, in tiles
  #include <fog_pars_vertex>
  void main() {
    vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
    vLocal = position.xz * size;
    vHalf = size * 0.5 - ${(REACH + INSET).toFixed(2)};
    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`
const FRAGMENT = /* glsl */ `
  uniform float darkness;
  varying vec2 vLocal;
  varying vec2 vHalf;
  #include <fog_pars_fragment>
  void main() {
    // How far outside the darkest part: 0 inside it, fading out to the edge.
    float outside = length(max(abs(vLocal) - vHalf, 0.0));
    float fade = 1.0 - smoothstep(0.0, ${(REACH + INSET).toFixed(2)}, outside);
    float alpha = darkness * fade * fade;
    // Fading into the haze far away, like everything else (three.js's own fog
    // would tint it the haze's color instead, leaving light patches).
    #ifdef USE_FOG
      alpha *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
  }`

// The ground a model covers, seen from above: its middle (x, z) and size
// (w along x, d along z), in world units.
export interface Base {
  x: number
  z: number
  w: number
  d: number
}

// What gets a contact shadow: things that stand up off the ground. Not roads,
// rails, paths, hedges and flower beds (drawn flat along the ground), farm
// plots, or decorations like parks (flat, with their own trees).
export function castsContactShadow(b: PlacedBuilding): boolean {
  return !isDrawn(b.type) && !isPlot(b.type) && b.type.category !== 'decoration'
}

export class ContactShadows {
  private mesh: THREE.InstancedMesh
  private material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), darkness: { value: DARKNESS } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    fog: true,
  })
  private geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  private scene: THREE.Scene

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.mesh = this.make(0)
  }

  // Redraw them round these models (called when buildings come, go or move).
  rebuild(bases: Base[]) {
    // An InstancedMesh can't grow, so a bigger town needs a new one.
    if (bases.length > this.mesh.instanceMatrix.count) {
      this.mesh.removeFromParent()
      this.mesh.dispose()
      this.mesh = this.make(Math.ceil(bases.length * 1.5))
    }
    const matrix = new THREE.Matrix4()
    bases.forEach((base, i) => {
      matrix.makeScale(base.w + REACH * 2, 1, base.d + REACH * 2).setPosition(base.x, Y, base.z)
      this.mesh.setMatrixAt(i, matrix)
    })
    this.mesh.count = bases.length
    this.mesh.instanceMatrix.needsUpdate = true
  }

  private make(capacity: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, Math.max(1, capacity))
    mesh.count = 0
    // Drawn after the other see-through layers on the ground (like the soft
    // edge of the town's grass), so they don't paint over it.
    mesh.renderOrder = 1
    // Its bounding sphere would be worked out from the first instances only;
    // with none, three.js could wrongly decide it's off screen.
    mesh.frustumCulled = false
    this.scene.add(mesh)
    return mesh
  }
}
