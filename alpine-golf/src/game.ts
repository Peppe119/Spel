// Core round logic: aiming, shot power, swinging, ball flight, camera and scoring.

import * as THREE from "three";
import { BallSim, SURFACES } from "./physics/ball.ts";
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

/** Seconds for the swing meter to go 0 → 100 % → 0. */
const SWING_PERIOD = 2.0;
/** A release sooner than this counts as an accidental tap and is ignored. */
const TAP_GUARD = 0.15;

/** Meter position (0..1) after `t` seconds of holding: up to 100 % and back. */
function meterAt(t: number): number {
  const ph = (t % SWING_PERIOD) / SWING_PERIOD;
  return ph < 0.5 ? ph * 2 : 2 - ph * 2;
}

const WHITE = new THREE.Color(0xffffff);
const ROLL = new THREE.Color(0x8fd3f4);
const SINK = new THREE.Color(0x7dffa0);
const STOP = new THREE.Color(0xffd166);

interface Preview {
  /** Where the ball first touches down (full shots only). */
  land: THREE.Vector3 | null;
  /** Where the ball comes to rest. */
  end: THREE.Vector3 | null;
  holed: boolean;
  carry: number;
  total: number;
}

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
  /** Strength the player has chosen for this shot (0..1). */
  private shotPower = 1;
  /** How far the swing meter has filled. */
  private power = 0;
  private swingT = 0;
  private swingStart = 0;
  private stroke = 1;
  private lastSpot = new THREE.Vector2();
  private phaseT = 0;
  private time = 0;
  private keys = new Set<string>();
  private previewDirty = true;
  private previewAge = 0;
  private preview: Preview = { land: null, end: null, holed: false, carry: 0, total: 0 };
  private lookAhead = false;
  private camLook = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private ballPos = new THREE.Vector3();
  private dragX: number | null = null;
  private usedControls = false;
  private holeIndex = 0;
  private holes: HoleDef[];
  /** Strokes per hole this round (undefined = not finished yet). */
  private scores: (number | undefined)[] = [];
  private loading = false;
  private setLoading: (text: string | null) => void;
  private sim!: BallSim;

  constructor(world: World, overlay: HTMLElement, holes: HoleDef[], setLoading: (text: string | null) => void) {
    this.world = world;
    this.holes = holes;
    this.setLoading = setLoading;
    this.hud = new Hud(overlay);
    this.ballView = new BallView(world.scene);
    this.pin = new PinView(world.scene);
    this.aim = new AimView(world.scene);
    this.hud.on("prev", () => this.changeClub(1));
    this.hud.on("next", () => this.changeClub(-1));
    this.hud.on("minus", () => this.nudgePower(-this.powerStep()));
    this.hud.on("plus", () => this.nudgePower(this.powerStep()));
    this.hud.on("look", () => this.toggleLook());
    this.hud.on("holePrev", () => this.jumpHole(-1));
    this.hud.on("holeNext", () => this.jumpHole(1));
    this.bindInput();
  }

  /** Builds the hole (heavy) and puts the ball on the tee. */
  /** Shows the loading screen, builds the hole (heavy), then tees up. */
  async loadHole(index: number) {
    if (this.loading) return;
    this.loading = true;
    const def = this.holes[index];
    this.setLoading(`Hole ${def.id} · ${def.name}`);
    // Let the loading screen paint before the heavy work.
    await new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 220)));
    this.buildHole(index);
    this.world.renderer.compile(this.world.scene, this.world.camera);
    this.setLoading(null);
    this.loading = false;
    const c = this.course;
    this.hud.toast(`Hole ${def.id} · Par ${def.par} · ${Math.round(c.length)} m`, 2600);
  }

  private buildHole(index: number) {
    if (index === 0 && this.scores.every((s) => s !== undefined) && this.scores.length) this.scores = [];
    this.holeIndex = index;
    this.scores[index] = undefined;
    const def = this.holes[index];
    this.course = new Course(def);
    this.world.loadHole(this.course);
    if (!this.ball) {
      this.ball = new BallSim(this.course);
      this.sim = new BallSim(this.course);
    } else {
      this.ball.setCourse(this.course);
      this.sim.setCourse(this.course);
    }
    const ws = def.wind.speed;
    this.ball.windX = this.sim.windX = Math.sin(def.wind.dir) * ws;
    this.ball.windZ = this.sim.windZ = -Math.cos(def.wind.dir) * ws;
    const [px, pz] = def.pin;
    this.pin.place(px, this.course.pinHeight, pz);
    this.stroke = 1;
    this.hud.setHole(def.id, def.par, def.name, this.holes.length);
    this.hud.setStroke(1);
    this.hud.setTotal(this.toPar());
    this.ball.place(def.tee[0], def.tee[1]);
    this.aimYaw = Math.atan2(this.course.teeDir[0], -this.course.teeDir[1]);
    this.clubIdx = def.par >= 4 ? 0 : suggestClub(this.distToPin(), false);
    this.startAim(true);
  }

  /** Score relative to par over the finished holes. */
  private toPar(): number {
    let t = 0;
    this.scores.forEach((s, i) => { if (s !== undefined) t += s - this.holes[i].par; });
    return t;
  }

  /** Practice: jump to another hole. */
  private jumpHole(delta: number) {
    if (this.loading || this.phase === "flight") return;
    void this.loadHole((this.holeIndex + delta + this.holes.length) % this.holes.length);
  }

  private distToPin(): number {
    const [px, pz] = this.course.def.pin;
    return Math.hypot(this.ball.x - px, this.ball.z - pz);
  }

  private get club() {
    return CLUBS[this.clubIdx];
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
      this.clubIdx = suggestClub(this.distToPin(), onGreen || (this.ball.surface === "fringe" && this.distToPin() < 20));
    }
    if (this.stroke === 1 && this.course.def.par >= 4) {
      this.shotPower = 1;
      this.updatePreview();
    } else {
      this.autoPower();
      // Uphill or into the wind: if full power still comes up short, take more club.
      while (!this.club.putter && this.clubIdx > 0 && this.shotPower >= 1 && this.preview.carry < this.distToPin() * 0.93) {
        this.clubIdx--;
        this.autoPower();
      }
    }
    this.hud.setClub(this.club);
    this.hud.setPower(0, false);
    this.hud.setStroke(this.stroke);
    this.ballView.setTrailOpacity(0);
    this.lookAhead = false;
    this.hud.setLook(false);
    this.aim.setVisible(true);
    if (snapCamera) this.updateCamera(1, true);
  }

  /** A sensible starting strength: enough to reach the pin, never more than full. */
  private defaultPower(): number {
    const d = this.distToPin();
    const club = this.club;
    if (club.putter) {
      // Flat-green estimate: v² = 2·a·d, aiming 40 cm past the cup.
      const v = Math.sqrt(2 * SURFACES.green.roll * (d + 0.4));
      return clampPower(v / club.speed);
    }
    return clampPower(Math.min(1, d / club.carry));
  }

  /**
   * Pick the strength that carries the ball to the pin (or rolls a putt just
   * past it), by simulating the real shot a few times: elevation, wind and
   * slope are all accounted for. The player can still change it.
   */
  private autoPower() {
    const d = this.distToPin();
    const putt = !!this.club.putter;
    this.shotPower = this.defaultPower();
    for (let i = 0; i < 4; i++) {
      this.updatePreview();
      const got = putt ? this.preview.total : this.preview.carry;
      if (got < 0.5) break;
      // Distance grows with speed² for soft shots and putts, ~speed for full shots.
      const ratio = Math.min(2, Math.max(0.5, (putt ? d + 0.4 : d * 0.97) / got));
      if (Math.abs(ratio - 1) < 0.015) break;
      const next = clampPower(this.shotPower * (putt || got < 60 ? Math.sqrt(ratio) : ratio));
      if (next === this.shotPower) break;
      this.shotPower = next;
    }
    this.updatePreview();
  }

  private powerStep(): number {
    return this.club.putter ? 0.02 : 0.05;
  }

  private nudgePower(delta: number) {
    if (this.phase !== "aim") return;
    this.shotPower = clampPower(this.shotPower + delta);
    this.previewDirty = true;
    this.usedControls = true;
  }

  private changeClub(delta: number) {
    if (this.phase !== "aim") return;
    this.clubIdx = (this.clubIdx + delta + CLUBS.length) % CLUBS.length;
    this.autoPower();
    this.hud.setClub(this.club);
  }

  private toggleLook() {
    if (this.phase !== "aim") return;
    this.lookAhead = !this.lookAhead;
    this.hud.setLook(this.lookAhead);
    this.usedControls = true;
  }

  private bindInput() {
    const canvas = this.world.renderer.domElement;
    window.addEventListener("keydown", (e) => {
      if (e.code === "ArrowUp" || e.code === "ArrowDown" || e.code === "Space") e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === "KeyQ") this.changeClub(1);
      if (e.code === "KeyE") this.changeClub(-1);
      if (e.code === "KeyF" || e.code === "KeyV") this.toggleLook();
      if (e.code === "Escape" && this.lookAhead) this.toggleLook();
      if (e.code === "Space") this.beginSwing(e.timeStamp);
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (e.code === "Space") this.releaseSwing(e.timeStamp);
    });
    window.addEventListener("blur", () => this.keys.clear());
    canvas.addEventListener("pointerdown", (e) => { canvas.focus(); this.dragX = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", (e) => {
      if (this.dragX === null || this.phase !== "aim") return;
      const dx = e.clientX - this.dragX;
      this.dragX = e.clientX;
      this.aimYaw += dx * 0.0035 * (this.club.putter ? 0.35 : 1);
      this.previewDirty = true;
      this.usedControls = true;
    });
    const up = () => { this.dragX = null; };
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.nudgePower((e.deltaY < 0 ? 1 : -1) * (this.club.putter ? 0.01 : 0.02));
    }, { passive: false });
    // The power meter doubles as a touch swing button.
    const meter = this.hud.root.querySelector<HTMLElement>(".hud-meter")!;
    meter.addEventListener("pointerdown", (e) => { e.preventDefault(); this.beginSwing(e.timeStamp); });
    meter.addEventListener("pointerup", (e) => this.releaseSwing(e.timeStamp));
    meter.addEventListener("pointerleave", (e) => this.releaseSwing(e.timeStamp));
  }

  /** `at` is the input event's timestamp (same clock as performance.now). */
  private beginSwing(at = performance.now()) {
    if (this.phase !== "aim") return;
    if (this.previewDirty) this.updatePreview();
    this.phase = "swing";
    this.swingT = 0;
    this.swingStart = at;
    this.power = 0;
    this.usedControls = true;
  }

  private releaseSwing(at = performance.now()) {
    if (this.phase !== "swing") return;
    // Judge the release by when the key actually went up, not when we got to it.
    this.swingT = (at - this.swingStart) / 1000;
    if (this.swingT < TAP_GUARD) {
      // A quick tap: ignore it, the ball stays put and no stroke is counted.
      this.phase = "aim";
      this.hud.setPower(0, false);
      this.hud.toast("Tap ignored · hold Space to swing", 1200);
      return;
    }
    this.power = meterAt(this.swingT);
    const p = Math.max(0.03, this.power);
    const miss = p - this.shotPower;
    if (Math.abs(miss) <= 0.02) this.hud.toast("Perfect!", 1100);
    else this.hud.toast(`${miss > 0 ? "Too strong" : "Too weak"} ${miss > 0 ? "+" : "−"}${Math.round(Math.abs(miss) * 100)}%`, 1300);
    this.hit(p);
  }

  private hit(power: number) {
    const club = this.club;
    this.aim.setVisible(false);
    this.lookAhead = false;
    this.hud.setLook(false);
    this.ballView.clearTrail();
    this.ballView.setTrailOpacity(0.75);
    this.ball.launch(this.launchParams(power));
    this.phase = "flight";
    this.phaseT = 0;
    this.hud.setPower(power, false);
    if (club.putter) this.ballView.setTrailOpacity(0);
  }

  private launchParams(power: number) {
    const club = this.club;
    return {
      speed: club.speed * power,
      yaw: this.aimYaw,
      launchDeg: club.launch,
      backspin: club.spin * (0.5 + 0.5 * power),
      sidespin: 0,
    };
  }

  /** Test hook: hit the current club at a given power (0..1). */
  debugHit(power?: number) {
    if (this.phase === "aim") this.hit(power ?? this.shotPower);
  }

  /** Test hook: put the ball somewhere and start aiming. */
  debugPlace(x: number, z: number) {
    this.ball.place(x, z);
    this.stroke = 2;
    this.startAim(true);
  }

  debugHole(i: number) {
    return this.loadHole(i);
  }

  debugLook() {
    this.toggleLook();
  }

  get debugState() {
    return {
      phase: this.phase, stroke: this.stroke, x: this.ball.x, z: this.ball.z, surface: this.ball.surface,
      toPin: this.distToPin(), power: this.shotPower, club: this.club.short, preview: this.preview,
    };
  }

  update(dt: number) {
    if (this.loading || !this.course) return;
    this.time += dt;
    this.world.update(this.time);
    this.phaseT += dt;
    this.previewAge += dt;
    const club = this.club;

    if (this.phase === "aim") {
      let turn = 0;
      if (this.keys.has("ArrowLeft") || this.keys.has("KeyA")) turn -= 1;
      if (this.keys.has("ArrowRight") || this.keys.has("KeyD")) turn += 1;
      const fine = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
      if (turn) {
        this.aimYaw += turn * dt * (fine || club.putter ? 0.16 : 0.7);
        this.previewDirty = true;
        this.usedControls = true;
      }
      let pw = 0;
      if (this.keys.has("ArrowUp") || this.keys.has("KeyW")) pw += 1;
      if (this.keys.has("ArrowDown") || this.keys.has("KeyS")) pw -= 1;
      if (pw) this.nudgePower(pw * dt * (club.putter ? 0.18 : 0.4) * (fine ? 0.3 : 1));
      // Re-simulating the shot costs a few ms, so do it at most ~12 times a second.
      if (this.previewDirty && this.previewAge > 0.08) this.updatePreview();
    } else if (this.phase === "swing") {
      // The meter runs up to 100 % and back down again. The player has to
      // let go on the red line: the shot uses wherever the meter is.
      this.swingT = (performance.now() - this.swingStart) / 1000;
      this.power = meterAt(this.swingT);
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
        void this.loadHole((this.holeIndex + 1) % this.holes.length);
      }
    }

    // HUD.
    const surf = this.ball.surface;
    this.hud.setDistance(this.distToPin(), this.phase === "flight" && this.ball.state === "air" ? "In the air" : SURFACE_LABEL[surf]);
    const def = this.course.def;
    this.hud.setWind(def.wind.speed, def.wind.dir - this.aimYaw);
    this.hud.showHint(!this.usedControls);
    if (this.phase === "settle") this.ballView.setTrailOpacity(Math.max(0, 0.75 - this.phaseT * 0.7));
    const pv = this.preview;
    if (club.putter) {
      this.hud.setShotPlan(this.shotPower, pv.holed ? "Putt · drops!" : "Putt rolls", `${pv.total.toFixed(1)} m`);
    } else {
      this.hud.setShotPlan(this.shotPower, "Carry · total", `${Math.round(pv.carry)} · ${Math.round(pv.total)} m`);
    }

    this.updateCamera(dt, false);
    this.ballPos.set(this.ball.x, this.ball.y, this.ball.z);
    const gy = this.course.height(this.ball.x, this.ball.z);
    const cam = this.world.camera;
    this.ballView.update(this.ballPos, gy, cam, this.phase !== "holed");
    this.pin.update(this.time, def.wind.dir, def.wind.speed, cam.position.distanceTo(this.pin.group.position));
    if (pv.land) this.aim.setRing(pv.land, 1 + cam.position.distanceTo(pv.land) / 60, this.time);
    else this.aim.setRing(null, 1, this.time);
    if (pv.end) {
      const s = club.putter ? 0.16 + cam.position.distanceTo(pv.end) / 120 : 1 + cam.position.distanceTo(pv.end) / 80;
      this.aim.setEnd(pv.end, s, pv.holed ? SINK : club.putter ? STOP : ROLL);
    } else this.aim.setEnd(null, 1, ROLL);
    this.world.sky.follow(this.phase === "flight" ? this.ballPos : this.camLook);
  }

  /**
   * Simulate the chosen shot (with wind) from the ball's lie to show where it
   * lands and how it rolls out. On the green this traces the putt's break.
   */
  private updatePreview() {
    this.previewDirty = false;
    this.previewAge = 0;
    const club = this.club;
    const sim = this.sim;
    sim.place(this.ball.x, this.ball.z);
    sim.launch(this.launchParams(this.shotPower));
    const dirX = Math.sin(this.aimYaw), dirZ = -Math.cos(this.aimYaw);
    const dots: { p: THREE.Vector3; s: number; c: THREE.Color }[] = [];
    const arc: THREE.Vector3[] = [];
    const pv: Preview = { land: null, end: null, holed: false, carry: 0, total: 0 };
    const start = new THREE.Vector3(this.ball.x, this.ball.y, this.ball.z);

    if (!club.putter) {
      // A short dotted line off the ball so the aim is clear up close.
      for (let t = 2; t <= 26; t += 2) {
        const x = start.x + dirX * t, z = start.z + dirZ * t;
        dots.push({ p: new THREE.Vector3(x, this.course.height(x, z), z), s: 0.9 - t * 0.015, c: WHITE });
      }
    }

    // Flight.
    let k = 0;
    while (sim.state === "air" && k < 4000) {
      const ev = sim.step(1 / 120);
      if (k % 3 === 0) arc.push(new THREE.Vector3(sim.x, sim.y, sim.z));
      k++;
      for (const e of ev) if (e.type === "land" || e.type === "water" || e.type === "oob") pv.land = new THREE.Vector3(e.x, 0, e.z);
    }
    if (!club.putter) {
      if (!pv.land) pv.land = new THREE.Vector3(sim.x, 0, sim.z);
      pv.land.y = this.course.height(pv.land.x, pv.land.z);
      pv.carry = Math.hypot(pv.land.x - start.x, pv.land.z - start.z);
    }

    // Bounce and roll: drop a dot every so often along the path.
    const spacing = club.putter ? 0.22 : 1.6;
    let lx = sim.x, lz = sim.z;
    k = 0;
    while (sim.moving && k < 6000) {
      sim.step(1 / 120);
      k++;
      if (Math.hypot(sim.x - lx, sim.z - lz) >= spacing) {
        lx = sim.x; lz = sim.z;
        const gy = this.course.height(sim.x, sim.z);
        dots.push({ p: new THREE.Vector3(sim.x, Math.max(sim.y - 0.0214, gy), sim.z), s: club.putter ? 0.17 : 0.55, c: ROLL });
      }
    }
    pv.holed = sim.state === "holed";
    if (sim.state === "rest" || sim.state === "holed") {
      pv.end = new THREE.Vector3(sim.x, this.course.height(sim.x, sim.z), sim.z);
      pv.total = Math.hypot(sim.x - start.x, sim.z - start.z);
    } else {
      pv.total = pv.carry;
    }
    if (club.putter) {
      // Fade the putt line from white at the ball to the result colour.
      const n = dots.length;
      const endC = pv.holed ? SINK : STOP;
      dots.forEach((d, i) => { d.c = WHITE.clone().lerp(endC, n > 1 ? i / (n - 1) : 1); });
    }
    this.aim.setDots(dots);
    this.aim.setArc(arc);
    this.preview = pv;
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
    this.scores[this.holeIndex] = this.stroke;
    this.hud.setTotal(this.toPar());
    this.hud.toast(name, 3800, true);
    this.phase = "holed";
    this.phaseT = 0;
    if (this.holeIndex === this.holes.length - 1 && this.scores.filter((s) => s !== undefined).length === this.holes.length) {
      const total = this.scores.reduce<number>((a, s) => a + (s ?? 0), 0);
      const tp = this.toPar();
      window.setTimeout(() => this.hud.toast(`Round complete: ${total} (${fmtPar(tp)})`, 4000, false), 2200);
    }
  }

  private updateCamera(dt: number, snap: boolean) {
    const cam = this.world.camera;
    const club = this.club;
    const b = this.tmp.set(this.ball.x, this.ball.y, this.ball.z);
    const want = this.tmp2;
    const look = new THREE.Vector3();
    let k = 1 - Math.exp(-dt * 5);
    const dx = Math.sin(this.aimYaw), dz = -Math.cos(this.aimYaw);
    const aiming = this.phase === "aim" || this.phase === "swing";

    if (aiming && this.lookAhead) {
      const pv = this.preview;
      if (club.putter) {
        // High view behind the ball that shows the whole putt and its break.
        const end = pv.end ?? new THREE.Vector3(b.x + dx * 4, b.y, b.z + dz * 4);
        const len = Math.max(2, Math.hypot(end.x - b.x, end.z - b.z));
        const mx = (b.x + end.x) / 2, mz = (b.z + end.z) / 2;
        want.set(b.x - dx * (1.5 + len * 0.25), b.y + 2.5 + len * 0.45, b.z - dz * (1.5 + len * 0.25));
        look.set(mx, this.course.height(mx, mz), mz);
      } else {
        // Hover behind and above the landing spot, looking down at it.
        const target = pv.land ?? new THREE.Vector3(b.x + dx * 100, b.y, b.z + dz * 100);
        const end = pv.end ?? target;
        const mx = (target.x + end.x) / 2, mz = (target.z + end.z) / 2;
        want.set(target.x - dx * 32, target.y + 22, target.z - dz * 32);
        look.set(mx, this.course.height(mx, mz), mz);
      }
      k = 1 - Math.exp(-dt * 3);
    } else if (aiming || (this.phase === "settle" && this.phaseT > 0.6)) {
      const putt = !!club.putter;
      // Rise up when the target is far below (cliff tees) so you see over the edge.
      const below = !putt && this.preview.land ? Math.max(0, b.y - this.preview.land.y - 6) : 0;
      const back = putt ? 2.6 : 6.5 + below * 0.12;
      const up = putt ? 1.0 : 2.3 + below * 0.18;
      want.set(b.x - dx * back, b.y + up, b.z - dz * back);
      look.set(b.x + dx * (putt ? 4 : 30), b.y + (putt ? -0.3 : 1.5), b.z + dz * (putt ? 4 : 30));
      const land = this.preview.land;
      if (!putt && land && aiming) {
        // Tilt towards the landing area: down off a cliff tee, up a hill.
        const dist = Math.hypot(land.x - b.x, land.z - b.z);
        const ahead = Math.min(120, Math.max(30, dist * 0.45));
        const t = ahead / Math.max(dist, 1);
        const midY = b.y + (land.y - b.y) * t;
        look.set(b.x + dx * ahead, Math.min(b.y + 1.5 + ahead * 0.02, midY + 2 + ahead * 0.06), b.z + dz * ahead);
      }
      if (this.phase === "settle") k = 1 - Math.exp(-dt * 2.5);
    } else if (this.phase === "flight" || this.phase === "settle") {
      const hv = Math.hypot(this.ball.vx, this.ball.vz);
      if (this.phaseT < 0.35 && this.phase === "flight") {
        want.copy(cam.position);
      } else {
        const fx = hv > 0.5 ? this.ball.vx / hv : dx;
        const fz = hv > 0.5 ? this.ball.vz / hv : dz;
        const back = club.putter ? 3 : 14;
        want.set(b.x - fx * back, b.y + (club.putter ? 1.4 : 4.5), b.z - fz * back);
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

export function fmtPar(n: number): string {
  return n === 0 ? "E" : n > 0 ? `+${n}` : `${n}`;
}

function clampPower(p: number): number {
  return Math.min(1, Math.max(0.05, p));
}
