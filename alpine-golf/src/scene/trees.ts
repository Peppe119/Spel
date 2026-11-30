// Instanced alpine spruce forest. One draw call for the trees near the play
// area (with shadows) and one for the far forest (no shadows).

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Course } from "../physics/course.ts";
import type { HeightGrid } from "./terrain.ts";
import { mulberry32, smoothstep } from "./noise.ts";

function tint(g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex).convertSRGBToLinear();
  const n = g.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}

/** A 1 m tall spruce: trunk + three stacked cones. Scaled per instance. */
export function spruceGeometry(detail: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.025, 0.035, 0.2, 5).translate(0, 0.1, 0);
  parts.push(tint(trunk, 0x5a3e2b));
  const tiers = [
    { y: 0.12, h: 0.42, r: 0.2, c: 0x1f4a2c },
    { y: 0.38, h: 0.36, r: 0.15, c: 0x24573a },
    { y: 0.62, h: 0.38, r: 0.1, c: 0x2a6340 },
  ];
  for (const t of tiers) {
    const cone = new THREE.ConeGeometry(t.r, t.h, detail).translate(0, t.y + t.h / 2, 0);
    parts.push(tint(cone, t.c));
  }
  const merged = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  merged.computeVertexNormals();
  return merged;
}

export interface Forest {
  near: THREE.InstancedMesh;
  far: THREE.InstancedMesh;
  /** Tree trunks the ball can hit: x, z, radius, height. */
  colliders: Float32Array;
  dispose(): void;
}

export function buildForest(course: Course, farGrid: HeightGrid, nearCount: number, farCount: number, shadows: boolean): Forest {
  const def = course.def;
  const rnd = mulberry32(def.seed * 13 + 5);
  const n = course.noise;
  const [x0, z0, x1, z1] = course.extent;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const treeLine = (def.snowLine ?? 160) - 15;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  const geoNear = spruceGeometry(7);
  const geoFar = spruceGeometry(5);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  const halfW = def.fairwayWidth * 0.5;
  const [gx, gz] = def.green.center;
  const [tx, tz] = def.tee;

  // Near trees: clustered in the rough, never on the playing lines.
  const near = new THREE.InstancedMesh(geoNear, mat, Math.max(1, nearCount));
  const colliders: number[] = [];
  let placed = 0;
  for (let tries = 0; tries < nearCount * 30 && placed < nearCount; tries++) {
    const x = x0 + rnd() * (x1 - x0);
    const z = z0 + rnd() * (z1 - z0);
    const sc = course.sculpt(x, z);
    if (sc.distFairway < halfW + 10) continue;
    if (Math.hypot(x - gx, z - gz) < Math.max(def.green.rx, def.green.rz) + 22) continue;
    if (Math.hypot(x - tx, z - tz) < 18) continue;
    const cluster = n.fbm(x * 0.012 + 90, z * 0.012, 3);
    const want = smoothstep(-0.15, 0.45, cluster) * def.trees * smoothstep(halfW + 10, halfW + 40, sc.distFairway);
    if (rnd() > want) continue;
    const h = course.height(x, z);
    if (h > treeLine) continue;
    if (def.waterLevel !== undefined && h < def.waterLevel + 0.5) continue;
    const surf = course.surface(x, z, h);
    if (surf !== "rough") continue;
    const height = 9 + rnd() * 13;
    p.set(x, h - 0.3, z);
    q.setFromAxisAngle(up, rnd() * Math.PI * 2);
    s.set(height * (0.85 + rnd() * 0.3), height, height * (0.85 + rnd() * 0.3));
    m.compose(p, q, s);
    near.setMatrixAt(placed, m);
    col.setHSL(0.3 + rnd() * 0.06, 0.25 + rnd() * 0.2, 0.75 + rnd() * 0.35);
    near.setColorAt(placed, col);
    if (course.inBounds(x, z)) colliders.push(x, z, height * 0.12, height);
    placed++;
  }
  near.count = placed;
  near.castShadow = shadows;
  near.receiveShadow = shadows;

  // Far trees: forests on the valley slopes below the tree line.
  const far = new THREE.InstancedMesh(geoFar, mat, Math.max(1, farCount));
  let fp = 0;
  const R = 1800;
  for (let tries = 0; tries < farCount * 12 && fp < farCount; tries++) {
    const x = cx + (rnd() * 2 - 1) * R;
    const z = cz + (rnd() * 2 - 1) * R;
    if (x > x0 && x < x1 && z > z0 && z < z1) continue;
    const cluster = n.fbm(x * 0.004 + 40, z * 0.004, 3);
    if (rnd() > smoothstep(-0.25, 0.3, cluster)) continue;
    const h = farGrid.sample(x, z);
    if (h > treeLine + 60) continue;
    if (def.waterLevel !== undefined && h < def.waterLevel + 0.5) continue;
    const hx = farGrid.sample(x + 20, z) - h;
    const hz = farGrid.sample(x, z + 20) - h;
    if (Math.hypot(hx, hz) / 20 > 0.9) continue;
    const height = 12 + rnd() * 14;
    p.set(x, h - 1, z);
    q.setFromAxisAngle(up, rnd() * Math.PI * 2);
    s.set(height, height, height);
    m.compose(p, q, s);
    far.setMatrixAt(fp, m);
    col.setHSL(0.3 + rnd() * 0.05, 0.2 + rnd() * 0.2, 0.7 + rnd() * 0.3);
    far.setColorAt(fp, col);
    fp++;
  }
  far.count = fp;

  return {
    near, far, colliders: new Float32Array(colliders),
    dispose() { geoNear.dispose(); geoFar.dispose(); mat.dispose(); near.dispose(); far.dispose(); },
  };
}
