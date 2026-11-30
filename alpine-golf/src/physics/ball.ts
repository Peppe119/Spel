// Golf ball simulation: flight with gravity, drag, Magnus lift and wind, then
// bounce / roll on the course surfaces. Fixed time step, no rendering code.

import type { Course, Surface } from "./course.ts";

export const BALL_R = 0.0214;
export const CUP_R = 0.054;
const G = 9.81;
const K_DRAG = 0.0048; // 0.5 * rho * Cd * A / m
const K_MAGNUS = 0.00068;
const SPIN_DECAY = 0.05; // per second

export interface SurfaceFeel {
  /** Restitution for the normal component of a bounce. */
  e: number;
  /** Fraction of tangential speed kept on a bounce. */
  keep: number;
  /** Rolling deceleration (m/s²). */
  roll: number;
  /** How much backspin can bite (0..1). */
  grip: number;
}

export const SURFACES: Record<Surface, SurfaceFeel> = {
  tee: { e: 0.3, keep: 0.62, roll: 0.95, grip: 0.4 },
  fairway: { e: 0.32, keep: 0.64, roll: 0.95, grip: 0.45 },
  fringe: { e: 0.26, keep: 0.55, roll: 1.25, grip: 0.6 },
  green: { e: 0.24, keep: 0.62, roll: 0.55, grip: 1 },
  rough: { e: 0.16, keep: 0.34, roll: 2.8, grip: 0.15 },
  bunker: { e: 0.03, keep: 0.1, roll: 7, grip: 0 },
  snow: { e: 0.02, keep: 0.06, roll: 9, grip: 0 },
  rock: { e: 0.55, keep: 0.78, roll: 1.1, grip: 0.1 },
  water: { e: 0, keep: 0, roll: 99, grip: 0 },
};

export type BallState = "rest" | "air" | "roll" | "holed" | "water" | "oob";

export type BallEvent =
  | { type: "bounce"; surface: Surface; speed: number }
  | { type: "land"; surface: Surface; x: number; z: number }
  | { type: "lip" }
  | { type: "holed" }
  | { type: "water"; x: number; z: number }
  | { type: "oob"; x: number; z: number }
  | { type: "stop"; surface: Surface };

export interface LaunchParams {
  /** Ball speed (m/s). */
  speed: number;
  /** Horizontal direction: 0 = towards -Z, PI/2 = +X. */
  yaw: number;
  /** Launch angle in degrees. */
  launchDeg: number;
  /** Backspin rpm. */
  backspin: number;
  /** Sidespin rpm, positive curves right. */
  sidespin: number;
}

export class BallSim {
  x = 0; y = 0; z = 0;
  vx = 0; vy = 0; vz = 0;
  /** Angular velocity (rad/s). */
  wx = 0; wy = 0; wz = 0;
  state: BallState = "rest";
  surface: Surface = "tee";
  time = 0;
  windX = 0;
  windZ = 0;
  hasLanded = false;
  private n = { x: 0, y: 1, z: 0 };
  private events: BallEvent[] = [];
  private course: Course;

  constructor(course: Course) {
    this.course = course;
  }

  setCourse(course: Course) {
    this.course = course;
  }

  place(x: number, z: number) {
    this.x = x; this.z = z;
    this.y = this.course.height(x, z) + BALL_R;
    this.vx = this.vy = this.vz = 0;
    this.wx = this.wy = this.wz = 0;
    this.state = "rest";
    this.surface = this.course.surface(x, z);
    this.time = 0;
    this.hasLanded = false;
  }

  launch(p: LaunchParams) {
    const dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw);
    const la = (p.launchDeg * Math.PI) / 180;
    this.vx = dx * Math.cos(la) * p.speed;
    this.vz = dz * Math.cos(la) * p.speed;
    this.vy = Math.sin(la) * p.speed;
    const back = (p.backspin * 2 * Math.PI) / 60;
    const side = (p.sidespin * 2 * Math.PI) / 60;
    // Backspin axis = dir x up; sidespin is around the vertical axis.
    this.wx = -dz * back;
    this.wz = dx * back;
    this.wy = -side;
    this.time = 0;
    this.hasLanded = false;
    if (p.launchDeg < 0.5) {
      // Putts start rolling on the ground.
      this.state = "roll";
      this.vy = 0;
    } else {
      this.state = "air";
      this.y += 0.01;
    }
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vy, this.vz);
  }

  get moving(): boolean {
    return this.state === "air" || this.state === "roll";
  }

  /** Advance the simulation by `dt` using fixed sub-steps. Returns events that happened. */
  step(dt: number): BallEvent[] {
    this.events.length = 0;
    const h = 1 / 240;
    let t = dt;
    while (t > 1e-6 && this.moving) {
      const s = Math.min(h, t);
      if (this.state === "air") this.stepAir(s);
      else this.stepRoll(s);
      this.time += s;
      t -= s;
      if (this.moving && this.time > 40) this.stop();
    }
    return this.events.slice();
  }

  private stepAir(dt: number) {
    const rx = this.vx - this.windX, ry = this.vy, rz = this.vz - this.windZ;
    const rs = Math.hypot(rx, ry, rz);
    let ax = -K_DRAG * rs * rx;
    let ay = -K_DRAG * rs * ry - G;
    let az = -K_DRAG * rs * rz;
    // Magnus: w x v_rel, saturated a little at very high spin.
    const wm = Math.hypot(this.wx, this.wy, this.wz);
    const sat = wm > 0 ? Math.min(1, 500 / (wm + 250)) : 0;
    ax += K_MAGNUS * sat * (this.wy * rz - this.wz * ry);
    ay += K_MAGNUS * sat * (this.wz * rx - this.wx * rz);
    az += K_MAGNUS * sat * (this.wx * ry - this.wy * rx);
    this.vx += ax * dt; this.vy += ay * dt; this.vz += az * dt;
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    const decay = Math.exp(-SPIN_DECAY * dt);
    this.wx *= decay; this.wy *= decay; this.wz *= decay;

    if (!this.course.inBounds(this.x, this.z) && this.y < this.course.height(this.x, this.z) + 2) {
      this.state = "oob";
      this.events.push({ type: "oob", x: this.x, z: this.z });
      return;
    }

    const gh = this.course.height(this.x, this.z);
    const wl = this.course.def.waterLevel;
    if (wl !== undefined && gh < wl && this.y - BALL_R < wl) {
      this.state = "water";
      this.events.push({ type: "water", x: this.x, z: this.z });
      return;
    }
    if (this.y - BALL_R > gh) return;

    // Ball dropped straight into the cup?
    const [px, pz] = this.course.def.pin;
    if (Math.hypot(this.x - px, this.z - pz) < CUP_R && Math.hypot(this.vx, this.vz) < 6) {
      this.holeOut();
      return;
    }
    this.y = gh + BALL_R;
    this.contact();
  }

  /** Ground contact while flying: bounce or settle into a roll. */
  private contact() {
    const n = this.course.normal(this.x, this.z, this.n);
    const surf = this.course.surface(this.x, this.z);
    this.surface = surf;
    const feel = SURFACES[surf];
    const vn = this.vx * n.x + this.vy * n.y + this.vz * n.z;
    if (vn >= 0) return;
    if (this.course.isDrop(this.x, this.z, this.y)) {
      this.state = "oob";
      this.events.push({ type: "oob", x: this.x, z: this.z });
      return;
    }
    if (!this.hasLanded) {
      this.hasLanded = true;
      this.events.push({ type: "land", surface: surf, x: this.x, z: this.z });
    }
    // Tangential part.
    let tx = this.vx - vn * n.x, ty = this.vy - vn * n.y, tz = this.vz - vn * n.z;
    const ts = Math.hypot(tx, ty, tz);
    // Steep impacts lose more tangential speed (the ball "digs in").
    const steep = Math.min(1, -vn / Math.max(1, ts + -vn));
    let keep = feel.keep * (1 - 0.35 * steep);
    // Backspin bites: compare spin around the travel axis.
    if (ts > 0.01) {
      const ux = tx / ts, uz = tz / ts;
      const back = this.wx * -uz + this.wz * ux; // positive = backspin
      const bite = (back * BALL_R * 0.55 * feel.grip * steep) / ts;
      keep -= bite;
    }
    keep = Math.max(-0.18, keep);
    tx *= keep; ty *= keep; tz *= keep;
    const bounce = -vn * feel.e;
    this.vx = tx + n.x * bounce;
    this.vy = ty + n.y * bounce;
    this.vz = tz + n.z * bounce;
    this.wx *= 0.45; this.wy *= 0.3; this.wz *= 0.45;
    this.events.push({ type: "bounce", surface: surf, speed: -vn });
    if (bounce < 1.0) {
      // Too little bounce left: start rolling along the ground.
      this.state = "roll";
      const vn2 = this.vx * n.x + this.vy * n.y + this.vz * n.z;
      this.vx -= vn2 * n.x; this.vy -= vn2 * n.y; this.vz -= vn2 * n.z;
      if (surf === "bunker" || surf === "snow") this.stop();
    } else {
      this.y += 0.002;
    }
  }

  private stepRoll(dt: number) {
    const c = this.course;
    const n = c.normal(this.x, this.z, this.n, 0.15);
    const surf = c.surface(this.x, this.z);
    this.surface = surf;
    const feel = SURFACES[surf];
    if (surf === "water") {
      this.state = "water";
      this.events.push({ type: "water", x: this.x, z: this.z });
      return;
    }
    // Gravity along the slope: g - (g·n)n with g = (0, -G, 0), so it points downhill.
    const gx = G * n.y * n.x;
    const gy = -G * (1 - n.y * n.y);
    const gz = G * n.y * n.z;
    const sp = Math.hypot(this.vx, this.vy, this.vz);
    const slopeAcc = Math.hypot(gx, gy, gz);
    if (sp < 0.06 && slopeAcc < feel.roll * 1.15) {
      this.stop();
      return;
    }
    let ax = gx, ay = gy, az = gz;
    if (sp > 1e-4) {
      ax -= (feel.roll * this.vx) / sp;
      ay -= (feel.roll * this.vy) / sp;
      az -= (feel.roll * this.vz) / sp;
    }
    const pvx = this.vx, pvz = this.vz;
    this.vx += ax * dt; this.vy += ay * dt; this.vz += az * dt;
    // Friction must not reverse the ball on flat ground.
    if (pvx * this.vx + pvz * this.vz < 0 && slopeAcc < feel.roll) {
      this.stop();
      return;
    }
    const nx = this.x + this.vx * dt;
    const nz = this.z + this.vz * dt;
    const predY = this.y + this.vy * dt;
    const gh = c.height(nx, nz);
    this.x = nx; this.z = nz;

    if (!c.inBounds(this.x, this.z) || c.isDrop(this.x, this.z, gh)) {
      this.state = "oob";
      this.events.push({ type: "oob", x: this.x, z: this.z });
      return;
    }
    // Rolled off an edge fast enough to fly.
    if (predY - (gh + BALL_R) > 0.06 && sp > 3) {
      this.y = predY;
      this.state = "air";
      return;
    }
    this.y = gh + BALL_R;
    // Keep velocity tangent to the new ground.
    const n2 = c.normal(this.x, this.z, this.n, 0.15);
    const vn = this.vx * n2.x + this.vy * n2.y + this.vz * n2.z;
    this.vx -= vn * n2.x; this.vy -= vn * n2.y; this.vz -= vn * n2.z;

    // The cup.
    const [px, pz] = c.def.pin;
    const d = Math.hypot(this.x - px, this.z - pz);
    if (d < CUP_R) {
      const hs = Math.hypot(this.vx, this.vz);
      if (hs < 1.55) {
        this.holeOut();
      } else if (hs < 2.4) {
        // Lip out: deflect and slow down.
        const ox = (this.x - px) / (d || 1), oz = (this.z - pz) / (d || 1);
        const turn = 0.9 * (Math.random() < 0.5 ? -1 : 1);
        const c2 = Math.cos(turn), s2 = Math.sin(turn);
        const nvx = (this.vx * c2 - this.vz * s2) * 0.55 + ox * 0.2;
        const nvz = (this.vx * s2 + this.vz * c2) * 0.55 + oz * 0.2;
        this.vx = nvx; this.vz = nvz;
        this.x = px + ox * (CUP_R + 0.005);
        this.z = pz + oz * (CUP_R + 0.005);
        this.events.push({ type: "lip" });
      }
    }
  }

  private holeOut() {
    const [px, pz] = this.course.def.pin;
    this.x = px; this.z = pz;
    this.y = this.course.height(px, pz) - 0.06;
    this.vx = this.vy = this.vz = 0;
    this.state = "holed";
    this.events.push({ type: "holed" });
  }

  private stop() {
    this.vx = this.vy = this.vz = 0;
    this.wx = this.wy = this.wz = 0;
    this.state = "rest";
    this.y = this.course.height(this.x, this.z) + BALL_R;
    this.surface = this.course.surface(this.x, this.z);
    this.events.push({ type: "stop", surface: this.surface });
  }
}
