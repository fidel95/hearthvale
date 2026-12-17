import * as THREE from 'three'
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js'

// Ink outlines: a thin dark line round buildings, trees, people and cars,
// so each shape stands out from what's behind it, like a drawn cartoon.
//
// How? Every pixel of the picture also has a depth: how far from the
// camera it is. Where one pixel is much farther away than its neighbor, an
// edge of something runs between them (a roof against the grass behind it).
// So each pixel looks at its four neighbors' depths; if one is clearly
// nearer, this pixel is just behind an edge, and it's darkened. The line
// takes the color of what it's drawn on (a darker green on grass, a darker
// blue against the sky), which looks softer than black.
//
// It's a step of the post-processing (postEffects.ts), at every drawing
// quality (quality.ts).

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const FRAGMENT = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform vec2 texel; // one pixel's size, as a fraction of the picture
  uniform float depthRange; // how many world units the depth's 0 to 1 covers
  varying vec2 vUv;
  void main() {
    vec4 color = texture2D(tDiffuse, vUv);
    float here = texture2D(tDepth, vUv).x;
    // How much nearer the nearest neighbor is (in world units).
    float nearer = 0.0;
    nearer = max(nearer, here - texture2D(tDepth, vUv + vec2(texel.x, 0.0)).x);
    nearer = max(nearer, here - texture2D(tDepth, vUv - vec2(texel.x, 0.0)).x);
    nearer = max(nearer, here - texture2D(tDepth, vUv + vec2(0.0, texel.y)).x);
    nearer = max(nearer, here - texture2D(tDepth, vUv - vec2(0.0, texel.y)).x);
    // A step of a tenth of a tile or more is an edge (the ground's own slope
    // from pixel to pixel is far less).
    float edge = smoothstep(0.05, 0.18, nearer * depthRange);
    gl_FragColor = vec4(color.rgb * (1.0 - edge * STRENGTH), color.a);
  }
`

// How dark the line is: 0.5 halves the color under it.
const STRENGTH = 0.62
// How far each pixel looks for its neighbors, in screen pixels (so the
// line is about as thick on a phone's sharp screen as on a laptop's).
const REACH = 2

export class OutlinePass extends Pass {
  camera: THREE.OrthographicCamera | THREE.PerspectiveCamera | THREE.Camera = new THREE.Camera()
  // The depth to read: the town's own picture's (postEffects.ts: each step
  // hands its picture on, but only the town's, drawn by the camera, has depths).
  depth: THREE.DepthTexture | null = null
  // The picture to outline, if not the one the composer hands on (the
  // town's own picture, when this step comes straight after it).
  source: THREE.WebGLRenderTarget | null = null
  private material: THREE.ShaderMaterial
  private quad: FullScreenQuad
  private pixelRatio = 1

  constructor() {
    super()
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      defines: { STRENGTH: STRENGTH.toFixed(2) },
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        texel: { value: new THREE.Vector2() },
        depthRange: { value: 1 },
      },
      depthTest: false,
      depthWrite: false,
    })
    this.quad = new FullScreenQuad(this.material)
  }

  setPixelRatio(ratio: number) {
    this.pixelRatio = ratio
  }

  setSize(width: number, height: number) {
    const reach = REACH * this.pixelRatio
    this.material.uniforms.texel.value.set(reach / width, reach / height)
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const camera = this.camera as THREE.OrthographicCamera
    this.material.uniforms.tDiffuse.value = (this.source ?? readBuffer).texture
    this.material.uniforms.tDepth.value = this.depth
    this.material.uniforms.depthRange.value = (camera.far ?? 1) - (camera.near ?? 0)
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer)
    this.quad.render(renderer)
  }

  dispose() {
    this.material.dispose()
    this.quad.dispose()
  }
}
