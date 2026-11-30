// Core round logic: aiming, swinging, ball flight, camera and scoring.

import * as THREE from "three";
import { BallSim } from "./physics/ball.ts";
import { CLUBS, suggestClub } from "./physics/clubs.ts";
import { Course, SURFACE_LABEL } from "./physics/course.ts";
import type { HoleDef } from "./holes/types.ts";
import { AimView, BallView, PinView } from "./scene/props.ts";
import type { World } from "./scene/world.ts";
import { Hud } from "./ui/hud.ts";

type Phase = "aim" | "swing" | "flight" | "settle" | "holed";

const SCORE_NAMES: Record<number, string> = {
  [-4]: "Condor!", [-3]: "Albatross!", [-2]: "Eagle!", [-1]: "Birdie!", 0: "Par", 1: "Bogey", 2: "Double Bogey", 3: "Triple Bogey",
};

export class Game {
  private world: World;
  private hud: Hud;
  private course!: Course;
  private ball!: BallSim;
  private ballView: BallView;
  private pin: PinView;
  private aim: AimView;
  private phase: Phase = "aim";
  private aimYaw = 0;
  private clubIdx = 0;
  private power = 0;
  private swingT = 0;
  private stroke = 1;
  private lastSpot = new THREE.Vector2();
  private phaseT = 0;
  private time = 0;
  private keys = new Set<string>();
  private previewDirty = true;
  private previewLand: THREE.Vector3 | null = null;
  private camLook = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private ballPos = new THREE.Vector3();
  private dragX: number | null = null;
  private usedControls = false;
  private holeIndex = 0;
  private holes: HoleDef[];

  constructor(world: World, overlay: HTMLElement, holes: HoleDef[]) {
    this.world = world;
    this.holes = holes;
    this.hud = new Hud(overlay);
    this.ballView = new BallView(world.scene);
    this.pin = new PinView(world.scene);
    this.aim = new AimView(world.scene);
    this.hud.on("prev", () => this.changeClub(1));
    this.hud.on("next", () => this.changeClub(-1));
    this.bindInput();
  }

  /** Builds the hole (heavy) and puts the ball on the tee. */
  loadHole(index: number) {
    this.holeIndex = index;
    const def = this.holes[index];
    this.course = new Course(def);
    this.world.loadHole(this.course);
    if (!this.ball) this.ball = new BallSim(this.course);
    else this.ball.setCourse(this.course);
    const ws = def.wind.speed;
    this.ball.windX = Math.sin(def.wind.dir) * ws;
    this.ball.windZ = -Math.cos(def.wind.dir) * ws;
    const [px, pz] = def.pin;
    this.pin.place(px, this.course.pinHeight, pz);
    this.stroke = 1;
    this.hud.setHole(def.id, def.par, def.name);
    this.hud.setStroke(1);
    this.ball.place(def.tee[0], def.tee[1]);
    this.aimYaw = Math.atan2(this.course.teeDir[0], -this.course.teeDir[1]);
    this.clubIdx = suggestClub(this.distToPin(), false);
    if (def.par >= 4) this.clubIdx = 0;
    this.startAim(true);
  }

  private distToPin(): number {
    const [px, pz] = this.course.def.pin;
    return Math.hypot(this.ball.x - px, this.ball.z - pz);
  }

  private startAim(snapCamera = false) {
    this.phase = "aim";
    this.phaseT = 0;
    this.power = 0;
    this.lastSpot.set(this.ball.x, this.ball.z);
    const onGreen = this.ball.surface === "green";
    if (this.stroke > 1 || onGreen) {
      const [px, pz] = this.course.def.pin;
      this.aimYaw = Math.atan2(px - this.ball.x, -(pz - this.ball.z));
      this.clubIdx = suggestClub(this.distToPin(), onGreen || (this.ball.surface === "fringe" && this.distToPin() < 12));
    }
    this.hud.setClub(CLUBS[this.clubIdx]);
    this.hud.setPower(0, false);
    this.hud.setStroke(this.stroke);
    this.ballView.setTrailOpacity(0);
    this.previewDirty = true;
    this.aim.setVisible(true);
    if (snapCamera) this.updateCamera(1, true);
  }

  private changeClub(delta: number) {
    if (this.phase !== "aim") return;
    this.clubIdx = (this.clubIdx + delta + CLUBS.length) % CLUBS.length;
    this.hud.setClub(CLUBS[this.clubIdx]);
    this.previewDirty = true;
  }

  private bindInput() {
    const canvas = this.world.renderer.domElement;
    window.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === "KeyQ") this.changeClub(1);
      if (e.code === "KeyE") this.changeClub(-1);
      if (e.code === "Space") { e.preventDefault(); this.beginSwing(); }
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (e.code === "Space") this.releaseSwing();
    });
    window.addEventListener("blur", () => this.keys.clear());
    canvas.addEventListener("pointerdown", (e) => { canvas.focus(); this.dragX = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", (e) => {
      if (this.dragX === null || this.phase !== "aim") return;
      const dx = e.clientX - this.dragX;
      this.dragX = e.clientX;
      this.aimYaw += dx * 0.0035 * (CLUBS[this.clubIdx].putter ? 0.4 : 1);
      this.previewDirty = true;
      this.usedControls = true;
    });
    const up = () => { this.dragX = null; };
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    // The power meter doubles as a touch swing button.
    const meter = this.hud.root.querySelector<HTMLElement>(".hud-meter")!;
    meter.addEventListener("pointerdown", (e) => { e.preventDefault(); this.beginSwing(); });
    meter.addEventListener("pointerup", () => this.releaseSwing());
    meter.addEventListener("pointerleave", () => this.releaseSwing());
  }

  private beginSwing() {
    if (this.phase !== "aim") return;
    this.phase = "swing";
    this.swingT = 0;
    this.usedControls = true;
  }

  private releaseSwing() {
    if (this.phase !== "swing") return;
    this.hit(Math.max(0.03, this.power));
  }

  private hit(power: number) {
    const club = CLUBS[this.clubIdx];
    this.aim.setVisible(false);
    this.ballView.clearTrail();
    this.ballView.setTrailOpacity(0.75);
    this.ball.launch({
      speed: club.speed * power,
      yaw: this.aimYaw,
      launchDeg: club.launch,
      backspin: club.spin * (0.5 + 0.5 * power),
      sidespin: 0,
    });
    this.phase = "flight";
    this.phaseT = 0;
    this.hud.setPower(power, false);
  }

  /** Test hook: hit the current club at a given power (0..1). */
  debugHit(power: number) {
    if (this.phase === "aim") this.hit(power);
  }

  get debugState() {
    return { phase: this.phase, stroke: this.stroke, x: this.ball.x, z: this.ball.z, surface: this.ball.surface, toPin: this.distToPin() };
  }

  update(dt: number) {
    this.time += dt;
    this.phaseT += dt;
    const club = CLUBS[this.clubIdx];

    if (this.phase === "aim") {
      let turn = 0;
      if (this.keys.has("ArrowLeft") || this.keys.has("KeyA")) turn -= 1;
      if (this.keys.has("ArrowRight") || this.keys.has("KeyD")) turn += 1;
      if (turn) {
        const fine = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || club.putter;
        this.aimYaw += turn * dt * (fine ? 0.18 : 0.75);
        this.previewDirty = true;
        this.usedControls = true;
      }
      if (this.previewDirty) this.updatePreview();
    } else if (this.phase === "swing") {
      this.swingT += dt;
      // Up to full power in 1.1 s, then back down.
      const period = 2.2;
      const ph = (this.swingT % period) / period;
      this.power = ph < 0.5 ? ph * 2 : 2 - ph * 2;
      this.hud.setPower(this.power, true);
    } else if (this.phase === "flight") {
      const events = this.ball.step(dt);
      if (this.ball.state === "air") {
        this.ballPos.set(this.ball.x, this.ball.y, this.ball.z);
        this.ballView.pushTrail(this.ballPos);
      }
      for (const e of events) {
        if (e.type === "holed") this.onHoled();
        else if (e.type === "water") this.onPenalty("Splash! +1 penalty stroke");
        else if (e.type === "oob") this.onPenalty("Out of bounds! +1 penalty stroke");
        else if (e.type === "lip") this.hud.toast("Lipped out!", 1200);
      }
      if (this.phase === "flight" && this.ball.state === "rest") {
        this.phase = "settle";
        this.phaseT = 0;
      }
    } else if (this.phase === "settle") {
      if (this.phaseT > 1.1) {
        this.stroke++;
        this.startAim();
      }
    } else if (this.phase === "holed") {
      if (this.phaseT > 4.5) {
        this.loadHole((this.holeIndex + 1) % this.holes.length);
      }
    }

    // HUD.
    const surf = this.ball.surface;
    this.hud.setDistance(this.distToPin(), SURFACE_LABEL[surf]);
    const def = this.course.def;
    this.hud.setWind(def.wind.speed, def.wind.dir - this.aimYaw);
    this.hud.showHint(!this.usedControls);
    if (this.phase === "flight") this.ballView.setTrailOpacity(0.75);
    else if (this.phase === "settle") this.ballView.setTrailOpacity(Math.max(0, 0.75 - this.phaseT * 0.7));

    this.updateCamera(dt, false);
    this.ballPos.set(this.ball.x, this.ball.y, this.ball.z);
    const gy = this.course.height(this.ball.x, this.ball.z);
    this.ballView.update(this.ballPos, gy, this.world.camera, this.phase !== "holed");
    this.pin.update(this.time, def.wind.dir, def.wind.speed, this.world.camera.position.distanceTo(this.pin.group.position));
    this.aim.setRing(this.previewLand, 1 + this.world.camera.position.distanceTo(this.previewLand ?? this.ballPos) / 60, this.time);
    this.world.sky.follow(this.phase === "flight" ? this.ballPos : this.camLook);
  }

  /** Simulate a full-power shot (no wind) to show where the club carries. */
  private updatePreview() {
    this.previewDirty = false;
    const club = CLUBS[this.clubIdx];
    const sim = new BallSim(this.course);
    sim.place(this.ball.x, this.ball.z);
    const dirX = Math.sin(this.aimYaw), dirZ = -Math.cos(this.aimYaw);
    const dots: THREE.Vector3[] = [];
    const arc: THREE.Vector3[] = [];
    if (club.putter) {
      const len = Math.min(Math.max(this.distToPin() + 1.5, 3), 22);
      for (let d = 0.6; d < len; d += 0.6) {
        const x = this.ball.x + dirX * d, z = this.ball.z + dirZ * d;
        dots.push(new THREE.Vector3(x, this.course.height(x, z) - 0.03, z));
      }
      this.aim.setDots(dots, 0.18);
      this.aim.setArc([]);
      this.previewLand = null;
      return;
    }
    sim.launch({ speed: club.speed, yaw: this.aimYaw, launchDeg: club.launch, backspin: club.spin, sidespin: 0 });
    let land: THREE.Vector3 | null = null;
    let k = 0;
    while (sim.state === "air" && k < 2400) {
      const ev = sim.step(1 / 120);
      if (k % 3 === 0) arc.push(new THREE.Vector3(sim.x, sim.y, sim.z));
      k++;
      for (const e of ev) if (e.type === "land" || e.type === "water" || e.type === "oob") land = new THREE.Vector3(sim.x, sim.y, sim.z);
    }
    if (!land) land = new THREE.Vector3(sim.x, this.course.height(sim.x, sim.z), sim.z);
    land.y = this.course.height(land.x, land.z);
    const dist = Math.hypot(land.x - this.ball.x, land.z - this.ball.z);
    const n = Math.min(this.aim.maxDots, Math.max(6, Math.floor(dist / 4)));
    for (let i = 1; i <= n; i++) {
      const t = (i / n) * Math.min(dist, 28);
      const x = this.ball.x + dirX * t, z = this.ball.z + dirZ * t;
      dots.push(new THREE.Vector3(x, this.course.height(x, z), z));
      if (t >= 28) break;
    }
    this.aim.setDots(dots, 0.9);
    this.aim.setArc(arc);
    this.previewLand = land;
  }

  private onPenalty(msg: string) {
    this.hud.toast(msg, 2200);
    this.stroke++; // penalty
    this.ball.place(this.lastSpot.x, this.lastSpot.y);
    this.phase = "settle";
    this.phaseT = -0.8;
  }

  private onHoled() {
    const par = this.course.def.par;
    const diff = this.stroke - par;
    const name = this.stroke === 1 ? "Hole in one!" : SCORE_NAMES[diff] ?? `+${diff}`;
    this.hud.toast(name, 3800, true);
    this.phase = "holed";
    this.phaseT = 0;
  }

  private updateCamera(dt: number, snap: boolean) {
    const cam = this.world.camera;
    const club = CLUBS[this.clubIdx];
    const b = this.tmp.set(this.ball.x, this.ball.y, this.ball.z);
    const want = this.tmp2;
    const look = new THREE.Vector3();
    let k = 1 - Math.exp(-dt * 5);

    if (this.phase === "aim" || this.phase === "swing" || (this.phase === "settle" && this.phaseT > 0.6)) {
      const dx = Math.sin(this.aimYaw), dz = -Math.cos(this.aimYaw);
      const putt = !!club.putter;
      const back = putt ? 2.6 : 6.5;
      const up = putt ? 1.0 : 2.3;
      want.set(b.x - dx * back, b.y + up, b.z - dz * back);
      look.set(b.x + dx * (putt ? 4 : 30), b.y + (putt ? -0.3 : 1.5), b.z + dz * (putt ? 4 : 30));
      if (this.phase === "settle") k = 1 - Math.exp(-dt * 2.5);
    } else if (this.phase === "flight" || this.phase === "settle") {
      const hv = Math.hypot(this.ball.vx, this.ball.vz);
      if (this.phaseT < 0.35 && this.phase === "flight") {
        want.copy(cam.position);
      } else {
        const dx = hv > 0.5 ? this.ball.vx / hv : Math.sin(this.aimYaw);
        const dz = hv > 0.5 ? this.ball.vz / hv : -Math.cos(this.aimYaw);
        const back = CLUBS[this.clubIdx].putter ? 3 : 14;
        want.set(b.x - dx * back, b.y + (CLUBS[this.clubIdx].putter ? 1.4 : 4.5), b.z - dz * back);
      }
      look.copy(b);
      k = 1 - Math.exp(-dt * 2.8);
    } else {
      // Holed: slow orbit around the pin.
      const a = this.phaseT * 0.35 + this.aimYaw + Math.PI;
      want.set(b.x + Math.sin(a) * 7, b.y + 2.4, b.z - Math.cos(a) * 7);
      look.copy(b);
      k = 1 - Math.exp(-dt * 1.5);
    }
    // Never go below the ground.
    const gh = this.course.height(want.x, want.z) + 0.6;
    if (want.y < gh) want.y = gh;
    if (snap) { cam.position.copy(want); this.camLook.copy(look); }
    else { cam.position.lerp(want, k); this.camLook.lerp(look, k); }
    cam.lookAt(this.camLook);
  }
}
