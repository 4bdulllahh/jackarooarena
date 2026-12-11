// The big marble at the top of Customise: your colour, slowly turning, in its own small renderer.
// Picking a trail plays it for 3 s: the marble runs a loop and leaves the trail behind it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MARBLE, dressMarble, poseOffset } from './board';
import { Effects } from './effects';
import { KillShow } from './kills';
import type { Finish, HomeLook, KillLook, Pose, Trail } from '../domain/lobby';

const SHOW_MS = 3000;

export class MarblePreview {
  readonly canvas = document.createElement('canvas');
  private renderer = new THREE.WebGLRenderer({
    canvas: this.canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true, // tiny canvas: screenshots and the compositor always get the last frame
  });
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1.6, MARBLE, MARBLE * 100);
  private material = new THREE.MeshPhysicalMaterial({
    roughness: 0.15,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });
  private marble = new THREE.Mesh(new THREE.SphereGeometry(MARBLE, 48, 32), this.material);
  private effects = new Effects(1);
  private kills = new KillShow(this.effects);
  private killAt = -Infinity;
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
    this.scene.add(
      sun,
      new THREE.AmbientLight('#8a6040', 0.6),
      this.marble,
      this.effects.group,
      this.kills.group,
    );
    this.camera.position.set(0, MARBLE * 1.2, MARBLE * 6);
    this.camera.lookAt(0, 0, 0);
    const frame = () => {
      requestAnimationFrame(frame);
      // Only while Customise is on screen. performance.now(): the same clock the shows start on.
      if (this.canvas.offsetParent !== null) this.draw(performance.now());
    };
    requestAnimationFrame(frame);
  }

  private hex = '#c81e1e';
  private finish: Finish = 'swirl';

  setColor(hex: string, finish = this.finish): void {
    [this.hex, this.finish] = [hex, finish];
    this.color.set(hex);
    dressMarble(this.material, hex, finish);
  }

  setFinish(finish: Finish): void {
    this.setColor(this.hex, finish);
  }

  /** Play a trail look for 3 s (null: Surprise me, a random mix). */
  show(trail: Trail | null): void {
    this.effects.chosen = [trail, null, null, null];
    this.effects.newMove();
    this.shownAt = performance.now();
  }

  /** Play a kill animation on the marble: the view pulls back, the marble is hit, then pops back. */
  showKill(look: KillLook): void {
    this.killAt = performance.now();
    this.kills.play(look, this.marble.position.clone().setY(-MARBLE), this.color);
  }

  /** Play a home celebration on the marble, the view pulled back to fit it. */
  showHome(look: HomeLook): void {
    this.zoomAt = performance.now();
    this.effects.home(this.marble.position, this.color, look);
  }

  private zoomAt = -Infinity;
  private pose: Pose = 'bounce';
  private poseAt = -Infinity;

  /** Show a victory pose on the marble for 3 s. */
  showPose(pose: Pose): void {
    [this.pose, this.poseAt] = [pose, performance.now()];
  }

  private draw(t: number): void {
    const since = (t - this.killAt) / 1000;
    const pulled = Math.min(since, (t - this.zoomAt) / 1000);
    const zoom = pulled < 2 ? Math.sin(Math.min(1, pulled / 2) * Math.PI) : 0;
    this.camera.position.set(0, MARBLE * (1.2 + zoom * 3), MARBLE * (6 + zoom * 9));
    this.camera.lookAt(0, 0, 0);
    this.marble.visible = !(since > 0 && since < 1.3);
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
    if (t - this.poseAt < SHOW_MS) {
      const o = poseOffset(this.pose, t / 1000, 0);
      this.marble.position.set(o.x * MARBLE, o.y * MARBLE, 0);
      this.marble.rotation.y += o.spin;
    }
    this.effects.update(t, Math.min(50, t - this.before));
    this.kills.update(t);
    this.before = t;
    this.renderer.render(this.scene, this.camera);
  }
}
