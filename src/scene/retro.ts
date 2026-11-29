// The look: a clean full-resolution render (capped by the graphics setting), calm and soft. Medium
// and High add a gentle bloom that only catches real lights, not reflections.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Preset } from './quality';

export class Retro {
  private composer: EffectComposer;
  private bloom: UnrealBloomPass | null = null;

  constructor(
    private renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    private preset: Preset,
  ) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = preset.shadows > 0;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: preset.samples });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    if (preset.bloom) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.4, 2.5); // only flames and lamps glow, not shiny reflections
      this.composer.addPass(this.bloom);
    }
    this.composer.addPass(new OutputPass()); // tone mapping and sRGB
  }

  setSize(width: number, height: number): void {
    const ratio = Math.min(devicePixelRatio, this.preset.pixelRatio);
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
