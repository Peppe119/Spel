// Sky dome, sun, ambient light and fog, all driven by a time-of-day value.

import * as THREE from "three";
import { lerp } from "./noise.ts";

interface Palette {
  top: THREE.Color;
  horizon: THREE.Color;
  haze: THREE.Color;
  sun: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  elevation: number; // degrees
}

const c = (hex: number) => new THREE.Color(hex);

// Keyframes at time 0 (sunrise), 0.5 (midday) and 1 (sunset).
const KEYS: Palette[] = [
  {
    top: c(0x3a6aa8), horizon: c(0xf6cfa8), haze: c(0xd9d2cc), sun: c(0xffd7a8), sunIntensity: 2.6,
    hemiSky: c(0xa9c4e6), hemiGround: c(0x56603f), hemiIntensity: 0.9, elevation: 14,
  },
  {
    top: c(0x1c5aa6), horizon: c(0xbcdcf2), haze: c(0xc4dbea), sun: c(0xfff4e2), sunIntensity: 3.2,
    hemiSky: c(0xbfdcf5), hemiGround: c(0x5c6b44), hemiIntensity: 1.0, elevation: 52,
  },
  {
    top: c(0x2a3573), horizon: c(0xff9d5e), haze: c(0xe7a98a), sun: c(0xff9150), sunIntensity: 2.4,
    hemiSky: c(0x8f8fc4), hemiGround: c(0x4d3f3a), hemiIntensity: 0.75, elevation: 7,
  },
];

function samplePalette(t: number): Palette {
  const a = t < 0.5 ? KEYS[0] : KEYS[1];
  const b = t < 0.5 ? KEYS[1] : KEYS[2];
  const k = t < 0.5 ? t / 0.5 : (t - 0.5) / 0.5;
  // Ease so the "golden hour" colours hold a little longer.
  const e = k * k * (3 - 2 * k);
  return {
    top: a.top.clone().lerp(b.top, e),
    horizon: a.horizon.clone().lerp(b.horizon, e),
    haze: a.haze.clone().lerp(b.haze, e),
    sun: a.sun.clone().lerp(b.sun, e),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, e),
    hemiSky: a.hemiSky.clone().lerp(b.hemiSky, e),
    hemiGround: a.hemiGround.clone().lerp(b.hemiGround, e),
    hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity, e),
    elevation: lerp(a.elevation, b.elevation, e),
  };
}

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSun;
uniform vec3 uSunDir;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uTop, pow(h, 0.45));
  // Below the horizon fade into the haze colour.
  col = mix(col, uHorizon * 0.92, smoothstep(0.0, -0.15, d.y));
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSun * (pow(sd, 900.0) * 6.0 + pow(sd, 60.0) * 0.35 + pow(sd, 6.0) * 0.12);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Sky {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  readonly fog = new THREE.FogExp2(0xcccccc, 0.00026);
  readonly sunDir = new THREE.Vector3();
  palette: Palette = samplePalette(0.5);
  private mat: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene) {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        uTop: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() },
        uSun: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      },
      side: THREE.BackSide,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.mat);
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    dome.onBeforeRender = (_r, _s, cam) => dome.position.copy(cam.position);
    dome.scale.setScalar(9000);
    this.group.add(dome);

    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    const sc = this.sun.shadow.camera;
    sc.left = -90; sc.right = 90; sc.top = 90; sc.bottom = -90; sc.near = 1; sc.far = 900;
    this.group.add(this.sun, this.sun.target, this.hemi);
    scene.add(this.group);
    scene.fog = this.fog;
  }

  /** t: 0 sunrise .. 1 sunset. azimuth: radians, where the sun sits around the course. */
  setTime(t: number, azimuth: number) {
    const p = (this.palette = samplePalette(t));
    const el = (p.elevation * Math.PI) / 180;
    this.sunDir.set(Math.sin(azimuth) * Math.cos(el), Math.sin(el), -Math.cos(azimuth) * Math.cos(el)).normalize();
    const u = this.mat.uniforms;
    (u.uTop.value as THREE.Color).copy(p.top);
    (u.uHorizon.value as THREE.Color).copy(p.horizon);
    (u.uSun.value as THREE.Color).copy(p.sun);
    (u.uSunDir.value as THREE.Vector3).copy(this.sunDir);
    this.sun.color.copy(p.sun);
    this.sun.intensity = p.sunIntensity;
    this.hemi.color.copy(p.hemiSky);
    this.hemi.groundColor.copy(p.hemiGround);
    this.hemi.intensity = p.hemiIntensity;
    this.fog.color.copy(p.haze);
  }

  /** Keep the shadow box centred on what the camera is looking at. */
  follow(target: THREE.Vector3) {
    const d = this.sunDir;
    // Snap to texel-ish steps to avoid shimmering shadows.
    const snap = 0.5;
    const x = Math.round(target.x / snap) * snap;
    const z = Math.round(target.z / snap) * snap;
    this.sun.target.position.set(x, target.y, z);
    this.sun.position.set(x + d.x * 400, target.y + d.y * 400, z + d.z * 400);
  }

  setShadowSize(size: number, half: number) {
    this.sun.shadow.mapSize.set(size, size);
    const sc = this.sun.shadow.camera;
    sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
    sc.updateProjectionMatrix();
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
  }
}
