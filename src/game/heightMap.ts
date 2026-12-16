import * as THREE from 'three'

// A height map of a model: how high it stands at each spot of a grid laid
// over it, seen from straight above. Walking about uses it to find walls
// (WalkMode.ts), and the holiday lights to find the edge of a roof
// (HolidayLights.ts).
//
// How it's measured: the graphics card draws the model from straight above
// into a small hidden picture, one pixel per spot, painting each pixel with
// the height of the highest surface there. Then we read the picture back.
// The graphics card draws a whole model in a moment, where checking every
// spot against every triangle ourselves ("raycasting") took up to a second
// for a big model on a phone, freezing the game while it worked.
//
// Reading the picture back is done without waiting (an "async" read): the
// graphics card works through its queue of drawing at its own pace, and the
// picture arrives a frame or two later. A plain read would make the game
// stop and wait until the card had finished everything queued before it:
// a hitch every time. So measureHeights answers with a Promise.
//
// The height is painted as a color: the share of the way from the model's
// bottom to its top, 0 to 65535, in two color channels (red holds how many
// 256s, green the rest), since one channel only holds 0 to 255. Pixels
// nothing was drawn on stay see-through: nothing there.

export interface HeightMap {
  minX: number // where the grid starts, in the model's own coordinates
  minZ: number
  cell: number // how far apart the spots are
  across: number // spots along x
  down: number // spots along z
  heights: Float32Array // heights[v * across + u]: the top at spot (u, v), or NaN for nothing there
}

// The biggest picture drawn (pixels a side). A model bigger than this many
// spots across is measured with its spots further apart.
const MAX_SIZE = 160

// Paints each pixel with its height (see above). Instanced meshes (many
// copies of one shape) are placed by their own matrices too.
const heightMaterial = new THREE.ShaderMaterial({
  uniforms: { bottom: { value: 0 }, range: { value: 1 } },
  side: THREE.DoubleSide,
  vertexShader: `
    varying float vHeight;
    void main() {
      vec4 world = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        world = instanceMatrix * world;
      #endif
      world = modelMatrix * world;
      vHeight = world.y;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: `
    uniform float bottom;
    uniform float range;
    varying float vHeight;
    void main() {
      float share = clamp((vHeight - bottom) / range, 0.0, 1.0);
      float value = floor(share * 65535.0 + 0.5);
      gl_FragColor = vec4(floor(value / 256.0) / 255.0, mod(value, 256.0) / 255.0, 0.0, 1.0);
    }`,
})

// Measure a model's heights, on a grid with spots `cell` apart (or further,
// for a very big model). `object`'s parts are measured in its own
// coordinates: as if it stood unturned at the middle of the world. Parts
// that fly off (a rocket) or stand out over the sea (a jetty) are left out.
export async function measureHeights(renderer: THREE.WebGLRenderer, object: THREE.Object3D, cell: number): Promise<HeightMap | null> {
  // A copy of its parts, without its own place, turn and size.
  const copy = new THREE.Group()
  for (const child of object.children) copy.add(child.clone())
  copy.traverse((o) => {
    if (o.userData.flies || o.userData.offshore || !(o instanceof THREE.Mesh)) {
      if (!(o instanceof THREE.Group) && o !== copy) o.visible = false
    }
  })
  copy.updateMatrixWorld(true)
  const box = new THREE.Box3()
  copy.traverse((o) => o instanceof THREE.Mesh && o.visible && box.expandByObject(o))
  if (box.isEmpty()) return null

  const width = box.max.x - box.min.x
  const depth = box.max.z - box.min.z
  const spacing = Math.max(cell, Math.max(width, depth) / MAX_SIZE)
  const across = Math.max(1, Math.ceil(width / spacing))
  const down = Math.max(1, Math.ceil(depth / spacing))

  // A camera high above, looking straight down, with the top of the picture
  // toward -z (so the picture's rows run along z and its columns along x).
  const camera = new THREE.OrthographicCamera(0, across * spacing, 0, -down * spacing, 0, box.max.y - box.min.y + 2)
  camera.position.set(box.min.x, box.max.y + 1, box.min.z)
  camera.up.set(0, 0, -1)
  camera.lookAt(box.min.x, box.min.y, box.min.z)
  // (lookAt turns the camera to face down; with up as -z, the picture's
  // left edge is min x and its top edge min z, as set above.)
  camera.updateMatrixWorld()

  const scene = new THREE.Scene()
  scene.add(copy)
  scene.overrideMaterial = heightMaterial
  heightMaterial.uniforms.bottom.value = box.min.y
  heightMaterial.uniforms.range.value = Math.max(1e-4, box.max.y - box.min.y)

  const target = new THREE.WebGLRenderTarget(across, down, { depthBuffer: true })
  const pixels = new Uint8Array(across * down * 4)
  // Draw into the hidden picture, and put the renderer back as it was.
  const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.autoUpdate }
  renderer.shadowMap.autoUpdate = false // (this drawing needs no shadows)
  renderer.setRenderTarget(target)
  renderer.setClearColor(0x000000, 0)
  renderer.clear()
  renderer.render(scene, camera)
  renderer.setRenderTarget(before.target)
  renderer.setClearColor(before.color, before.alpha)
  renderer.shadowMap.autoUpdate = before.shadows
  scene.remove(copy)
  try {
    await renderer.readRenderTargetPixelsAsync(target, 0, 0, across, down, pixels)
  } catch {
    // (A browser that can't read without waiting: read it the plain way.)
    renderer.readRenderTargetPixels(target, 0, 0, across, down, pixels)
  } finally {
    target.dispose()
  }

  // Read the heights back. The picture's rows count up from its bottom
  // (the +z side); the grid's count from min z.
  const heights = new Float32Array(across * down)
  for (let row = 0; row < down; row++) {
    const v = down - 1 - row
    for (let u = 0; u < across; u++) {
      const p = (row * across + u) * 4
      heights[v * across + u] = pixels[p + 3] === 0 ? NaN : box.min.y + ((pixels[p] * 256 + pixels[p + 1]) / 65535) * (box.max.y - box.min.y)
    }
  }
  return { minX: box.min.x, minZ: box.min.z, cell: spacing, across, down, heights }
}

// Get the graphics card ready to measure, in the background. The first
// measurement needs its drawing program built ("compiled"), which can take
// the graphics card the better part of a second: done the moment you first
// walk up to a building, the game would freeze for it. So Game asks for it
// soon after the town opens, when nobody's waiting. (Two kinds: plain
// shapes, and many copies of one shape drawn at once, "instancing".)
export async function warmUpHeights(renderer: THREE.WebGLRenderer): Promise<void> {
  const scene = new THREE.Scene()
  const box = new THREE.BoxGeometry(0.1, 0.1, 0.1)
  scene.add(new THREE.Mesh(box, heightMaterial), new THREE.InstancedMesh(box, heightMaterial, 1))
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10)
  try {
    await renderer.compileAsync(scene, camera)
    // Then one real (tiny) measurement, to set up the hidden picture too.
    await measureHeights(renderer, scene, 0.05)
  } catch {
    // Not ready yet, or unsupported: it's built at the first real measurement instead.
  } finally {
    box.dispose()
  }
}
