import { smoothstep } from "../scene/noise.ts";
import type { HoleDef } from "./types.ts";

// 8. Paraglider Ridge: ridge tee to a narrow ridge green, huge drops both sides.
export const hole8: HoleDef = {
  id: 8,
  name: "Paraglider Ridge",
  par: 3,
  tagline: "A narrow green on a knife-edge ridge. The paragliders have the easy part.",
  seed: 808,
  tee: [0, 0],
  pin: [5, -178],
  fairway: [[0, -25], [3, -120], [4, -160]],
  fairwayWidth: 18,
  green: { center: [5, -175], rx: 11, rz: 13, rot: 0.1 },
  bunkers: [{ center: [-12, -180], rx: 4, rz: 6, rot: 0.2 }],
  oobDrop: 12,
  cloudLevel: 85,
  playBounds: [-130, 50, 130, -280],
  base: (_x, _z, h) => {
    const crest = 150 - Math.sin(Math.PI * Math.min(1, h.along)) * 16;
    // The knob around the green is a little wider than the ridge.
    const d = Math.min(h.distFairway, Math.max(0, h.distGreen - 12));
    return crest - smoothstep(10, 120, d) * 175;
  },
  hills: 2,
  timeOfDay: 0.84,
  wind: { dir: 1.57, speed: 5.5 },
  trees: 0.2,
};
