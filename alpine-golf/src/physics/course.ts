// The playable "truth" for one hole: height, slope and surface at any point.
// Rendering and physics both read from here so the ball always sits exactly
// where the ground looks like it is.

import type { HoleDef, SculptHelpers, Vec2 } from "../holes/types.ts";
import { Noise2D, clamp, lerp, smoothstep } from "../scene/noise.ts";

export type Surface =
  | "tee" | "fairway" | "rough" | "bunker" | "green" | "fringe"
  | "water" | "snow" | "rock";

export const SURFACE_LABEL: Record<Surface, string> = {
  tee: "Tee", fairway: "Fairway", rough: "Rough", bunker: "Bunker", green: "Green",
  fringe: "Fringe", water: "Water", snow: "Snow", rock: "Rock",
};

interface Seg { ax: number; az: number; dx: number; dz: number; len2: number; len: number; start: number }

export class Course {
  readonly def: HoleDef;
  readonly noise: Noise2D;
  private segs: Seg[] = [];
  private totalLen = 0;
  private greenH = 0;
  private teeH = 0;
  private greenTilt: Vec2;
  /** Unit vector of the tee box / first shot. */
  readonly teeDir: Vec2;
  /** World bounds of the detailed terrain mesh. */
  readonly extent: [number, number, number, number];
  /** Terrain height sampled along the fairway line (for cliff drops). */
  private lineH: Float32Array = new Float32Array(0);

  constructor(def: HoleDef) {
    this.def = def;
    this.noise = new Noise2D(def.seed);
    const pts: Vec2[] = [def.tee, ...def.fairway];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const dx = pts[i + 1][0] - ax;
      const dz = pts[i + 1][1] - az;
      const len2 = dx * dx + dz * dz;
      const len = Math.sqrt(len2);
      this.segs.push({ ax, az, dx, dz, len2, len, start: this.totalLen });
      this.totalLen += len;
    }
    const f = def.fairway[0];
    const tl = Math.hypot(f[0] - def.tee[0], f[1] - def.tee[1]) || 1;
    this.teeDir = [(f[0] - def.tee[0]) / tl, (f[1] - def.tee[1]) / tl];

    const [gx, gz] = def.green.center;
    this.greenH = def.base(gx, gz, this.sculpt(gx, gz));
    this.teeH = def.base(def.tee[0], def.tee[1], this.sculpt(def.tee[0], def.tee[1])) + 0.5;
    // A gentle, readable tilt on every green (0.8–1.8 %), direction from the seed.
    const a = this.noise.noise(def.seed * 0.37, 3.1) * Math.PI * 2;
    const s = 0.008 + (this.noise.noise(5.3, def.seed * 0.11) * 0.5 + 0.5) * 0.01;
    this.greenTilt = [Math.cos(a) * s, Math.sin(a) * s];

    if (def.oobDrop !== undefined) {
      const n = 96;
      this.lineH = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const [px, pz] = this.pointAlong(i / (n - 1));
        this.lineH[i] = this.height(px, pz);
      }
    }

    const [x0, z0, x1, z1] = def.playBounds;
    const m = 140;
    this.extent = [Math.min(x0, x1) - m, Math.min(z0, z1) - m, Math.max(x0, x1) + m, Math.max(z0, z1) + m];
  }

  /** Point on the fairway line at progress t (0..1). */
  pointAlong(t: number): [number, number] {
    const d = clamp(t, 0, 1) * this.totalLen;
    for (const s of this.segs) {
      if (d <= s.start + s.len || s === this.segs[this.segs.length - 1]) {
        const k = clamp((d - s.start) / s.len, 0, 1);
        return [s.ax + s.dx * k, s.az + s.dz * k];
      }
    }
    return [this.def.tee[0], this.def.tee[1]];
  }

  /** True when a spot is far below the fairway line: the ball fell off a cliff or ridge. */
  isDrop(x: number, z: number, h: number): boolean {
    if (this.def.oobDrop === undefined) return false;
    const [gx, gz] = this.def.green.center;
    const sc = this.sculpt(x, z);
    let ref: number;
    if (this.greenE(x, z) < 1.6 || Math.hypot(x - gx, z - gz) < sc.distFairway) {
      ref = this.greenH;
    } else {
      const f = sc.along * (this.lineH.length - 1);
      const i = Math.min(Math.floor(f), this.lineH.length - 2);
      ref = this.lineH[i] + (this.lineH[i + 1] - this.lineH[i]) * (f - i);
    }
    return h < ref - this.def.oobDrop;
  }

  /** Inside one of the hole's snowfields? */
  inSnowPatch(x: number, z: number): boolean {
    for (const b of this.def.snowPatches ?? []) {
      const r = b.rot ?? 0;
      const dx = x - b.center[0], dz = z - b.center[1];
      const c = Math.cos(r), s = Math.sin(r);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const wob = 1 + 0.18 * this.noise.noise(x * 0.06 + 70, z * 0.06);
      if (Math.sqrt((lx / b.rx) ** 2 + (lz / b.rz) ** 2) * wob < 1) return true;
    }
    return false;
  }

  /** Distance to the fairway line and progress along it. */
  sculpt(x: number, z: number): SculptHelpers {
    let best = Infinity, along = 0;
    for (const s of this.segs) {
      let t = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.len2;
      t = clamp(t, 0, 1);
      const px = s.ax + s.dx * t - x;
      const pz = s.az + s.dz * t - z;
      const d = px * px + pz * pz;
      if (d < best) { best = d; along = (s.start + s.len * t) / this.totalLen; }
    }
    const [gx, gz] = this.def.green.center;
    return { distFairway: Math.sqrt(best), along, distGreen: Math.hypot(x - gx, z - gz) };
  }

  /** Normalised elliptical distance to the green edge (1 = on the edge). */
  greenE(x: number, z: number): number {
    const g = this.def.green;
    const r = g.rot ?? 0;
    const dx = x - g.center[0], dz = z - g.center[1];
    const c = Math.cos(r), s = Math.sin(r);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const wob = 1 + 0.06 * this.noise.noise(x * 0.15, z * 0.15);
    return Math.sqrt((lx / g.rx) ** 2 + (lz / g.rz) ** 2) * wob;
  }

  /** Smallest normalised bunker distance (<1 inside) and the bunker's depth. */
  bunkerE(x: number, z: number): [number, number] {
    let best = Infinity, depth = 0.7;
    for (const b of this.def.bunkers) {
      const r = b.rot ?? 0;
      const dx = x - b.center[0], dz = z - b.center[1];
      const c = Math.cos(r), s = Math.sin(r);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const wob = 1 + 0.14 * this.noise.noise(x * 0.22 + 40, z * 0.22);
      const e = Math.sqrt((lx / b.rx) ** 2 + (lz / b.rz) ** 2) * wob;
      if (e < best) { best = e; depth = b.depth ?? 0.7; }
    }
    return [best, depth];
  }

  teeLocal(x: number, z: number): [number, number] {
    const [tx, tz] = this.def.tee;
    const [dx, dz] = this.teeDir;
    const rx = x - tx, rz = z - tz;
    return [rx * -dz + rz * dx, rx * dx + rz * dz]; // [side, forward]
  }

  isTee(x: number, z: number): boolean {
    const [side, fwd] = this.teeLocal(x, z);
    return Math.abs(side) < 6 && fwd > -9 && fwd < 5;
  }

  height(x: number, z: number): number {
    const def = this.def;
    const sc = this.sculpt(x, z);
    let h = def.base(x, z, sc);
    const halfW = def.fairwayWidth * 0.5;
    const play = smoothstep(halfW * 0.6, halfW + 45, sc.distFairway);
    const n = this.noise;
    h += n.fbm(x * 0.0075, z * 0.0075, 4) * def.hills * (0.18 + 0.82 * play);
    h += n.fbm(x * 0.035 + 11, z * 0.035, 2) * 0.45 * (0.35 + 0.65 * play);
    h += n.ridged(x * 0.004 + 7, z * 0.004, 3) * def.hills * 2.2 * smoothstep(halfW + 30, halfW + 220, sc.distFairway);

    // Greens: a smooth plane with a tilt and soft undulations.
    const ge = this.greenE(x, z);
    if (ge < 2.2) {
      const [gx, gz] = def.green.center;
      const gh = this.greenH + (x - gx) * this.greenTilt[0] + (z - gz) * this.greenTilt[1]
        + n.fbm(x * 0.05 + 3, z * 0.05, 2) * 0.16;
      h = lerp(gh, h, smoothstep(1.05, 2.1, ge));
    }
    // Tee box: flat, slightly raised.
    const [side, fwd] = this.teeLocal(x, z);
    const te = Math.max(Math.abs(side) / 6, fwd > 0 ? fwd / 5 : -fwd / 9);
    if (te < 2.4) h = lerp(this.teeH, h, smoothstep(1.0, 2.4, te));
    // Bunkers: a soft bowl.
    const [be, depth] = this.bunkerE(x, z);
    if (be < 1.25) {
      const k = 1 - smoothstep(0.0, 1.12, be);
      h -= depth * Math.sqrt(k) + (be < 1.12 && be > 0.95 ? 0.08 : 0);
    }
    return h;
  }

  /** Unit surface normal via central differences. */
  normal(x: number, z: number, out: { x: number; y: number; z: number }, eps = 0.25) {
    const hx = this.height(x + eps, z) - this.height(x - eps, z);
    const hz = this.height(x, z + eps) - this.height(x, z - eps);
    let nx = -hx, ny = 2 * eps, nz = -hz;
    const l = Math.hypot(nx, ny, nz);
    nx /= l; ny /= l; nz /= l;
    out.x = nx; out.y = ny; out.z = nz;
    return out;
  }

  surface(x: number, z: number, h = this.height(x, z), slope?: number): Surface {
    const def = this.def;
    const ge = this.greenE(x, z);
    if (ge <= 1) return "green";
    const [be] = this.bunkerE(x, z);
    if (be <= 1) return "bunker";
    if (ge <= 1 + 2.2 / Math.min(def.green.rx, def.green.rz)) return "fringe";
    if (this.isTee(x, z)) return "tee";
    if (def.waterLevel !== undefined && h < def.waterLevel) return "water";
    if (this.inSnowPatch(x, z)) return "snow";
    if (slope === undefined) {
      const hx = this.height(x + 0.5, z) - h;
      const hz = this.height(x, z + 0.5) - h;
      slope = Math.hypot(hx, hz) / 0.5;
    }
    // Cliffs and steep banks are rock, whatever else is painted there.
    if (slope > 0.85) return "rock";
    const sc = this.sculpt(x, z);
    const edge = this.noise.noise(x * 0.05, z * 0.05) * 2.2;
    if (sc.distFairway < def.fairwayWidth * 0.5 + edge && sc.along > 0.02 && slope < 0.45) return "fairway";
    if (def.snowLine !== undefined && h > def.snowLine + this.noise.noise(x * 0.03, z * 0.03) * 8) return "snow";
    return "rough";
  }

  inBounds(x: number, z: number): boolean {
    const [x0, z0, x1, z1] = this.def.playBounds;
    return x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && z >= Math.min(z0, z1) && z <= Math.max(z0, z1);
  }

  get pinHeight(): number {
    return this.height(this.def.pin[0], this.def.pin[1]);
  }

  get teeHeight(): number {
    return this.teeH;
  }

  get length(): number {
    return this.totalLen + Math.hypot(
      this.def.pin[0] - this.def.fairway[this.def.fairway.length - 1][0],
      this.def.pin[1] - this.def.fairway[this.def.fairway.length - 1][1],
    );
  }
}
