// Club table. Speeds are tuned (tools/tune.ts) so a full, pure strike in still
// air on flat ground carries roughly `carry` metres.

export interface Club {
  id: string;
  name: string;
  short: string;
  /** Approximate full-power carry (m), shown in the HUD. */
  carry: number;
  /** Ball speed at full power (m/s). */
  speed: number;
  /** Launch angle (degrees). */
  launch: number;
  /** Backspin (rpm). */
  spin: number;
  /** 0..1, how forgiving the club is. */
  accuracy: number;
  putter?: boolean;
}

export const CLUBS: Club[] = [
  { id: "dr", name: "Driver", short: "DR", carry: 230, speed: 70.0, launch: 11.5, spin: 2600, accuracy: 0.72 },
  { id: "3w", name: "3-Wood", short: "3W", carry: 205, speed: 59.0, launch: 12.5, spin: 3400, accuracy: 0.78 },
  { id: "5i", name: "5-Iron", short: "5i", carry: 170, speed: 47.3, launch: 15, spin: 5000, accuracy: 0.84 },
  { id: "7i", name: "7-Iron", short: "7i", carry: 145, speed: 40.4, launch: 19, spin: 6500, accuracy: 0.88 },
  { id: "9i", name: "9-Iron", short: "9i", carry: 120, speed: 35.0, launch: 24, spin: 8000, accuracy: 0.92 },
  { id: "pw", name: "Pitching Wedge", short: "PW", carry: 100, speed: 31.1, launch: 28, spin: 9000, accuracy: 0.94 },
  { id: "sw", name: "Sand Wedge", short: "SW", carry: 70, speed: 25.7, launch: 35, spin: 10000, accuracy: 0.95 },
  { id: "pt", name: "Putter", short: "PT", carry: 20, speed: 4.7, launch: 0, spin: 0, accuracy: 1, putter: true },
];

/** Pick the shortest club that still reaches `dist` metres. */
export function suggestClub(dist: number, onGreen: boolean): number {
  if (onGreen) return CLUBS.length - 1;
  for (let i = CLUBS.length - 2; i >= 0; i--) {
    if (CLUBS[i].carry >= dist * 0.97) return i;
  }
  return 0;
}
