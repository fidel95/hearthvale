import * as THREE from 'three'
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js'

// Soft shade where things meet, worked out from the picture on screen every
// frame ("screen-space ambient occlusion", SSAO), at the "best" drawing
// quality only (quality.ts).
//
// Each model already has shade baked into its own corners (occlusion.ts),
// but that can't know what stands next to it: a tree beside a wall, a car on
// the road, two buildings side by side, a person on the sidewalk. This
// works that out from the frame itself.
//
// While the town is drawn, the graphics card also keeps how far away each
// pixel is (its "depth"). From the depths round a pixel we can rebuild where
// it is in the world and which way its surface faces. Then, for a handful of
// points scattered just above that surface, we ask: is something on screen
// in front of this point? Each one that's hidden counts as light that can't
// reach the pixel. The share hidden is how much to darken it.
//
// Three steps, each drawing one rectangle that covers the screen, with a
// small program (a "shader") run for every pixel:
// 1. The shade, at half the screen's size (a quarter of the pixels, so a
//    quarter of the work), each pixel using a slightly different turn of its
//    points (from a small 4 × 4 pattern) so they cover more directions.
// 2. A blur over each 4 × 4 block, which evens out that pattern, but not
//    across an edge where the depth jumps (it'd smudge shade onto the sky or
//    a roof onto the street below).
// 3. The picture, darkened by the shade.

// How many points each pixel tests.
const SAMPLES = 12
// How far the points reach from the surface, in world units (a tile is 1).
const RADIUS = 0.3
// How dark full shade is (0: none, 1: black).
const STRENGTH = 0.85
// The shade is raised to this power: a little shade stays light, while deep
// corners get properly dark.
const POWER = 1.6
// A point needs to be this far behind what's on screen to count as hidden,
// so a flat surface doesn't shade itself through rounding errors.
const BIAS = 0.025

// Random numbers that come out the same every time (so the pattern doesn't change).
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

// The points, in a half ball pointing out of the surface (z), more of them
// close to the middle (near things shade more than far ones). None lie
// almost flat along the surface: there, the smallest bump would hide them.
function kernel(): THREE.Vector3[] {
  const random = seeded(7)
  return Array.from({ length: SAMPLES }, (_, i) => {
    const point = new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 0.75 + 0.25).normalize()
    const share = i / SAMPLES
    return point.multiplyScalar(random() * 0.5 + 0.5).multiplyScalar(0.1 + 0.9 * share * share)
  })
}

// The 4 × 4 pattern of turns: a direction along the surface for each pixel.
function noise(): THREE.DataTexture {
  const random = seeded(11)
  const data = new Uint8Array(4 * 4 * 4)
  for (let i = 0; i < 16; i++) {
    const angle = random() * Math.PI * 2
    data[i * 4] = Math.round((Math.cos(angle) * 0.5 + 0.5) * 255)
    data[i * 4 + 1] = Math.round((Math.sin(angle) * 0.5 + 0.5) * 255)
    data[i * 4 + 3] = 255
  }
  const texture = new THREE.DataTexture(data, 4, 4)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.needsUpdate = true
  return texture
}

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// Shared by the first two steps: where a pixel is, from its depth. (The
// camera's "inverse projection" undoes what the camera did to put it on screen.)
const POSITION = /* glsl */ `
  uniform highp sampler2D tDepth;
  uniform mat4 cameraInverseProjectionMatrix;
  float depthAt(vec2 uv) { return texture2D(tDepth, uv).x; }
  vec3 viewPosition(vec2 uv, float depth) {
    vec4 view = cameraInverseProjectionMatrix * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
    return view.xyz / view.w;
  }
`

const SHADE = /* glsl */ `
  #define SAMPLES ${SAMPLES}
  #define POWER ${POWER.toFixed(2)}
  ${POSITION}
  uniform sampler2D tNoise;
  uniform vec3 kernel[SAMPLES];
  uniform mat4 cameraProjectionMatrix;
  uniform vec2 depthTexel; // one pixel of the depth picture, as a share of it
  uniform float radius;
  uniform float bias;
  varying vec2 vUv;

  void main() {
    float depth = depthAt(vUv);
    // Nothing drawn here (the sky): no shade.
    if (depth >= 1.0) { gl_FragColor = vec4(1.0); return; }
    vec3 p = viewPosition(vUv, depth);
    // Which way the surface faces: from the pixels either side and above and
    // below, taking the nearer one each way (at an edge, the far one belongs
    // to something else).
    vec3 left = viewPosition(vUv - vec2(depthTexel.x, 0.0), depthAt(vUv - vec2(depthTexel.x, 0.0)));
    vec3 right = viewPosition(vUv + vec2(depthTexel.x, 0.0), depthAt(vUv + vec2(depthTexel.x, 0.0)));
    vec3 down = viewPosition(vUv - vec2(0.0, depthTexel.y), depthAt(vUv - vec2(0.0, depthTexel.y)));
    vec3 up = viewPosition(vUv + vec2(0.0, depthTexel.y), depthAt(vUv + vec2(0.0, depthTexel.y)));
    vec3 across = abs(right.z - p.z) < abs(p.z - left.z) ? right - p : p - left;
    vec3 along = abs(up.z - p.z) < abs(p.z - down.z) ? up - p : p - down;
    vec3 normal = normalize(cross(across, along));
    // Turn the points about the normal by this pixel's turn in the pattern.
    vec3 turn = vec3(texture2D(tNoise, gl_FragCoord.xy / 4.0).xy * 2.0 - 1.0, 0.0);
    vec3 tangent = normalize(turn - normal * dot(turn, normal));
    mat3 toView = mat3(tangent, cross(normal, tangent), normal);
    float hidden = 0.0;
    for (int i = 0; i < SAMPLES; i++) {
      vec3 point = p + toView * kernel[i] * radius;
      // Where that point is on screen, and how near the thing drawn there is.
      vec4 clip = cameraProjectionMatrix * vec4(point, 1.0);
      vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
      float sceneZ = viewPosition(uv, depthAt(uv)).z;
      // In front of the point: it's hidden. (Unless it's far in front, like a
      // roof high over the street: that doesn't shade the street below.)
      float near = smoothstep(0.0, 1.0, radius / abs(p.z - sceneZ));
      hidden += (sceneZ >= point.z + bias ? 1.0 : 0.0) * near;
    }
    gl_FragColor = vec4(vec3(pow(1.0 - hidden / float(SAMPLES), POWER)), 1.0);
  }
`

const BLUR = /* glsl */ `
  ${POSITION}
  uniform sampler2D tShade;
  uniform vec2 shadeTexel; // one pixel of the shade picture, as a share of it
  uniform float radius;
  varying vec2 vUv;

  void main() {
    float z = viewPosition(vUv, depthAt(vUv)).z;
    float sum = 0.0;
    float weight = 0.0;
    for (int x = -2; x < 2; x++) {
      for (int y = -2; y < 2; y++) {
        vec2 uv = vUv + vec2(float(x), float(y)) * shadeTexel;
        // Less say for pixels much nearer or farther than this one.
        float w = 1.0 / (1.0 + abs(viewPosition(uv, depthAt(uv)).z - z) * 8.0 / radius);
        sum += texture2D(tShade, uv).r * w;
        weight += w;
      }
    }
    gl_FragColor = vec4(vec3(sum / weight), 1.0);
  }
`

const DARKEN = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tShade;
  uniform float strength;
  varying vec2 vUv;
  void main() {
    vec4 color = texture2D(tDiffuse, vUv);
    gl_FragColor = vec4(color.rgb * mix(1.0, texture2D(tShade, vUv).r, strength), color.a);
  }
`

// One step of the post-processing (see postEffects.ts). It needs the depth
// of the picture it's given: the render target must have a depthTexture.
export class AmbientOcclusionPass extends Pass {
  camera: THREE.Camera = new THREE.Camera()
  private shade: THREE.ShaderMaterial
  private blur: THREE.ShaderMaterial
  private darken: THREE.ShaderMaterial
  private quad: FullScreenQuad
  private shaded: THREE.WebGLRenderTarget
  private blurred: THREE.WebGLRenderTarget

  constructor() {
    super()
    const noiseTexture = noise()
    this.shade = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: SHADE,
      uniforms: {
        tDepth: { value: null },
        tNoise: { value: noiseTexture },
        kernel: { value: kernel() },
        cameraProjectionMatrix: { value: new THREE.Matrix4() },
        cameraInverseProjectionMatrix: { value: new THREE.Matrix4() },
        depthTexel: { value: new THREE.Vector2() },
        radius: { value: RADIUS },
        bias: { value: BIAS },
      },
    })
    this.blur = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: BLUR,
      uniforms: {
        tDepth: { value: null },
        tShade: { value: null },
        cameraInverseProjectionMatrix: { value: new THREE.Matrix4() },
        shadeTexel: { value: new THREE.Vector2() },
        radius: { value: RADIUS },
      },
    })
    this.darken = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: DARKEN,
      uniforms: { tDiffuse: { value: null }, tShade: { value: null }, strength: { value: STRENGTH } },
    })
    this.quad = new FullScreenQuad()
    // The half-size pictures: the shade (sharp pixels, for the blur to read
    // exactly) and the blurred shade (smoothly stretched back up to full size).
    this.shaded = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false })
    this.blurred = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  }

  setSize(width: number, height: number) {
    const w = Math.max(1, Math.ceil(width / 2))
    const h = Math.max(1, Math.ceil(height / 2))
    this.shaded.setSize(w, h)
    this.blurred.setSize(w, h)
    this.shade.uniforms.depthTexel.value.set(1 / width, 1 / height)
    this.blur.uniforms.shadeTexel.value.set(1 / w, 1 / h)
  }

  // The picture to shade, if not the one the composer hands on (the town's
  // own picture, with its depths: postEffects.ts).
  source: THREE.WebGLRenderTarget | null = null

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    if (this.source) readBuffer = this.source
    const depth = readBuffer.depthTexture
    const camera = this.camera
    this.shade.uniforms.tDepth.value = depth
    this.shade.uniforms.cameraProjectionMatrix.value.copy(camera.projectionMatrix)
    this.shade.uniforms.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse)
    this.blur.uniforms.tDepth.value = depth
    this.blur.uniforms.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse)
    // 1. The shade, at half size.
    this.quad.material = this.shade
    renderer.setRenderTarget(this.shaded)
    this.quad.render(renderer)
    // 2. Blurred.
    this.blur.uniforms.tShade.value = this.shaded.texture
    this.quad.material = this.blur
    renderer.setRenderTarget(this.blurred)
    this.quad.render(renderer)
    // 3. The picture, darkened by it: to the next step (or the screen).
    this.darken.uniforms.tDiffuse.value = readBuffer.texture
    this.darken.uniforms.tShade.value = this.blurred.texture
    this.quad.material = this.darken
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer)
    this.quad.render(renderer)
  }

  dispose() {
    this.shade.uniforms.tNoise.value.dispose()
    for (const m of [this.shade, this.blur, this.darken]) m.dispose()
    this.shaded.dispose()
    this.blurred.dispose()
    this.quad.dispose()
  }
}
