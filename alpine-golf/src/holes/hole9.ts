import { smoothstep } from "../scene/noise.ts";
import type { HoleDef } from "./types.ts";

// 9. Summit Finale: a climbing par 5 to a summit green at sunset.
export const hole9: HoleDef = {
  id: 9,
  name: "Summit Finale",
  par: 5,
  tagline: "Climb to the summit green. The whole range glows at sunset.",
  seed: 909,
  tee: [0, 0],
  pin: [0, -472],
  fairway: [[0, -25], [-10, -160], [15, -300], [5, -420]],
  fairwayWidth: 44,
  green: { center: [0, -468], rx: 16, rz: 16 },
  bunkers: [
    { center: [-30, -170], rx: 8, rz: 5, rot: 0.3 },
    { center: [34, -300], rx: 7, rz: 5, rot: -0.4 },
    { center: [-15, -478], rx: 5, rz: 7, rot: 0.1 },
    { center: [16, -456], rx: 4, rz: 6, rot: -0.2 },
  ],
  oobDrop: 22,
  cloudLevel: -32,
  snowLine: 46,
  playBounds: [-160, 50, 160, -560],
  base: (_x, _z, h) => {
    // Two climbs with flat landing terraces between them (drive zone, lay-up zone).
    const a = Math.min(1, h.along);
    const crest = 18 * smoothstep(0.14, 0.38, a) + 24 * smoothstep(0.62, 0.86, a);
    const d = Math.min(h.distFairway, Math.max(0, h.distGreen - 14));
    return crest - smoothstep(35, 210, d) * (34 + crest * 1.2);
  },
  hills: 4,
  timeOfDay: 0.97,
  wind: { dir: 3.4, speed: 4 },
  trees: 0.6,
};
