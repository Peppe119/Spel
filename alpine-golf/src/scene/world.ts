// Renderer, scene, camera and everything that belongs to the currently loaded hole.

import * as THREE from "three";
import type { Course } from "../physics/course.ts";
import { QUALITY, type Quality } from "../settings.ts";
import { Sky } from "./sky.ts";
import { buildTerrain, type TerrainBuild } from "./terrain.ts";
import { buildForest, type Forest } from "./trees.ts";
import { CloudSea } from "./clouds.ts";

export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.05, 20000);
  readonly sky: Sky;
  terrain?: TerrainBuild;
  forest?: Forest;
  clouds?: CloudSea;
  quality: Quality;

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality;
    const q = QUALITY[quality];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = q.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sky = new Sky(this.scene);
    this.sky.setShadowSize(q.shadowSize, q.shadowHalf);
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY[this.quality].pixelRatio));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Portrait phones: widen the view so the hole still fits.
    this.camera.fov = w < h ? 70 : 55;
    this.camera.updateProjectionMatrix();
  }

  loadHole(course: Course) {
    this.unloadHole();
    const q = QUALITY[this.quality];
    const def = course.def;
    // Sun sits behind-left of the tee line so slopes get modelled by shadow.
    const az = Math.atan2(course.teeDir[0], -course.teeDir[1]) + Math.PI * 0.75;
    this.sky.setTime(def.timeOfDay, az);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.terrain = buildTerrain(course, { spacing: q.spacing, texSize: q.texSize, farRes: q.farRes }, this.sky.palette.haze, Math.min(8, maxAniso));
    this.scene.add(this.terrain.near, this.terrain.far, this.terrain.peaks);
    const sky = this.sky;
    const p = sky.palette;
    if (this.terrain.water) {
      this.terrain.water.setLighting(sky.sunDir, p.sun, p.top, p.horizon);
      this.scene.add(this.terrain.water.mesh);
    }
    if (def.cloudLevel !== undefined) {
      const c = this.terrain.center;
      this.clouds = new CloudSea(def.cloudLevel, c.x, c.z);
      this.clouds.setLighting(sky.sunDir, p.sun, p.haze, p.hemiSky);
      this.scene.add(this.clouds.group);
    }
    this.forest = buildForest(course, this.terrain.farGrid, q.nearTrees * def.trees, q.farTrees, q.shadows);
    this.scene.add(this.forest.near, this.forest.far);
  }

  unloadHole() {
    if (this.terrain) {
      this.scene.remove(this.terrain.near, this.terrain.far, this.terrain.peaks);
      if (this.terrain.water) this.scene.remove(this.terrain.water.mesh);
      this.terrain.dispose();
      this.terrain = undefined;
    }
    if (this.clouds) {
      this.scene.remove(this.clouds.group);
      this.clouds.dispose();
      this.clouds = undefined;
    }
    if (this.forest) {
      this.scene.remove(this.forest.near, this.forest.far);
      this.forest.dispose();
      this.forest = undefined;
    }
  }

  /** Animate water and clouds. */
  update(time: number) {
    this.terrain?.water?.update(time);
    this.clouds?.update(time);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
