import { smoothstep } from "../scene/noise.ts";
import type { HoleDef } from "./types.ts";

// 7. Lakeside Village: dogleg left hugging an alpine lake, village on the hill.
export const hole7: HoleDef = {
  id: 7,
  name: "Lakeside Village",
  par: 4,
  tagline: "Bend it round the lake. Cut too much and you are swimming.",
  seed: 707,
  tee: [0, 0],
  pin: [-62, -366],
  fairway: [[0, -20], [8, -150], [-5, -262], [-45, -340]],
  fairwayWidth: 38,
  green: { center: [-60, -362], rx: 15, rz: 14, rot: -0.4 },
  bunkers: [
    { center: [30, -160], rx: 7, rz: 5, rot: 0.2 },
    { center: [-44, -382], rx: 6, rz: 4, rot: -0.5 },
    { center: [-48, -345], rx: 4, rz: 3, rot: 0.3 },
  ],
  waterLevel: 0,
  snowLine: 150,
  playBounds: [-200, 50, 130, -440],
  base: (x, z) => {
    // The lake: a long ellipse left of the fairway.
    const e = Math.hypot((x + 95) / 55, (z + 200) / 170);
    const lake = -10 * (1 - smoothstep(0.72, 1.06, e));
    const village = smoothstep(40, 170, x) * 32;
    const farLeft = smoothstep(-160, -300, x) * 60;
    const back = smoothstep(-400, -520, z) * 50;
    return 2 + lake + village + farLeft + back;
  },
  hills: 4,
  timeOfDay: 0.72,
  wind: { dir: -1.0, speed: 3.5 },
  trees: 0.8,
};
