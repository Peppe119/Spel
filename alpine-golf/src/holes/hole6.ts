import { smoothstep } from "../scene/noise.ts";
import type { HoleDef } from "./types.ts";

// 6. Snow Bowl: the fairway threads a bowl of snowfields. Snow plugs the ball.
export const hole6: HoleDef = {
  id: 6,
  name: "Snow Bowl",
  par: 4,
  tagline: "Snowfields everywhere. Miss the short grass and the ball plugs.",
  seed: 606,
  tee: [0, 0],
  pin: [-8, -352],
  fairway: [[0, -20], [0, -150], [-15, -262], [-10, -326]],
  fairwayWidth: 38,
  green: { center: [-8, -348], rx: 15, rz: 15 },
  bunkers: [{ center: [10, -360], rx: 6, rz: 4, rot: 0.6 }],
  snowPatches: [
    { center: [-4, -205], rx: 34, rz: 11, rot: 0.25 },
    { center: [26, -118], rx: 14, rz: 24, rot: 0.1 },
    { center: [-30, -332], rx: 9, rz: 13, rot: -0.3 },
  ],
  snowLine: 9,
  playBounds: [-130, 50, 120, -430],
  base: (_x, _z, h) => -h.along * 4 + smoothstep(22, 170, h.distFairway) * 45,
  hills: 4,
  timeOfDay: 0.58,
  wind: { dir: -2.2, speed: 4 },
  trees: 0.3,
};
