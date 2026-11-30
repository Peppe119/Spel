// Builds the visible world for one hole: a detailed, hand-painted terrain for
// the playing area, a low-detail valley + mountains around it, a distant peak
// silhouette ring and (optionally) a lake surface.

import * as THREE from "three";
import type { Course, Surface } from "../physics/course.ts";
import { mulberry32, smoothstep } from "./noise.ts";

export interface TerrainQuality {
  /** Metres between vertices of the detailed terrain. */
  spacing: number;
  /** Longest side of the painted surface texture. */
  texSize: number;
  /** Vertex count per side of the far terrain. */
  farRes: number;
}

const COLORS: Record<Surface, [number, number, number]> = {
  tee: [104, 176, 70],
  fairway: [96, 160, 58],
  fringe: [88, 158, 58],
  green: [104, 186, 74],
  rough: [66, 118, 44],
  bunker: [232, 216, 170],
  snow: [242, 247, 252],
  rock: [122, 118, 112],
  water: [40, 92, 104],
};

export class HeightGrid {
  readonly nx: number;
  readonly nz: number;
  readonly data: Float32Array;
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
  readonly step: number;
  constructor(x0: number, z0: number, x1: number, z1: number, step: number) {
    this.x0 = x0; this.z0 = z0; this.x1 = x1; this.z1 = z1; this.step = step;
    this.nx = Math.ceil((x1 - x0) / step) + 1;
    this.nz = Math.ceil((z1 - z0) / step) + 1;
    this.data = new Float32Array(this.nx * this.nz);
  }
  fill(f: (x: number, z: number) => number) {
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++)
        this.data[j * this.nx + i] = f(this.x0 + i * this.step, this.z0 + j * this.step);
  }
  sample(x: number, z: number): number {
    const fx = Math.min(Math.max((x - this.x0) / this.step, 0), this.nx - 1.001);
    const fz = Math.min(Math.max((z - this.z0) / this.step, 0), this.nz - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz);
    const tx = fx - i, tz = fz - j;
    const d = this.data, n = this.nx;
    const a = d[j * n + i], b = d[j * n + i + 1], c = d[(j + 1) * n + i], e = d[(j + 1) * n + i + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + e * tx) * tz;
  }
}

/** Paint the hole onto a canvas: mowing stripes, flowers, sand, snow and rock. */
function paintSurface(course: Course, grid: HeightGrid, texW: number, texH: number): HTMLCanvasElement {
  const [x0, z0, x1, z1] = course.extent;
  const canvas = document.createElement("canvas");
  canvas.width = texW;
  canvas.height = texH;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(texW, texH);
  const px = img.data;
  const n = course.noise;
  const rnd = mulberry32(course.def.seed * 7 + 3);
  const def = course.def;
  const [tdx, tdz] = course.teeDir;
  const sx = (x1 - x0) / texW, sz = (z1 - z0) / texH;
  const flowers = def.id === 1 ? 1 : 0.35;
  const FLOWER: [number, number, number][] = [[250, 250, 245], [250, 214, 70], [186, 120, 220], [235, 90, 90], [120, 160, 240]];

  for (let j = 0; j < texH; j++) {
    const z = z0 + (j + 0.5) * sz;
    for (let i = 0; i < texW; i++) {
      const x = x0 + (i + 0.5) * sx;
      const h = grid.sample(x, z);
      const slope = Math.hypot(grid.sample(x + 1, z) - h, grid.sample(x, z + 1) - h);
      const surf = course.surface(x, z, h, slope);
      let [r, g, b] = COLORS[surf];
      const grain = rnd() - 0.5;
      const patch = n.noise(x * 0.02, z * 0.02);
      switch (surf) {
        case "fairway":
        case "tee": {
          // Mowing stripes across the hole, light/dark.
          const along = x * tdx + z * tdz;
          const side = x * -tdz + z * tdx;
          const stripe = Math.floor(along / 9) % 2 === 0 ? 1 : -1;
          const k = surf === "tee" ? (Math.floor(side / 2) % 2 === 0 ? 1 : -1) : stripe;
          r += k * 7; g += k * 12; b += k * 5;
          r += patch * 6; g += patch * 8;
          r += grain * 6; g += grain * 8;
          break;
        }
        case "green":
        case "fringe": {
          const k = surf === "green" ? (Math.floor((x * 0.7 + z * 0.7) / 2.4) % 2 === 0 ? 1 : -1) : 0;
          r += k * 5; g += k * 8; b += k * 4;
          r += grain * 3; g += grain * 4;
          break;
        }
        case "rough": {
          r += patch * 14 + grain * 16; g += patch * 18 + grain * 18; b += patch * 6 + grain * 8;
          // Dry, yellowed patches + darker clumps.
          const dry = smoothstep(0.35, 0.8, n.noise(x * 0.008 + 50, z * 0.008));
          r += dry * 40; g += dry * 18; b -= dry * 6;
          if (rnd() < 0.012 * flowers * (0.4 + 0.6 * smoothstep(-0.2, 0.6, patch))) {
            const f = FLOWER[(rnd() * FLOWER.length) | 0];
            r = f[0]; g = f[1]; b = f[2];
          }
          break;
        }
        case "bunker": {
          const ripple = Math.sin((x + z) * 3.1 + n.noise(x * 0.4, z * 0.4) * 2) * 4;
          r += grain * 10 + ripple; g += grain * 10 + ripple; b += grain * 8 + ripple;
          break;
        }
        case "rock": {
          const s = n.noise(x * 0.12, z * 0.12) * 22 + grain * 22;
          r += s; g += s; b += s;
          break;
        }
        case "snow": {
          const s = grain * 6 + patch * 5;
          r += s - 4; g += s - 1; b += s + 2;
          break;
        }
        case "water":
          r += grain * 4; g += grain * 4; b += grain * 4;
          break;
      }
      // Soft darkening into bunker edges (lip) and green collar.
      const o = (j * texW + i) * 4;
      px[o] = r < 0 ? 0 : r > 255 ? 255 : r;
      px[o + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      px[o + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      px[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function gridGeometry(grid: HeightGrid, uv: boolean): THREE.BufferGeometry {
  const { nx, nz } = grid;
  const pos = new Float32Array(nx * nz * 3);
  const uvs = uv ? new Float32Array(nx * nz * 2) : null;
  const w = grid.x1 - grid.x0, d = grid.z1 - grid.z0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const x = grid.x0 + i * grid.step, z = grid.z0 + j * grid.step;
      pos[k * 3] = x; pos[k * 3 + 1] = grid.data[k]; pos[k * 3 + 2] = z;
      if (uvs) { uvs[k * 2] = (x - grid.x0) / w; uvs[k * 2 + 1] = 1 - (z - grid.z0) / d; }
    }
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let p = 0;
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, e = c + 1;
      idx[p++] = a; idx[p++] = c; idx[p++] = b;
      idx[p++] = b; idx[p++] = c; idx[p++] = e;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  if (uvs) g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

/** Height of the outer valley and mountains (used for the far terrain and trees). */
export function farHeight(course: Course, x: number, z: number, cx: number, cz: number): number {
  const r = Math.hypot(x - cx, z - cz);
  const n = course.noise;
  let h = course.height(x, z);
  h = Math.min(h, 260 + n.fbm(x * 0.002, z * 0.002, 3) * 60);
  const m = smoothstep(380, 2400, r);
  h += m * (n.ridged(x * 0.0009 + 3.3, z * 0.0009 - 1.7, 6) * 1250 + n.fbm(x * 0.0004, z * 0.0004, 2) * 300);
  return h;
}

export interface TerrainBuild {
  near: THREE.Mesh;
  far: THREE.Mesh;
  peaks: THREE.Mesh;
  water?: THREE.Mesh;
  grid: HeightGrid;
  farGrid: HeightGrid;
  center: THREE.Vector3;
  dispose(): void;
}

export function buildTerrain(course: Course, q: TerrainQuality, haze: THREE.Color, anisotropy: number): TerrainBuild {
  const [x0, z0, x1, z1] = course.extent;
  const grid = new HeightGrid(x0, z0, x1, z1, q.spacing);
  grid.fill((x, z) => course.height(x, z));

  const w = x1 - x0, d = z1 - z0;
  const texW = w >= d ? q.texSize : Math.round((q.texSize * w) / d);
  const texH = d >= w ? q.texSize : Math.round((q.texSize * d) / w);
  const canvas = paintSurface(course, grid, texW, texH);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;

  const nearGeo = gridGeometry(grid, true);
  const nearMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96, metalness: 0 });
  addDetailNoise(nearMat);
  const near = new THREE.Mesh(nearGeo, nearMat);
  near.receiveShadow = true;

  // Far terrain: big, coarse, vertex coloured. Sinks under the detailed area.
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const R = 4200;
  const farGrid = new HeightGrid(cx - R, cz - R, cx + R, cz + R, (2 * R) / (q.farRes - 1));
  const snow = (course.def.snowLine ?? 160) + 160;
  farGrid.fill((x, z) => {
    const inside = x > x0 + 4 && x < x1 - 4 && z > z0 + 4 && z < z1 - 4;
    const h = farHeight(course, x, z, cx, cz);
    return inside ? h - 4 : h;
  });
  const farGeo = gridGeometry(farGrid, false);
  const fp = farGeo.getAttribute("position") as THREE.BufferAttribute;
  const fn = farGeo.getAttribute("normal") as THREE.BufferAttribute;
  const cols = new Float32Array(fp.count * 3);
  const col = new THREE.Color();
  const n = course.noise;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), y = fp.getY(i), z = fp.getZ(i);
    const ny = fn.getY(i);
    const v = n.noise(x * 0.01, z * 0.01);
    const snowK = smoothstep(snow - 60, snow + 60, y + v * 90) * smoothstep(0.45, 0.7, ny);
    const rockK = smoothstep(0.82, 0.62, ny);
    const treeLine = smoothstep(snow - 80, snow - 10, y);
    col.setRGB(0.2 + v * 0.03, 0.36 + v * 0.05, 0.16);
    col.lerp(new THREE.Color(0.34, 0.38, 0.22), treeLine * 0.7);
    col.lerp(new THREE.Color(0.42, 0.41, 0.4), rockK);
    col.lerp(new THREE.Color(0.93, 0.96, 1.0), snowK);
    col.convertSRGBToLinear();
    cols[i * 3] = col.r; cols[i * 3 + 1] = col.g; cols[i * 3 + 2] = col.b;
  }
  farGeo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const far = new THREE.Mesh(farGeo, farMat);
  far.receiveShadow = true;

  const peaks = buildPeakRing(course, cx, cz, haze);

  let water: THREE.Mesh | undefined;
  if (course.def.waterLevel !== undefined) {
    const wg = new THREE.PlaneGeometry(w + 400, d + 400, 1, 1);
    wg.rotateX(-Math.PI / 2);
    const wm = new THREE.MeshStandardMaterial({
      color: 0x2f9bb0, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.88,
    });
    water = new THREE.Mesh(wg, wm);
    water.position.set(cx, course.def.waterLevel, cz);
    water.receiveShadow = true;
  }

  return {
    near, far, peaks, water, grid, farGrid, center: new THREE.Vector3(cx, course.height(cx, cz), cz),
    dispose() {
      nearGeo.dispose(); nearMat.dispose(); tex.dispose();
      farGeo.dispose(); farMat.dispose();
      peaks.geometry.dispose(); (peaks.material as THREE.Material).dispose();
      if (water) { water.geometry.dispose(); (water.material as THREE.Material).dispose(); }
    },
  };
}

/** Fine-scale brightness noise so the ground never looks blurry up close. */
function addDetailNoise(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWorldPos;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vWorldPos;
float dHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float dNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(dHash(i), dHash(i + vec2(1, 0)), u.x), mix(dHash(i + vec2(0, 1)), dHash(i + vec2(1, 1)), u.x), u.y);
}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
float dn = dNoise(vWorldPos.xz * 3.1) * 0.6 + dNoise(vWorldPos.xz * 11.0) * 0.4;
float fade = 1.0 - smoothstep(20.0, 90.0, length(cameraPosition - vWorldPos));
diffuseColor.rgb *= 1.0 + (dn - 0.5) * 0.16 * fade;`);
  };
}

/** Very distant jagged peaks, pre-tinted by haze so they read as far away. */
function buildPeakRing(course: Course, cx: number, cz: number, haze: THREE.Color): THREE.Mesh {
  const seg = 360, rows = 3;
  const n = course.noise;
  const pos: number[] = [];
  const colors: number[] = [];
  const idx: number[] = [];
  const base = new THREE.Color(0x6d7f96).lerp(haze, 0.45);
  const snowC = new THREE.Color(0xf3f7fb).lerp(haze, 0.3);
  const c = new THREE.Color();
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const ridge = n.ridged(Math.cos(a) * 3 + 20, Math.sin(a) * 3, 6);
    const peakH = 900 + ridge * 2300;
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1);
      const radius = 7600 - t * 400;
      const y = r === 0 ? -200 : r === 1 ? peakH * 0.62 : peakH;
      pos.push(cx + Math.sin(a) * radius, y, cz - Math.cos(a) * radius);
      if (r === 2 || (r === 1 && ridge > 0.45)) c.copy(snowC);
      else c.copy(base);
      c.convertSRGBToLinear();
      colors.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < seg; i++) {
    for (let r = 0; r < rows - 1; r++) {
      const a = i * rows + r, b = a + 1, cc = a + rows, d = cc + 1;
      idx.push(a, cc, b, b, cc, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = -5;
  return mesh;
}
