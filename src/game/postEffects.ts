import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js'
import { AmbientOcclusionPass } from './ambientOcclusion'
import { OutlinePass } from './outline'
import { TiltShift } from './tiltShift'

// "Post-processing": steps run on the finished picture of the town before it
// reaches the screen. Off unless one is wanted, as each costs a little every
// frame:
// - the soft shade where things meet (ambientOcclusion.ts), at the "best"
//   drawing quality (quality.ts);
// - the miniature look (tiltShift.ts), if it's switched on in Settings;
// - ink outlines round things (outline.ts), at the "best" and "high" qualities.
//
// The town is drawn into a picture off screen (a render target) instead of
// straight to the screen. It's in half-float colors (so bright and dark parts
// keep their detail until the end). Each step reads the last one's picture
// and draws the next (three.js's EffectComposer passes them along). Then
// OutputPass does what drawing straight to the screen would have: tone
// mapping and the screen's colors.
//
// Smooth edges: the screen gets them by working out 4 samples per pixel
// along edges ("multisampling"), and so does the off-screen picture for the
// miniature look. For the shade, the picture keeps each pixel's depth too,
// and multisampled depth turned out very slow to hand on (on a laptop's
// built-in graphics, it took longer than drawing the town). So there the
// picture is drawn without, and SMAA smooths the edges at the end instead:
// a few small steps that find the stair-steps along edges in the finished
// picture and blend across them.

export interface PostOptions {
  occlusion: boolean
  outline: boolean
  tiltShift: boolean
}

export class PostEffects {
  readonly options: PostOptions
  private composer: EffectComposer
  private renderPass: RenderPass
  private occlusion: AmbientOcclusionPass | null = null
  private tiltShift: TiltShift | null = null
  private outline: OutlinePass | null = null

  constructor(renderer: THREE.WebGLRenderer, options: PostOptions) {
    this.options = options
    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    // The depth is kept as a full 32-bit decimal number (FloatType). Left to
    // choose, iPhones and iPads store it with too few steps: the shade then
    // reads the flat ground as a staircase and draws stripes across the
    // land, the sea and the mountains.
    const depths = options.occlusion || options.outline
    const smoothing = depths ? { depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.FloatType), samples: 0 } : { samples: 4 }
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, ...smoothing })
    this.composer = new EffectComposer(renderer, target)
    // Which scene and camera it draws are set on every frame (your town, or a neighbor's).
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.Camera())
    this.composer.addPass(this.renderPass)
    if (options.occlusion) {
      this.occlusion = new AmbientOcclusionPass()
      this.composer.addPass(this.occlusion)
    }
    if (options.outline) {
      this.outline = new OutlinePass()
      // (The first picture's depths: only it has them. See outline.ts.)
      this.outline.depth = target.depthTexture
      this.composer.addPass(this.outline)
    }
    if (options.tiltShift) {
      this.tiltShift = new TiltShift()
      for (const pass of this.tiltShift.passes) this.composer.addPass(pass)
    }
    this.composer.addPass(new OutputPass())
    if (depths) this.composer.addPass(new SMAAPass())
  }

  // Match the screen: its size in CSS pixels, and how many real pixels each has.
  setSize(width: number, height: number, pixelRatio: number) {
    this.outline?.setPixelRatio(pixelRatio)
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(width, height)
    this.tiltShift?.setSize(width, height)
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    this.renderPass.scene = scene
    this.renderPass.camera = camera
    if (this.occlusion) this.occlusion.camera = camera
    if (this.outline) this.outline.camera = camera
    this.composer.render()
  }

  // Free the off-screen pictures and shaders (when they're no longer wanted).
  dispose() {
    this.composer.renderTarget1.depthTexture?.dispose()
    this.composer.renderTarget2.depthTexture?.dispose()
    this.composer.dispose()
    this.occlusion?.dispose()
    this.outline?.dispose()
    this.tiltShift?.dispose()
  }
}
