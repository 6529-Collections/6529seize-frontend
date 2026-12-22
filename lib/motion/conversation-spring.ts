import { spring } from "framer-motion";
import { MOTION_SPRINGS } from "./springs";

export function sampleConversationSpring() {
  // The spring's usual rest thresholds are in pixels. On a 0–1 scale
  // they would snap the last quarter of the screen into place.
  const generator = spring({
    ...MOTION_SPRINGS.spatial.default,
    restDelta: 0.001,
    restSpeed: 0.01,
    keyframes: [0, 1],
  });
  const samples = [0];
  let time = 0;
  do {
    time += 8;
    samples.push(Math.min(1, Math.max(0, generator.next(time).value)));
  } while (samples.at(-1)! < 0.999 && time < 1000);
  samples[samples.length - 1] = 1;
  return { samples, duration: time };
}
