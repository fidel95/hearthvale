import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { HorizontalTiltShiftShader } from 'three/addons/shaders/HorizontalTiltShiftShader.js'
import { VerticalTiltShiftShader } from 'three/addons/shaders/VerticalTiltShiftShader.js'

// The "miniature" look, for anyone who switches it on in Settings (it's off
// unless they do): the top and bottom of the screen softly blurred, with a
// sharp band across the middle. A camera does that when a photographer tilts
// its lens ("tilt-shift"), and our eyes read it as a close-up of something
// tiny, so the town looks like a model village on a table.
//
// It's "post-processing": the town is first drawn into a picture off screen
// (a render target), then that picture is blurred by small shaders, one
// blurring sideways and one up and down (two thin passes are much cheaper
// than one round blur), more the further a pixel is from the middle line.
// Each pass averages 9 samples; spread far apart, they'd show as a dotted
// pattern, so it blurs twice, gently: two gentle blurs make one smooth,
// stronger one. Last, OutputPass does what drawing straight to the screen
// would have: tone mapping and the screen's colors. A few extra steps every
// frame, so it costs a little battery; that's why it's a choice.

// How strong each blur is: the gap between its samples at the very top and
// bottom of the screen, in screen pixels (twice this, times |0.5 - height|).
const BLUR = 4.5
// How many times it blurs (each time sideways, then up and down).
const ROUNDS = 2

export class TiltShift {
  private composer: EffectComposer
  private renderPass: RenderPass
  private horizontal: ShaderPass[] = []
  private vertical: ShaderPass[] = []

  constructor(renderer: THREE.WebGLRenderer) {
    // The off-screen picture: half-float colors (so bright and dark parts keep
    // their detail until tone mapping), smoothed edges like the screen gets
    // (4 samples per pixel), and sized to the screen.
    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(renderer, target)
    // Which scene and camera it draws are set on every frame (your town, or a neighbor's).
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.Camera())
    this.composer.addPass(this.renderPass)
    for (let i = 0; i < ROUNDS; i++) {
      const sideways = new ShaderPass(HorizontalTiltShiftShader)
      const upDown = new ShaderPass(VerticalTiltShiftShader)
      // The sharp line across the middle of the screen, where the camera looks.
      sideways.uniforms.r.value = 0.5
      upDown.uniforms.r.value = 0.5
      this.horizontal.push(sideways)
      this.vertical.push(upDown)
      this.composer.addPass(sideways)
      this.composer.addPass(upDown)
    }
    this.composer.addPass(new OutputPass())
  }

  // Match the screen: its size in CSS pixels, and how many real pixels each has.
  setSize(width: number, height: number, pixelRatio: number) {
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(width, height)
    // The shaders measure in fractions of the screen (0 to 1 across).
    for (const pass of this.horizontal) pass.uniforms.h.value = BLUR / width
    for (const pass of this.vertical) pass.uniforms.v.value = BLUR / height
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    this.renderPass.scene = scene
    this.renderPass.camera = camera
    this.composer.render()
  }

  // Free the off-screen pictures and shaders (when it's switched off).
  dispose() {
    this.composer.dispose()
    for (const pass of [...this.horizontal, ...this.vertical]) pass.dispose()
  }
}
