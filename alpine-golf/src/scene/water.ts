// Alpine lake / stream surface: turquoise shallows, deep blue middle,
// sky reflection with fresnel, sun glints, moving ripples and soft shoreline foam.

import * as THREE from "three";
import type { HeightGrid } from "./terrain.ts";

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute float depth;
varying vec3 vWorld;
varying float vDepth;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vDepth = depth;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uShallow;
uniform vec3 uDeep;
varying vec3 vWorld;
varying float vDepth;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float waves(vec2 p) {
  float t = uTime;
  return vnoise(p * 0.35 + vec2(t * 0.25, t * 0.12)) * 0.5
       + vnoise(p * 0.9 - vec2(t * 0.35, -t * 0.2)) * 0.3
       + vnoise(p * 2.3 + vec2(-t * 0.6, t * 0.5)) * 0.2;
}

void main() {
  float depth = vDepth;
  if (depth < 0.02) discard;

  // Ripple normal from the wave height field.
  float e = 0.15;
  float h0 = waves(vWorld.xz);
  float hx = waves(vWorld.xz + vec2(e, 0.0));
  float hz = waves(vWorld.xz + vec2(0.0, e));
  vec3 n = normalize(vec3((h0 - hx) * 0.9, 1.0, (h0 - hz) * 0.9));

  vec3 viewDir = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 4.0);
  vec3 r = reflect(-viewDir, n);
  vec3 sky = mix(uSkyHorizon, uSkyTop, pow(clamp(r.y, 0.0, 1.0), 0.5));

  float deep = smoothstep(0.2, 5.0, depth);
  vec3 body = mix(uShallow, uDeep, deep);
  // Light the water body a little by the sun.
  body *= 0.75 + 0.35 * max(uSunDir.y, 0.0);

  vec3 col = mix(body, sky, 0.12 + fres * 0.7);
  float spec = pow(max(dot(r, uSunDir), 0.0), 180.0);
  col += uSunColor * spec * 2.5;

  // Foam along the shore.
  float foam = (1.0 - smoothstep(0.05, 0.45, depth)) * smoothstep(0.35, 0.75, vnoise(vWorld.xz * 1.7 + uTime * 0.4));
  col = mix(col, vec3(0.93, 0.97, 1.0), foam * 0.75);

  float alpha = mix(0.55, 0.96, smoothstep(0.02, 1.2, depth));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Water {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;

  constructor(grid: HeightGrid, level: number) {
    // A flat mesh on the terrain grid, only where the ground is under water.
    // Each vertex carries how deep the water is there (for colour and foam).
    const { nx, nz } = grid;
    const pos: number[] = [];
    const depth: number[] = [];
    const idx: number[] = [];
    const map = new Int32Array(nx * nz).fill(-1);
    const vert = (i: number, j: number) => {
      const k = j * nx + i;
      if (map[k] < 0) {
        map[k] = pos.length / 3;
        pos.push(grid.x0 + i * grid.step, 0, grid.z0 + j * grid.step);
        depth.push(level - grid.data[k]);
      }
      return map[k];
    };
    for (let j = 0; j < nz - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const k = j * nx + i;
        const wet = grid.data[k] < level || grid.data[k + 1] < level || grid.data[k + nx] < level || grid.data[k + nx + 1] < level;
        if (!wet) continue;
        const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1);
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("depth", new THREE.Float32BufferAttribute(depth, 1));
    geo.setIndex(idx);

    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uSunDir: { value: new THREE.Vector3(0, 1, 0) },
          uSunColor: { value: new THREE.Color() },
          uSkyTop: { value: new THREE.Color() },
          uSkyHorizon: { value: new THREE.Color() },
          uShallow: { value: new THREE.Color(0x3fd0d4) },
          uDeep: { value: new THREE.Color(0x0b4f78) },
        },
      ]),
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.position.y = level;
    this.mesh.renderOrder = 1;
  }

  setLighting(sunDir: THREE.Vector3, sun: THREE.Color, top: THREE.Color, horizon: THREE.Color) {
    const u = this.mat.uniforms;
    (u.uSunDir.value as THREE.Vector3).copy(sunDir);
    (u.uSunColor.value as THREE.Color).copy(sun);
    (u.uSkyTop.value as THREE.Color).copy(top);
    (u.uSkyHorizon.value as THREE.Color).copy(horizon);
  }

  update(time: number) {
    this.mat.uniforms.uTime.value = time;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
