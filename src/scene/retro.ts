// The look: a clean full-resolution render (capped by the graphics setting), calm and soft. Medium
// and up add a gentle bloom that only catches real lights, not reflections; High and Ultra add SMAA
// edge smoothing. `apply` switches the setting live, no reload.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Preset } from './quality';

export class Retro {
  private composer!: EffectComposer;
  private bloom: UnrealBloomPass | null = null;
  private size = [1, 1] as [number, number];

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
    private preset: Preset,
  ) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.apply(preset);
  }

  /** Rebuild the passes for a graphics setting. */
  apply(preset: Preset): void {
    this.preset = preset;
    const shadows = preset.shadows > 0;
    if (this.renderer.shadowMap.enabled !== shadows) {
      this.renderer.shadowMap.enabled = shadows;
      // Shaders are built with or without shadows: rebuild them.
      this.scene.traverse((o) => {
        const material = (o as THREE.Mesh).material;
        for (const m of Array.isArray(material) ? material : material ? [material] : []) m.needsUpdate = true;
      });
    }
    this.composer?.dispose();
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: preset.samples });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = null;
    if (preset.bloom) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.4, 2.5); // only flames and lamps glow, not shiny reflections
      this.composer.addPass(this.bloom);
    }
    this.composer.addPass(new OutputPass()); // tone mapping and sRGB
    if (preset.smaa) this.composer.addPass(new SMAAPass());
    this.setSize(...this.size);
  }

  setSize(width: number, height: number): void {
    this.size = [width, height];
    const ratio = Math.max(this.preset.minRatio, Math.min(devicePixelRatio, this.preset.pixelRatio));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    this.bloom?.resolution.set(width / 2, height / 2);
  }

  render(): void {
    this.composer.render();
  }
}
