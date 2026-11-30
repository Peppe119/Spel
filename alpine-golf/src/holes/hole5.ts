import { smoothstep } from "../scene/noise.ts";
import type { HoleDef } from "./types.ts";

// 5. Above the Clouds: a long par 5 along a ridge, with a sea of clouds below.
export const hole5: HoleDef = {
  id: 5,
  name: "Above the Clouds",
  par: 5,
  tagline: "A ridge-top par 5 above a sea of clouds. Stay on the spine.",
  seed: 505,
  tee: [0, 0],
  pin: [5, -500],
  fairway: [[0, -25], [10, -170], [-10, -330], [0, -460]],
  fairwayWidth: 42,
  green: { center: [4, -496], rx: 16, rz: 19, rot: 0.1 },
  bunkers: [
    { center: [26, -186], rx: 8, rz: 5, rot: 0.6 },
    { center: [-28, -330], rx: 7, rz: 5, rot: -0.3 },
    { center: [-13, -502], rx: 5, rz: 7, rot: 0.2 },
    { center: [21, -486], rx: 4, rz: 6, rot: -0.3 },
  ],
  oobDrop: 18,
  cloudLevel: 52,
  playBounds: [-150, 50, 150, -580],
  base: (_x, _z, h) => {
    const crest = 120 - h.along * 24 + Math.sin(h.along * 9) * 3;
    const drop = smoothstep(30, 190, h.distFairway) * 160;
    return crest - drop;
  },
  hills: 4,
  timeOfDay: 0.5,
  wind: { dir: 2.6, speed: 5 },
  trees: 0.35,
};
