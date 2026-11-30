// Data shape for one hole. World units are metres. The tee is near the origin
// and holes play roughly towards -Z (straight "into the screen").

export type Vec2 = [x: number, z: number];

export interface Bunker {
  center: Vec2;
  rx: number;
  rz: number;
  /** Rotation in radians. */
  rot?: number;
  depth?: number;
}

export interface WindDef {
  /** Direction the wind blows TOWARDS, radians (0 = -Z, PI/2 = +X). */
  dir: number;
  /** Base speed in m/s (scaled by difficulty). */
  speed: number;
}

export interface HoleDef {
  id: number;
  name: string;
  par: 3 | 4 | 5;
  /** One-line flavour text for flyovers / scorecards. */
  tagline: string;
  seed: number;
  tee: Vec2;
  /** Tee box facing angle is derived from the first fairway segment. */
  pin: Vec2;
  /** Fairway centreline from tee towards green. */
  fairway: Vec2[];
  fairwayWidth: number;
  green: { center: Vec2; rx: number; rz: number; rot?: number };
  bunkers: Bunker[];
  /** Terrain below this height becomes water (and a water plane is drawn). */
  waterLevel?: number;
  /** Terrain above this height becomes snow. */
  snowLine?: number;
  /** Snowfields that cover even the fairway (a hazard). */
  snowPatches?: Bunker[];
  /**
   * Cliff / ridge holes: landing more than this many metres below the
   * fairway line counts as out of bounds (the ball fell off the mountain).
   */
  oobDrop?: number;
  /** Height of a sea of clouds drawn below the course. */
  cloudLevel?: number;
  /** Rectangle the ball must stay inside (x0, z0, x1, z1); outside = out of bounds. */
  playBounds: [number, number, number, number];
  /**
   * Hand-sculpted base height (before noise). Gets fairway/green
   * distance helpers so holes can carve valleys, cliffs and ridges.
   */
  base: (x: number, z: number, h: SculptHelpers) => number;
  /** Amplitude of rolling hills away from the playing lines. */
  hills: number;
  /** 0 = sunrise, 0.5 = midday, 1 = sunset. */
  timeOfDay: number;
  wind: WindDef;
  /** Tree density multiplier in the rough. */
  trees: number;
}

export interface SculptHelpers {
  /** Distance to the fairway centreline. */
  distFairway: number;
  /** Progress 0..1 along the fairway at the nearest point. */
  along: number;
  /** Distance to the green centre. */
  distGreen: number;
}
