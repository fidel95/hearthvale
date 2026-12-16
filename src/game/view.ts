import * as THREE from 'three'

// The town view's size, and how glows keep their size in either camera.
//
// The town is seen through an orthographic camera (Game.ts): the screen
// shows VIEW_SIZE world units from top to bottom at zoom 1, and zooming in
// shows fewer. Walking about (WalkMode.ts) uses a perspective camera
// instead, at eye height, where far things look smaller, like in real life.

export const VIEW_SIZE = 24

// How big to draw a glow (a THREE.Points: street lamps, car lights, holiday
// lights). Glows are sized in pixels, as they'd look in the town view at
// zoom 1 (`pixels`), and must stay the same size in the world whatever the
// camera does.
// - Town view: pixels grow with the zoom.
// - Walking: Points shrink with distance by themselves (sizeAttenuation),
//   drawn at size × (half the screen's height) ÷ distance. So the size is
//   given as a length in the world: the pixels' share of the town view's
//   height, worked back through the camera's field of view.
//   Glows sized to read from above are far too big up close (a holiday
//   bulb would be as big as a person's head), so `walking` shrinks them:
//   0.25 is a quarter of their size from above.
export function pointSize(renderer: THREE.WebGLRenderer, camera: THREE.Camera, pixels: number, walking = 1): number {
  if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
    const height = renderer.getDrawingBufferSize(scratch).y
    const halfFov = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)
    return (pixels * VIEW_SIZE * walking) / (height * Math.tan(halfFov))
  }
  return pixels * ((camera as THREE.OrthographicCamera).zoom ?? 1)
}

const scratch = new THREE.Vector2()
