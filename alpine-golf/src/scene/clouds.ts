// A sea of clouds below the course: a few stacked, drifting noise layers that
// fill the valleys while the peaks poke through.

import * as THREE from "three";

const VERT = /* glsl */ `
#include <common>
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uLayer;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uHaze;
uniform vec3 uSunDir;
varying vec3 vWorld;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}

void main() {
  vec2 p = vWorld.xz * 0.0022 + vec2(uTime * 0.004, uTime * 0.0025) + uLayer * 3.7;
  float n = fbm(p);
  // Sample a little towards the sun: denser there means this side is in shade.
  float ns = fbm(p + normalize(uSunDir.xz + 1e-4) * 0.045);
  // Mostly covered, with a few holes. Upper layers are thinner wisps.
  float cover = smoothstep(0.32 + uLayer * 0.08, 0.6 + uLayer * 0.05, n);
  float lit = clamp(0.62 + (n - ns) * 7.0, 0.0, 1.0);
  float puff = smoothstep(0.42, 0.85, n);
  vec3 col = mix(uShade, uLit, lit) * mix(0.84, 1.04, puff);
  float dist = length(vWorld.xz - cameraPosition.xz);
  col = mix(col, uHaze, smoothstep(600.0, 5500.0, dist));
  float alpha = cover * (0.92 - uLayer * 0.28) * (1.0 - smoothstep(5000.0, 7000.0, dist));
  // Fade out right under the camera when it dips close to the layer.
  alpha *= smoothstep(4.0, 30.0, abs(cameraPosition.y - vWorld.y));
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class CloudSea {
  readonly group = new THREE.Group();
  private mats: THREE.ShaderMaterial[] = [];
  private geo = new THREE.PlaneGeometry(16000, 16000, 1, 1).rotateX(-Math.PI / 2);

  constructor(level: number, cx: number, cz: number) {
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uLayer: { value: i },
          uLit: { value: new THREE.Color(0xffffff) },
          uShade: { value: new THREE.Color(0xb9c6d6) },
          uHaze: { value: new THREE.Color(0xdde6ee) },
          uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        },
      });
      const m = new THREE.Mesh(this.geo, mat);
      m.position.set(cx, level + i * 7, cz);
      m.renderOrder = 4 + i;
      m.frustumCulled = false;
      this.group.add(m);
      this.mats.push(mat);
    }
  }

  setLighting(sunDir: THREE.Vector3, sun: THREE.Color, haze: THREE.Color, hemi: THREE.Color) {
    for (const m of this.mats) {
      const u = m.uniforms;
      (u.uSunDir.value as THREE.Vector3).copy(sunDir);
      (u.uLit.value as THREE.Color).setRGB(1, 1, 1).lerp(sun, 0.35);
      (u.uShade.value as THREE.Color).copy(hemi).multiplyScalar(0.8).lerp(haze, 0.3);
      (u.uHaze.value as THREE.Color).copy(haze);
    }
  }

  update(time: number) {
    for (const m of this.mats) m.uniforms.uTime.value = time;
  }

  dispose() {
    this.geo.dispose();
    for (const m of this.mats) m.dispose();
  }
}
