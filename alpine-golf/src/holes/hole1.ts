import { smoothstep } from "../scene/noise.ts";
import type { HoleDef } from "./types.ts";

// 1. Meadow Opener: a wide, friendly par 4 down a flowery valley.
export const hole1: HoleDef = {
  id: 1,
  name: "Meadow Opener",
  par: 4,
  tagline: "A wide valley fairway, cowbells and chalets. Ease into the round.",
  seed: 101,
  tee: [0, 0],
  pin: [27, -372],
  fairway: [[0, -18], [-6, -120], [4, -232], [20, -330], [26, -366]],
  fairwayWidth: 46,
  green: { center: [26, -370], rx: 17, rz: 21, rot: 0.2 },
  bunkers: [
    { center: [24, -226], rx: 10, rz: 5.5, rot: 0.4 },
    { center: [5, -366], rx: 6, rz: 9, rot: -0.2 },
    { center: [46, -392], rx: 9, rz: 4.5, rot: 0.5 },
  ],
  snowLine: 140,
  playBounds: [-120, 50, 150, -450],
  base: (x, _z, h) => {
    // Valley gently falling towards the green, with walls rising on both sides.
    const fall = -h.along * 7;
    const wall = smoothstep(30, 190, h.distFairway) * 26 + Math.max(0, h.distFairway - 160) * 0.35;
    // The left side climbs higher (chalets live up there).
    const leftLift = x < 0 ? smoothstep(60, 240, -x) * 30 : 0;
    return fall + wall + leftLift;
  },
  hills: 5,
  timeOfDay: 0.12,
  wind: { dir: 0.6, speed: 2.5 },
  trees: 1,
};
