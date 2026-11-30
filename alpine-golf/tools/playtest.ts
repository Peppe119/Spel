// Plays each hole with a simple bot (aim at pin, pick club, full-ish power) to
// check holes are completable and the ball never gets stuck. Run: node tools/playtest.ts
import { Course } from "../src/physics/course.ts";
import { BallSim } from "../src/physics/ball.ts";
import { CLUBS, suggestClub } from "../src/physics/clubs.ts";
import { HOLES } from "../src/holes/index.ts";

for (const def of HOLES) {
  const course = new Course(def);
  const ball = new BallSim(course);
  ball.windX = Math.sin(def.wind.dir) * def.wind.speed;
  ball.windZ = -Math.cos(def.wind.dir) * def.wind.speed;
  ball.place(def.tee[0], def.tee[1]);
  let strokes = 0;
  const log: string[] = [];
  while (strokes < 15) {
    strokes++;
    const [px, pz] = def.pin;
    const d = Math.hypot(px - ball.x, pz - ball.z);
    const onGreen = ball.surface === "green" || (ball.surface === "fringe" && d < 12);
    const ci = strokes === 1 && def.par >= 4 ? 0 : suggestClub(d, onGreen);
    const club = CLUBS[ci];
    let yaw = Math.atan2(px - ball.x, -(pz - ball.z));
    if (strokes === 1 && def.par >= 4) yaw = Math.atan2(course.teeDir[0], -course.teeDir[1]);
    let power = 1;
    if (club.putter) power = Math.min(1, Math.sqrt(2 * 0.55 * (d + 0.4)) / club.speed);
    else power = Math.min(1, Math.max(0.3, d / club.carry));
    const sx = ball.x, sz = ball.z;
    ball.launch({ speed: club.speed * power, yaw, launchDeg: club.launch, backspin: club.spin * (0.5 + 0.5 * power), sidespin: 0 });
    let t = 0;
    while (ball.moving && t < 60) { ball.step(1 / 60); t += 1 / 60; }
    log.push(`${club.short} p${power.toFixed(2)} -> ${ball.state} ${ball.surface} ${Math.hypot(px - ball.x, pz - ball.z).toFixed(1)}m (${t.toFixed(1)}s)`);
    if (ball.state === "holed") break;
    if (ball.state === "water" || ball.state === "oob") { strokes++; ball.place(sx, sz); }
  }
  console.log(`Hole ${def.id} ${def.name} par ${def.par}: ${strokes} strokes`);
  for (const l of log) console.log("   " + l);
}
