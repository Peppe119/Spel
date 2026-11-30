// Ball, trail, pin + flag, cup and the aim markers.

import * as THREE from "three";
import { BALL_R, CUP_R } from "../physics/ball.ts";

export class BallView {
  readonly mesh: THREE.Mesh;
  readonly shadow: THREE.Mesh;
  private trail: THREE.Line;
  private trailPos: Float32Array;
  private trailCount = 0;
  private readonly maxTrail = 240;

  constructor(scene: THREE.Scene) {
    const g = new THREE.SphereGeometry(BALL_R, 20, 14);
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0x333333 });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.castShadow = true;
    scene.add(this.mesh);

    // A soft blob shadow keeps the ball readable even when real shadows are off.
    const sg = new THREE.CircleGeometry(BALL_R * 1.6, 20).rotateX(-Math.PI / 2);
    const sm = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
    this.shadow = new THREE.Mesh(sg, sm);
    this.shadow.renderOrder = 2;
    scene.add(this.shadow);

    this.trailPos = new Float32Array(this.maxTrail * 3);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(this.trailPos, 3));
    tg.setDrawRange(0, 0);
    const tm = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });
    this.trail = new THREE.Line(tg, tm);
    this.trail.frustumCulled = false;
    scene.add(this.trail);
  }

  /** Grow the ball with distance so it is always a few pixels big. */
  update(pos: THREE.Vector3, groundY: number, cam: THREE.PerspectiveCamera, visible = true) {
    this.mesh.visible = visible;
    this.shadow.visible = visible;
    this.mesh.position.copy(pos);
    const d = cam.position.distanceTo(pos);
    const minPx = 5;
    const worldPerPx = (2 * Math.tan((cam.fov * Math.PI) / 360) * d) / window.innerHeight;
    const s = Math.max(1, (minPx * worldPerPx) / (2 * BALL_R));
    this.mesh.scale.setScalar(s);
    const above = pos.y - groundY;
    this.shadow.position.set(pos.x, groundY + 0.015, pos.z);
    this.shadow.scale.setScalar(s * (1 + above * 0.08));
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.35 / (1 + above * 0.25);
  }

  clearTrail() {
    this.trailCount = 0;
    this.trail.geometry.setDrawRange(0, 0);
  }

  pushTrail(p: THREE.Vector3) {
    if (this.trailCount >= this.maxTrail) {
      this.trailPos.copyWithin(0, 3);
      this.trailCount--;
    }
    const i = this.trailCount * 3;
    this.trailPos[i] = p.x; this.trailPos[i + 1] = p.y; this.trailPos[i + 2] = p.z;
    this.trailCount++;
    const attr = this.trail.geometry.getAttribute("position") as THREE.BufferAttribute;
    attr.needsUpdate = true;
    this.trail.geometry.setDrawRange(0, this.trailCount);
  }

  setTrailOpacity(o: number) {
    (this.trail.material as THREE.LineBasicMaterial).opacity = o;
    this.trail.visible = o > 0.01;
  }
}

function flagTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 96;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e3262f";
  g.fillRect(0, 0, 128, 96);
  g.fillStyle = "#ffffff";
  // White cross on red.
  g.fillRect(52, 18, 24, 60);
  g.fillRect(34, 36, 60, 24);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class PinView {
  readonly group = new THREE.Group();
  private flag: THREE.Mesh;
  private flagBase: Float32Array;
  private ring: THREE.Mesh;
  private pole: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    const poleG = new THREE.CylinderGeometry(0.012, 0.012, 2.4, 8).translate(0, 1.2, 0);
    // Red and white bands.
    const pc = document.createElement("canvas");
    pc.width = 4; pc.height = 64;
    const pg = pc.getContext("2d")!;
    for (let i = 0; i < 8; i++) { pg.fillStyle = i % 2 ? "#ffffff" : "#e3262f"; pg.fillRect(0, i * 8, 4, 8); }
    const pt = new THREE.CanvasTexture(pc);
    pt.colorSpace = THREE.SRGBColorSpace;
    this.pole = new THREE.Mesh(poleG, new THREE.MeshStandardMaterial({ map: pt, roughness: 0.5 }));
    this.pole.castShadow = true;
    this.group.add(this.pole);

    const fg = new THREE.PlaneGeometry(0.75, 0.52, 12, 4).translate(0.375, 2.12, 0);
    this.flagBase = (fg.getAttribute("position").array as Float32Array).slice();
    this.flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.8 }));
    this.flag.castShadow = true;
    this.group.add(this.flag);

    const cup = new THREE.Mesh(
      new THREE.CircleGeometry(CUP_R, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x0b0f0a, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    cup.position.y = 0.012;
    this.group.add(cup);

    // A soft ring around the cup that helps you see it from far away.
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.55, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false }),
    );
    this.ring.position.y = 0.03;
    this.group.add(this.ring);
    scene.add(this.group);
  }

  place(x: number, y: number, z: number) {
    this.group.position.set(x, y, z);
  }

  /** Flutter the flag in the wind. windAngle is the direction the wind blows towards. */
  update(time: number, windAngle: number, windSpeed: number, camDist: number) {
    const yaw = -windAngle + Math.PI / 2;
    this.flag.rotation.y = yaw;
    const pos = this.flag.geometry.getAttribute("position") as THREE.BufferAttribute;
    const a = pos.array as Float32Array;
    const amp = 0.04 + Math.min(windSpeed, 12) * 0.012;
    const droop = Math.max(0, 1 - windSpeed / 4) * 0.18;
    for (let i = 0; i < a.length; i += 3) {
      const x = this.flagBase[i];
      const k = x / 0.75;
      a[i + 2] = Math.sin(time * (4 + windSpeed * 0.6) - x * 7) * amp * k;
      a[i + 1] = this.flagBase[i + 1] - droop * k * k;
    }
    pos.needsUpdate = true;
    this.flag.geometry.computeVertexNormals();
    // Scale the pin up a little from far away so it reads as a target.
    const s = Math.max(1, camDist / 90);
    this.pole.scale.set(s, 1 + (s - 1) * 0.5, s);
    this.flag.scale.setScalar(1 + (s - 1) * 0.6);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = Math.min(0.5, Math.max(0, (camDist - 25) / 80));
    this.ring.scale.setScalar(s);
  }
}

/** Aim dots, flight arc, landing ring and the predicted roll path. */
export class AimView {
  readonly dots: THREE.InstancedMesh;
  readonly ring: THREE.Mesh;
  readonly endRing: THREE.Mesh;
  readonly arc: THREE.Line;
  private arcPos: Float32Array;
  readonly maxDots = 260;
  private visible = true;

  constructor(scene: THREE.Scene) {
    const dg = new THREE.CircleGeometry(0.22, 12).rotateX(-Math.PI / 2);
    const dm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
    this.dots = new THREE.InstancedMesh(dg, dm, this.maxDots);
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 3;
    this.dots.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(this.dots);

    const rg = new THREE.RingGeometry(1.6, 2.1, 48).rotateX(-Math.PI / 2);
    const rm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
    this.ring = new THREE.Mesh(rg, rm);
    this.ring.renderOrder = 3;
    scene.add(this.ring);

    const eg = new THREE.RingGeometry(0.75, 1.05, 40).rotateX(-Math.PI / 2);
    const em = new THREE.MeshBasicMaterial({ color: 0x8fd3f4, transparent: true, opacity: 0.95, depthWrite: false });
    this.endRing = new THREE.Mesh(eg, em);
    this.endRing.renderOrder = 3;
    scene.add(this.endRing);

    this.arcPos = new Float32Array(400 * 3);
    const ag = new THREE.BufferGeometry();
    ag.setAttribute("position", new THREE.BufferAttribute(this.arcPos, 3));
    ag.setDrawRange(0, 0);
    this.arc = new THREE.Line(ag, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 1.2, gapSize: 0.8, transparent: true, opacity: 0.7 }));
    this.arc.frustumCulled = false;
    scene.add(this.arc);
  }

  setVisible(v: boolean) {
    this.visible = v;
    this.dots.visible = v;
    this.ring.visible = v;
    this.endRing.visible = v;
    this.arc.visible = v;
  }

  /** Dots on the ground, each with its own size and colour. */
  setDots(points: { p: THREE.Vector3; s: number; c: THREE.Color }[]) {
    const m = new THREE.Matrix4();
    const n = Math.min(points.length, this.maxDots);
    for (let i = 0; i < n; i++) {
      const { p, s, c } = points[i];
      m.makeScale(s, s, s).setPosition(p.x, p.y + 0.03, p.z);
      this.dots.setMatrixAt(i, m);
      this.dots.setColorAt(i, c);
    }
    this.dots.count = n;
    this.dots.instanceMatrix.needsUpdate = true;
    if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
  }

  setRing(p: THREE.Vector3 | null, scale: number, time: number) {
    this.ring.visible = this.visible && !!p;
    if (!p) return;
    this.ring.position.set(p.x, p.y + 0.08, p.z);
    this.ring.scale.setScalar(scale * (1 + Math.sin(time * 4) * 0.06));
  }

  setEnd(p: THREE.Vector3 | null, scale: number, color: THREE.Color) {
    this.endRing.visible = this.visible && !!p;
    if (!p) return;
    this.endRing.position.set(p.x, p.y + 0.06, p.z);
    this.endRing.scale.setScalar(scale);
    (this.endRing.material as THREE.MeshBasicMaterial).color.copy(color);
  }

  setArc(points: THREE.Vector3[]) {
    const n = Math.min(points.length, 400);
    for (let i = 0; i < n; i++) {
      this.arcPos[i * 3] = points[i].x;
      this.arcPos[i * 3 + 1] = points[i].y;
      this.arcPos[i * 3 + 2] = points[i].z;
    }
    (this.arc.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    this.arc.geometry.setDrawRange(0, n);
    this.arc.computeLineDistances();
  }
}
