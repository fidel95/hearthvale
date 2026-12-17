import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { Pass } from 'three/addons/postprocessing/Pass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js'
import { AmbientOcclusionPass } from './ambientOcclusion'
import { OutlinePass } from './outline'
import { TiltShift } from './tiltShift'
import { SHARP_ENOUGH } from './quality'

// "Post-processing": steps run on the finished picture of the town before it
// reaches the screen. Off unless one is wanted, as each costs a little every
// frame:
// - the soft shade where things meet (ambientOcclusion.ts), at the "best"
//   drawing quality (quality.ts);
// - the miniature look (tiltShift.ts), if it's switched on in Settings;
// - ink outlines round things (outline.ts), at every quality.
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
// picture and blend across them. (Not on sharp screens, drawn at 2 or more
// pixels per point: there, the stair-steps are too small to see.)

export interface PostOptions {
  occlusion: boolean
  outline: boolean
  tiltShift: boolean
}

export class PostEffects {
  readonly options: PostOptions
  private composer: EffectComposer
  // What draws the town: into its own picture (when a step needs its depths), or the composer's.
  private scenePass: ScenePass | RenderPass
  private scene: THREE.WebGLRenderTarget | null = null
  private occlusion: AmbientOcclusionPass | null = null
  private tiltShift: TiltShift | null = null
  private outline: OutlinePass | null = null
  private smaa: SMAAPass | null = null

  constructor(renderer: THREE.WebGLRenderer, options: PostOptions) {
    this.options = options
    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    // The depth is kept as a full 32-bit decimal number (FloatType). Left to
    // choose, iPhones and iPads store it with too few steps: the shade then
    // reads the flat ground as a staircase and draws stripes across the
    // land, the sea and the mountains.
    const depths = options.occlusion || options.outline
    if (depths) {
      // The town is drawn into a picture of its own, with its depths, which
      // no later step ever draws into (ScenePass, below). The steps after it
      // pass their pictures back and forth between the composer's two, which
      // need no depths. (A step that reads the depths while drawing into the
      // picture they belong to reads and writes one texture at once, and the
      // graphics card may answer with a black picture.)
      this.scene = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.FloatType), samples: 0 })
      this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false }))
      this.scenePass = new ScenePass(this.scene)
      this.composer.addPass(this.scenePass)
    } else {
      this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }))
      this.scenePass = new RenderPass(new THREE.Scene(), new THREE.Camera())
      this.composer.addPass(this.scenePass)
    }
    if (options.occlusion) {
      this.occlusion = new AmbientOcclusionPass()
      this.occlusion.source = this.scene
      this.composer.addPass(this.occlusion)
    }
    if (options.outline) {
      this.outline = new OutlinePass()
      this.outline.depth = this.scene!.depthTexture
      // (Straight from the town's picture, unless the shade comes first.)
      if (!this.occlusion) this.outline.source = this.scene
      this.composer.addPass(this.outline)
    }
    if (options.tiltShift) {
      this.tiltShift = new TiltShift()
      for (const pass of this.tiltShift.passes) this.composer.addPass(pass)
    }
    this.composer.addPass(new OutputPass())
    if (depths) {
      this.smaa = new SMAAPass()
      this.composer.addPass(this.smaa)
    }
  }

  // Match the screen: its size in CSS pixels, and how many real pixels per
  // point to draw the town at (scenePixelRatio, quality.ts: it may be fewer
  // than the screen has; the last step stretches the picture to fit).
  setSize(width: number, height: number, pixelRatio: number) {
    // Drawn this sharp, edges don't look jagged: no smoothing needed.
    if (this.smaa) this.smaa.enabled = pixelRatio < SHARP_ENOUGH
    this.scene?.setSize(Math.round(width * pixelRatio), Math.round(height * pixelRatio))
    this.outline?.setPixelRatio(pixelRatio)
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(width, height)
    this.tiltShift?.setSize(width, height)
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    this.scenePass.scene = scene
    this.scenePass.camera = camera
    if (this.occlusion) this.occlusion.camera = camera
    if (this.outline) this.outline.camera = camera
    this.composer.render()
  }

  // Free the off-screen pictures and shaders (when they're no longer wanted).
  dispose() {
    this.scene?.depthTexture?.dispose()
    this.scene?.dispose()
    // (The composer frees its own pictures, but not its steps': the shade,
    // the outlines, the miniature blur, the edge smoothing's lookup pictures
    // and the output step's shader. Each frees its own.)
    for (const pass of this.composer.passes) pass.dispose()
    this.composer.dispose()
  }
}

// Draws the town into its own picture (with its depths), and hands that
// picture on to the next step in place of the composer's. Its picture is
// never drawn into by any other step, so its depths can be read safely.
class ScenePass extends Pass {
  scene = new THREE.Scene()
  camera: THREE.Camera = new THREE.Camera()
  private target: THREE.WebGLRenderTarget

  constructor(target: THREE.WebGLRenderTarget) {
    super()
    this.target = target
    this.needsSwap = false
  }

  render(renderer: THREE.WebGLRenderer) {
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(this.scene, this.camera)
  }
}
