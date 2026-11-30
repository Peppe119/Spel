import { smoothstep } from "../scene/noise.ts";
import type { HoleDef } from "./types.ts";

// 4. Waterfall Gorge: all carry over a deep gorge with a stream at the bottom.
export const hole4: HoleDef = {
  id: 4,
  name: "Waterfall Gorge",
  par: 3,
  tagline: "Carry the gorge up to a green on the far shelf. There is no bail-out.",
  seed: 404,
  tee: [0, -22],
  pin: [4, -150],
  fairway: [[0, -40], [2, -120], [3, -138]],
  fairwayWidth: 26,
  green: { center: [3, -148], rx: 14, rz: 12, rot: -0.2 },
  bunkers: [
    { center: [-14, -158], rx: 6, rz: 4, rot: 0.3 },
    { center: [20, -140], rx: 4, rz: 6, rot: 0.2 },
  ],
  waterLevel: -30,
  snowLine: 95,
  playBounds: [-90, 40, 90, -220],
  base: (x, z) => {
    // The gorge crosses the hole between z = -44 and z = -112.
    const g = 1 - smoothstep(12, 34, Math.abs(z + 78 + Math.sin(x * 0.03) * 6));
    const gorge = -38 * g;
    const walls = smoothstep(40, 150, Math.abs(x)) * 55;
    const back = smoothstep(-185, -300, z) * 60 + smoothstep(25, 150, z) * 25;
    // The green sits on a raised shelf beyond the gorge: you play up at the rock face.
    const shelf = 14 * smoothstep(-96, -116, z);
    return gorge + walls + back + shelf + 2;
  },
  hills: 3,
  timeOfDay: 0.42,
  wind: { dir: 0.3, speed: 3.5 },
  trees: 0.8,
};
