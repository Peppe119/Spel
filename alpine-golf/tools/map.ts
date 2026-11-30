// Top-down map of each hole (surface colours + hillshade + 10 m contours).
// Run: node tools/map.ts <outDir>   -> writes hole<N>.ppm
import { writeFileSync } from "node:fs";
import { Course, type Surface } from "../src/physics/course.ts";
import { HOLES } from "../src/holes/index.ts";

const C: Record<Surface, number[]> = {
  tee: [110, 180, 80], fairway: [100, 170, 60], fringe: [90, 160, 60], green: [120, 200, 90], rough: [60, 110, 40],
  bunker: [230, 215, 170], snow: [245, 248, 252], rock: [125, 120, 115], water: [40, 140, 180],
};
const out = process.argv[2] ?? ".";
const only = process.argv[3] ? Number(process.argv[3]) : 0;
for (const def of HOLES) {
  if (only && def.id !== only) continue;
  const c = new Course(def);
  const [x0, z0, x1, z1] = c.extent;
  const step = 1.5;
  const W = Math.ceil((x1 - x0) / step), H = Math.ceil((z1 - z0) / step);
  const buf = Buffer.alloc(W * H * 3);
  const hs = new Float32Array((W + 1) * (H + 1));
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) hs[j * (W + 1) + i] = c.height(x0 + i * step, z0 + j * step);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x = x0 + i * step, z = z0 + j * step;
      const h = hs[j * (W + 1) + i];
      const hx = hs[j * (W + 1) + i + 1] - h, hz = hs[(j + 1) * (W + 1) + i] - h;
      const slope = Math.hypot(hx, hz) / step;
      let col = C[c.surface(x, z, h, slope)];
      if (!c.inBounds(x, z) || c.isDrop(x, z, h)) col = col.map((v) => v * 0.55);
      const shade = Math.max(0.45, Math.min(1.3, 1 + (-hx + hz) * 0.35 / step));
      const contour = Math.floor(h / 10) !== Math.floor(hs[j * (W + 1) + i + 1] / 10) || Math.floor(h / 10) !== Math.floor(hs[(j + 1) * (W + 1) + i] / 10);
      const o = (j * W + i) * 3;
      for (let k = 0; k < 3; k++) buf[o + k] = Math.max(0, Math.min(255, contour ? col[k] * 0.6 : col[k] * shade));
    }
  }
  const mark = (x: number, z: number, rgb: number[]) => {
    const ci = Math.round((x - x0) / step), cj = Math.round((z - z0) / step);
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const i = ci + di, j = cj + dj;
      if (i >= 0 && j >= 0 && i < W && j < H) buf.set(rgb, (j * W + i) * 3);
    }
  };
  mark(def.tee[0], def.tee[1], [0, 0, 255]);
  mark(def.pin[0], def.pin[1], [255, 0, 0]);
  writeFileSync(`${out}/hole${def.id}.ppm`, Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), buf]));
  console.log(`hole ${def.id}: tee h=${c.teeHeight.toFixed(1)} pin h=${c.pinHeight.toFixed(1)} length ${c.length.toFixed(0)} m`);
}
