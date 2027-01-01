import * as THREE from 'three'
import type { Look } from './timeOfDay'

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
//
// These are the midday lights. Through the day their colors, strengths and
// the sun's height change with the time of day (timeOfDay.ts, setLook).

// Where the camera sits relative to the point it looks at, before any turning
// (CameraController's OFFSET): up and back along both ground axes.
const VIEW = new THREE.Vector3(20, 16.33, 20)
// The sun, relative to the same point: square to the viewer's left and 58°
// above the ground. (The view's left on the ground is (-1, 0, 1) here.)
export const SUN_OFFSET = new THREE.Vector3(-12, 27, 12)
const UP = new THREE.Vector3(0, 1, 0)
// How far the sun sits from the point it shines at, whatever its height.
const SUN_DISTANCE = SUN_OFFSET.length()

// Colors and strengths. Strengths are in three.js's light units; together
// they add up to about the brightness the game had before, just shaped better.
// A warm sun and a lot of soft light from the sky and the grass, so shade is
// pale and gentle, as in the Diorama pictures (warm sun, blue-white sky).
export const LIGHT = {
  sun: { color: '#fff0d2', intensity: 2.35 },
  fill: { color: '#e6eeff', intensity: 0.65 },
  sky: { color: '#d9eaff', ground: '#c4d391', intensity: 1.2 },
}

// How far the shadow-drawing box reaches from the middle of the view.
const SHADOW_REACH = 24
// How soft the shadows' edges are: each pixel checks five spots spread over
// this many of the shadow picture's pixels, and blends what it finds. 1 is
// a crisp edge; much more and the spread shows as fine speckle.
const SHADOW_SOFTNESS = 4

// Reused by setLook, so no new color is made every frame.
const SNOW_BOUNCE = new THREE.Color()

export class TownLights {
  readonly sun = new THREE.DirectionalLight(LIGHT.sun.color, LIGHT.sun.intensity)
  readonly fill = new THREE.DirectionalLight(LIGHT.fill.color, LIGHT.fill.intensity)
  readonly sky = new THREE.HemisphereLight(LIGHT.sky.color, LIGHT.sky.ground, LIGHT.sky.intensity)
  // Where the sun is relative to the point it shines at (lower in the evening).
  private sunOffset = SUN_OFFSET.clone()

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
    this.sun.shadow.radius = SHADOW_SOFTNESS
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

  // Light the town for a time of day (timeOfDay.ts). dim (0 to 1) takes that
  // share of the light away, for rain clouds. snow (0 to 1): how much snow
  // lies on the ground. Snow throws light back up, so the shade under eaves
  // and trees is a bright cool blue instead of the grass's dark green.
  setLook(look: Look, dim = 0, snow = 0) {
    const keep = 1 - dim
    this.sun.color.copy(look.sun.color)
    this.sun.intensity = look.sun.intensity * keep
    this.fill.color.copy(look.fill.color)
    this.fill.intensity = look.fill.intensity * keep
    this.sky.color.copy(look.sky.color)
    this.sky.groundColor.copy(look.sky.ground)
    // The bounce off snow: the sky light's own color, a little dimmer.
    if (snow > 0) this.sky.groundColor.lerp(SNOW_BOUNCE.copy(look.sky.color).multiplyScalar(0.8), snow)
    this.sky.intensity = look.sky.intensity * keep
    // Still on the viewer's left, just higher or lower: the same direction
    // along the ground, tipped up by the sun's height (an angle).
    const along = Math.cos(look.sun.height) * SUN_DISTANCE * Math.SQRT1_2
    this.sunOffset.set(-along, Math.sin(look.sun.height) * SUN_DISTANCE, along)
  }

  // Point the lights at what the camera is looking at (target), with the view
  // turned by yaw (radians), keeping the sun on the viewer's left.
  aim(target: THREE.Vector3, yaw = 0) {
    this.sun.target.position.copy(target)
    this.sun.position.copy(this.sunOffset).applyAxisAngle(UP, yaw).add(target)
    this.fill.target.position.copy(target)
    this.fill.position.copy(VIEW).applyAxisAngle(UP, yaw).add(target)
  }

}
