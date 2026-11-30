// Prints carry/total for every club on flat ground. Run: node tools/tune.ts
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
// flatten noise for the test
course.height = () => 0;
const ball = new BallSim(course);
for (const c of CLUBS) {
  ball.place(0, -50);
  ball.launch({ speed: c.speed, yaw: 0, launchDeg: c.launch, backspin: c.spin, sidespin: 0 });
  let carry = 0, apex = 0, t = 0;
  while (ball.moving && t < 40) {
    const ev = ball.step(1 / 60);
    t += 1 / 60;
    apex = Math.max(apex, ball.y);
    for (const e of ev) if (e.type === "land") carry = -(e.z + 50);
  }
  console.log(`${c.short.padEnd(3)} carry ${carry.toFixed(1).padStart(6)}  total ${(-(ball.z + 50)).toFixed(1).padStart(6)}  apex ${apex.toFixed(1).padStart(5)}  (target ${c.carry})`);
}
