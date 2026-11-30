import { smoothstep } from "../scene/noise.ts";
import type { HoleDef } from "./types.ts";

// 2. Glacier Drop: tee on a cliff, green 60 m below beside a turquoise glacier lake.
export const hole2: HoleDef = {
  id: 2,
  name: "Glacier Drop",
  par: 3,
  tagline: "Sixty metres straight down. Carry the glacier lake or get wet.",
  seed: 202,
  tee: [0, 0],
  pin: [8, -163],
  fairway: [[0, -30], [4, -118], [6, -148]],
  fairwayWidth: 22,
  green: { center: [6, -160], rx: 13, rz: 11, rot: 0.15 },
  bunkers: [
    { center: [22, -171], rx: 7, rz: 4, rot: 0.5 },
    { center: [-9, -172], rx: 5, rz: 3.5, rot: -0.4 },
  ],
  waterLevel: -1,
  snowLine: 70,
  playBounds: [-120, 40, 120, -240],
  base: (x, z) => {
    // Cliff: 60 m plateau at the tee, dropping to the valley floor.
    const plateau = 60 * (1 - smoothstep(-7, -38, z)) + smoothstep(20, 160, z) * 40;
    // Glacier lake in front-left of the green.
    const e = Math.hypot((x + 30) / 38, (z + 135) / 26);
    const lake = -7.5 * (1 - smoothstep(0.55, 1.15, e));
    // Mountain walls on both sides and behind the green.
    const walls = smoothstep(75, 210, Math.abs(x - 5)) * 80 + Math.max(0, Math.abs(x) - 200) * 0.6;
    const back = smoothstep(-195, -330, z) * 90;
    return plateau + lake + walls + back;
  },
  hills: 3,
  timeOfDay: 0.22,
  wind: { dir: -0.4, speed: 3 },
  trees: 0.6,
};
