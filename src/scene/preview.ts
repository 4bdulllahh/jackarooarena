// The big marble at the top of Customise: your colour, slowly turning, in its own small renderer.
// Picking a trail plays it for 3 s: the marble runs a loop and leaves the trail behind it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MARBLE, isLight, marbleTexture } from './board';
import { Effects } from './effects';
import type { Trail } from '../domain/lobby';

const SHOW_MS = 3000;

export class MarblePreview {
  readonly canvas = document.createElement('canvas');
  private renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1.6, MARBLE, MARBLE * 100);
  private material = new THREE.MeshPhysicalMaterial({
    roughness: 0.15,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });
  private marble = new THREE.Mesh(new THREE.SphereGeometry(MARBLE, 48, 32), this.material);
  private effects = new Effects(1);
  private color = new THREE.Color();
  private shownAt = -Infinity;
  private before = 0;

  constructor() {
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene.environment = new THREE.PMREMGenerator(this.renderer).fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    this.scene.environmentIntensity = 0.6;
    const sun = new THREE.DirectionalLight('#ffe2b0', 2.2);
    sun.position.set(1, 2, 2);
    this.scene.add(sun, new THREE.AmbientLight('#8a6040', 0.6), this.marble, this.effects.group);
    this.camera.position.set(0, MARBLE * 1.2, MARBLE * 6);
    this.camera.lookAt(0, 0, 0);
    const frame = (t: number) => {
      requestAnimationFrame(frame);
      if (this.canvas.offsetParent !== null) this.draw(t); // only while Customise is on screen
    };
    requestAnimationFrame(frame);
  }

  setColor(hex: string): void {
    this.color.set(hex);
    this.material.map?.dispose();
    const light = isLight(hex);
    this.material.map = light ? marbleTexture(hex, '45,22,0', true) : marbleTexture(hex);
    this.material.emissiveMap = light ? this.material.map : null;
    this.material.emissive.setScalar(light ? 0.2 : 0);
    this.material.needsUpdate = true;
  }

  /** Play a trail look for 3 s (null: Surprise me, a random mix). */
  show(trail: Trail | null): void {
    this.effects.chosen = [trail, null, null, null];
    this.effects.newMove();
    this.shownAt = performance.now();
  }

  private draw(t: number): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (this.canvas.width !== Math.round(w * this.renderer.getPixelRatio())) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    // A loop out and back while the trail plays, then it settles in the middle again.
    const k = Math.min(1, (t - this.shownAt) / SHOW_MS);
    const ease = Math.sin(k * Math.PI);
    const a = k * Math.PI * 4;
    this.marble.position.set(Math.sin(a) * MARBLE * 2.2 * ease, 0, (Math.cos(a) - 1) * MARBLE * 1.2 * ease);
    if (k < 1) this.effects.trail(this.marble.position, this.color, 0);
    this.marble.rotation.y = t / 2500;
    this.effects.update(t, Math.min(50, t - this.before));
    this.before = t;
    this.renderer.render(this.scene, this.camera);
  }
}
