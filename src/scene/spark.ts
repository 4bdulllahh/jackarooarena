// The turn spark: a small brass light that runs round the table's edge from the player who just
// played to the one whose turn it is, then blooms there. Bigger and brighter when it comes to you.
import * as THREE from 'three';

const TRAVEL_MS = 650;
const BLOOM_MS = 550;
const TRAIL = 5;

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,245,220,1)');
  grad.addColorStop(0.25, 'rgba(255,200,110,0.8)');
  grad.addColorStop(1, 'rgba(255,170,60,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TurnSpark {
  readonly group = new THREE.Group();
  private sprites: THREE.Sprite[] = [];
  private from = 0;
  private to = 0;
  private radius = 1;
  private height = 0;
  private size = 0.08;
  private start = -Infinity;

  constructor() {
    const map = glowTexture();
    for (let i = 0; i < TRAIL; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      sprite.renderOrder = 5;
      this.sprites.push(sprite);
      this.group.add(sprite);
    }
    this.group.visible = false;
  }

  /** Run from world point `a` to `b` round the centre (the short way). */
  go(a: THREE.Vector3, b: THREE.Vector3, mine: boolean, now = performance.now()): void {
    this.from = Math.atan2(a.x, a.z);
    let delta = Math.atan2(b.x, b.z) - this.from;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    this.to = this.from + delta;
    this.radius = Math.hypot(b.x, b.z);
    this.height = b.y + 0.04;
    this.size = mine ? 0.13 : 0.08;
    this.start = now;
    this.group.visible = true;
  }

  update(now: number): void {
    const t = now - this.start;
    if (t > TRAVEL_MS + BLOOM_MS) {
      this.group.visible = false;
      return;
    }
    this.sprites.forEach((sprite, i) => {
      const k = Math.min(1, Math.max(0, (t - i * 35) / TRAVEL_MS));
      const eased = 1 - (1 - k) ** 3;
      const angle = this.from + (this.to - this.from) * eased;
      const arc = Math.sin(Math.PI * eased) * 0.08; // a little hop over the rim
      sprite.position.set(Math.sin(angle) * this.radius, this.height + arc, Math.cos(angle) * this.radius);
      const bloom = Math.max(0, (t - TRAVEL_MS) / BLOOM_MS);
      const head = i === 0 ? 1 + Math.sin(Math.min(1, bloom) * Math.PI) * 2.2 : 1 - i / TRAIL;
      sprite.scale.setScalar(this.size * head);
      sprite.material.opacity = bloom > 0 ? (i === 0 ? 1 - bloom : 0) : 1 - i / TRAIL;
    });
  }
}
