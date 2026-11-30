import { smoothstep } from "../scene/noise.ts";
import type { HoleDef } from "./types.ts";

// 3. Gondola Line: uphill dogleg right under the cable car.
export const hole3: HoleDef = {
  id: 3,
  name: "Gondola Line",
  par: 4,
  tagline: "Play up the valley under the gondolas. The corner bunkers guard the dogleg.",
  seed: 303,
  tee: [0, 0],
  pin: [60, -350],
  fairway: [[0, -20], [-4, -140], [12, -240], [44, -318]],
  fairwayWidth: 40,
  green: { center: [58, -346], rx: 15, rz: 18, rot: 0.5 },
  bunkers: [
    { center: [-28, -232], rx: 8, rz: 5, rot: 0.3 },
    { center: [36, -252], rx: 7, rz: 5, rot: -0.5 },
    { center: [76, -342], rx: 5, rz: 9, rot: 0.4 },
  ],
  snowLine: 120,
  playBounds: [-120, 50, 170, -440],
  base: (x, _z, h) => {
    const rise = h.along * 14;
    const walls = smoothstep(28, 170, h.distFairway) * 38 + Math.max(0, h.distFairway - 150) * 0.4;
    const left = x < 0 ? smoothstep(50, 220, -x) * 20 : 0;
    return rise + walls + left;
  },
  hills: 6,
  timeOfDay: 0.32,
  wind: { dir: 1.8, speed: 4 },
  trees: 1,
};
