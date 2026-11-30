// Finds the ball speed that gives each club its target carry. Run: node tools/fit.ts
import { Course } from "../src/physics/course.ts";
import { BallSim } from "../src/physics/ball.ts";
import { CLUBS } from "../src/physics/clubs.ts";
import type { HoleDef } from "../src/holes/types.ts";
const flat: HoleDef = {
  id: 0, name: "flat", par: 4, tagline: "", seed: 1, tee: [0, 0], pin: [0, -900],
  fairway: [[0, -10], [0, -890]], fairwayWidth: 200, green: { center: [0, -900], rx: 10, rz: 10 },
  bunkers: [], playBounds: [-500, 50, 500, -1000], base: () => 0, hills: 0, timeOfDay: 0.5,
  wind: { dir: 0, speed: 0 }, trees: 0,
};
const course = new Course(flat);
course.height = () => 0;
const ball = new BallSim(course);
function fly(speed: number, launch: number, spin: number) {
  ball.place(0, -50);
  ball.launch({ speed, yaw: 0, launchDeg: launch, backspin: spin, sidespin: 0 });
  let carry = 0, apex = 0;
  while (ball.moving) {
    for (const e of ball.step(1 / 60)) if (e.type === "land") carry = -(e.z + 50);
    apex = Math.max(apex, ball.y);
  }
  return { carry, apex, total: -(ball.z + 50) };
}
for (const c of CLUBS) {
  if (c.putter) continue;
  let lo = 10, hi = 100;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (fly(m, c.launch, c.spin).carry < c.carry) lo = m; else hi = m; }
  const r = fly(lo, c.launch, c.spin);
  console.log(c.short, "speed", lo.toFixed(1), "carry", r.carry.toFixed(1), "total", r.total.toFixed(1), "apex", r.apex.toFixed(1));
}
