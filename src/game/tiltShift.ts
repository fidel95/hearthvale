import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { HorizontalTiltShiftShader } from 'three/addons/shaders/HorizontalTiltShiftShader.js'
import { VerticalTiltShiftShader } from 'three/addons/shaders/VerticalTiltShiftShader.js'

// The "miniature" look, for anyone who switches it on in Settings (it's off
// unless they do): the top and bottom of the screen softly blurred, with a
// sharp band across the middle. A camera does that when a photographer tilts
// its lens ("tilt-shift"), and our eyes read it as a close-up of something
// tiny, so the town looks like a model village on a table.
//
// It's "post-processing" (postEffects.ts): the town is first drawn into a
// picture off screen (a render target), then that picture is blurred by
// small shaders, one blurring sideways and one up and down (two thin passes
// are much cheaper than one round blur), more the further a pixel is from
// the middle line. Each pass averages 9 samples; spread far apart, they'd
// show as a dotted pattern, so it blurs twice, gently: two gentle blurs make
// one smooth, stronger one. A few extra steps every frame, so it costs a
// little battery; that's why it's a choice.

// How strong each blur is: the gap between its samples at the very top and
// bottom of the screen, in screen pixels (twice this, times |0.5 - height|).
const BLUR = 4.5
// How many times it blurs (each time sideways, then up and down).
const ROUNDS = 2

// The blur's steps, for postEffects.ts to run after drawing the town.
export class TiltShift {
  readonly passes: ShaderPass[] = []
  private horizontal: ShaderPass[] = []
  private vertical: ShaderPass[] = []

  constructor() {
    for (let i = 0; i < ROUNDS; i++) {
      const sideways = new ShaderPass(HorizontalTiltShiftShader)
      const upDown = new ShaderPass(VerticalTiltShiftShader)
      // The sharp line across the middle of the screen, where the camera looks.
      sideways.uniforms.r.value = 0.5
      upDown.uniforms.r.value = 0.5
      this.horizontal.push(sideways)
      this.vertical.push(upDown)
      this.passes.push(sideways, upDown)
    }
  }

  // Match the screen's size, in CSS pixels.
  setSize(width: number, height: number) {
    // The shaders measure in fractions of the screen (0 to 1 across).
    for (const pass of this.horizontal) pass.uniforms.h.value = BLUR / width
    for (const pass of this.vertical) pass.uniforms.v.value = BLUR / height
  }

  dispose() {
    for (const pass of this.passes) pass.dispose()
  }
}
