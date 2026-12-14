import { shadePoints, type ShadeJob } from './occlusionMath'

// A second thread for the corner shading (occlusion.ts): a "web worker" runs
// beside the game, on another core of the processor, so working out a big
// model's shading never makes the game stutter. It gets the model's numbers
// in a message and sends the answers back in another. Workers can't touch
// the page or the 3D scene; they only get and send messages, which suits
// pure arithmetic like this.

self.onmessage = (event: MessageEvent<{ id: number; job: ShadeJob }>) => {
  const { id, job } = event.data
  const started = performance.now()
  const shade = shadePoints(job)
  // "Transfer" the answer's memory back instead of copying it: faster, and
  // the worker doesn't need it any more.
  self.postMessage({ id, shade, ms: performance.now() - started }, { transfer: [shade.buffer] })
}
