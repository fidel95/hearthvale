import * as THREE from 'three'

// The town's lights, in one place so your town, a neighbor's town and the
// build menu's pictures are all lit the same way.
//
// Three lights work together, like a photographer's set-up:
// - the sun (the "key" light): bright and warm, and the only one that casts
//   shadows. It shines from the viewer's left, so every building and tree
//   throws its shadow off to the right, where you can see it. (With the sun
//   behind the camera, shadows hide behind what casts them and the town looks
//   flat, like a photo taken with a flash.)
// - the fill: a soft light from where you're looking, so the sides the sun
//   doesn't reach are darker but never black.
// - the sky light (a HemisphereLight): a cool blue from above and a warm green
//   from below, as if bouncing off the grass, so shade stays colorful, not gray.
//
// The camera can turn around the town, so the sun and fill turn with it:
// whichever way you look, the light comes from the same side of the screen.

// Where the camera sits relative to the point it looks at, before any turning
// (CameraController's OFFSET): up and back along both ground axes.
const VIEW = new THREE.Vector3(20, 20, 20)
// The sun, relative to the same point: square to the viewer's left and 48°
// above the ground. (The view's left on the ground is (-1, 0, 1) here.)
export const SUN_OFFSET = new THREE.Vector3(-14, 22, 14)
const UP = new THREE.Vector3(0, 1, 0)

// Colors and strengths. Strengths are in three.js's light units; together
// they add up to about the brightness the game had before, just shaped better.
export const LIGHT = {
  sun: { color: '#ffeccc', intensity: 2.5 },
  fill: { color: '#dfeaff', intensity: 0.7 },
  sky: { color: '#e8f4ff', ground: '#8fbf6a', intensity: 0.85 },
}

// How far the shadow-drawing box reaches from the middle of the view.
const SHADOW_REACH = 24

export class TownLights {
  readonly sun = new THREE.DirectionalLight(LIGHT.sun.color, LIGHT.sun.intensity)
  readonly fill = new THREE.DirectionalLight(LIGHT.fill.color, LIGHT.fill.intensity)
  readonly sky = new THREE.HemisphereLight(LIGHT.sky.color, LIGHT.sky.ground, LIGHT.sky.intensity)

  // shadowMapSize: how sharp the shadows are (a square texture this many
  // pixels across); 0 turns shadows off. Quality settings change it later.
  constructor(scene: THREE.Scene, shadowMapSize = 2048) {
    // Shadows are drawn into a square texture covering the sun's "shadow
    // camera" box. Covering the whole world would make them blurry, so the box
    // covers about what's on screen and follows the view (aim).
    Object.assign(this.sun.shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH })
    // Nudge shadow tests off each surface, or surfaces shadow themselves in
    // a speckled pattern ("shadow acne") that grays out their colors.
    this.sun.shadow.bias = -0.0005
    this.sun.shadow.normalBias = 0.03
    this.setShadows(shadowMapSize)
    // A directional light shines from its position toward its target, so the
    // targets must be in the scene too.
    scene.add(this.sky, this.sun, this.sun.target, this.fill, this.fill.target)
  }

  // Sharper or softer shadows, or none (0).
  setShadows(mapSize: number) {
    this.sun.castShadow = mapSize > 0
    if (mapSize > 0 && mapSize !== this.sun.shadow.mapSize.x) {
      this.sun.shadow.mapSize.set(mapSize, mapSize)
      this.sun.shadow.map?.dispose()
      this.sun.shadow.map = null // three.js makes a new one at the new size
    }
  }

  // Point the lights at what the camera is looking at (target), with the view
  // turned by yaw (radians), keeping the sun on the viewer's left.
  aim(target: THREE.Vector3, yaw = 0) {
    this.sun.target.position.copy(target)
    this.sun.position.copy(SUN_OFFSET).applyAxisAngle(UP, yaw).add(target)
    this.fill.target.position.copy(target)
    this.fill.position.copy(VIEW).applyAxisAngle(UP, yaw).add(target)
  }

  // Every light, for things that dim them all (rain clouds).
  get all(): THREE.Light[] {
    return [this.sun, this.fill, this.sky]
  }
}
