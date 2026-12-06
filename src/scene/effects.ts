// Little effects that give the marbles personality: every move picks one style at random (dust
// puffs, a glowing whoosh trail, or sparkles), each hop lands with it, and a kill bursts into
// sparks and smoke in the victim's colour. One pool of sprites; Low graphics uses fewer.
import * as THREE from 'three';

type Style = 'dust' | 'whoosh' | 'sparkle';
const STYLES: Style[] = ['dust', 'whoosh', 'sparkle'];

interface Particle {
  sprite: THREE.Sprite;
  velocity: THREE.Vector3;
  born: number;
  life: number;
  size: [number, number]; // start and end size
  opacity: number;
  gravity: number;
}

function softTexture(stops: [number, string][]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Effects {
  readonly group = new THREE.Group();
  private free: THREE.Sprite[] = [];
  private live: Particle[] = [];
  private style: Style = 'dust';
  private smoke = softTexture([
    [0, 'rgba(255,255,255,0.9)'],
    [0.5, 'rgba(255,255,255,0.35)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  private glow = softTexture([
    [0, 'rgba(255,255,255,1)'],
    [0.3, 'rgba(255,255,255,0.6)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  private tmp = new THREE.Vector3();

  /** `amount` scales how many particles each effect makes (lower on weak graphics). */
  constructor(private amount: number) {
    for (let i = 0; i < Math.round(180 * amount); i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, toneMapped: false }));
      sprite.visible = false;
      sprite.renderOrder = 4;
      this.free.push(sprite);
      this.group.add(sprite);
    }
  }

  /** A new move: pick this move's style. */
  newMove(): void {
    this.style = STYLES[Math.floor(Math.random() * STYLES.length)]!;
  }

  private emit(
    at: THREE.Vector3,
    color: THREE.ColorRepresentation,
    o: {
      glow?: boolean;
      speed: number;
      up: number;
      life: number;
      size: [number, number];
      opacity: number;
      gravity?: number;
    },
  ): void {
    const sprite = this.free.pop();
    if (!sprite) return;
    const material = sprite.material;
    material.map = o.glow ? this.glow : this.smoke;
    material.blending = o.glow ? THREE.AdditiveBlending : THREE.NormalBlending;
    material.color.set(color);
    material.needsUpdate = true;
    sprite.position.copy(at);
    sprite.visible = true;
    const a = Math.random() * Math.PI * 2;
    const speed = o.speed * (0.5 + Math.random() * 0.5);
    this.live.push({
      sprite,
      velocity: new THREE.Vector3(
        Math.cos(a) * speed,
        o.up * (0.6 + Math.random() * 0.8),
        Math.sin(a) * speed,
      ),
      born: performance.now(),
      life: o.life * (0.7 + Math.random() * 0.6),
      size: o.size,
      opacity: o.opacity,
      gravity: o.gravity ?? 0,
    });
  }

  private times(n: number, fn: () => void): void {
    for (let i = 0; i < Math.max(1, Math.round(n * this.amount)); i++) fn();
  }

  /** A marble is on its way (called every frame it moves). */
  trail(at: THREE.Vector3, color: THREE.Color): void {
    if (Math.random() > 0.5 * this.amount + 0.2) return;
    if (this.style === 'whoosh')
      this.emit(at, color, { glow: true, speed: 0.01, up: 0, life: 320, size: [0.05, 0.01], opacity: 0.7 });
    else if (this.style === 'sparkle' && Math.random() < 0.5)
      this.emit(at, '#ffe7a8', {
        glow: true,
        speed: 0.05,
        up: 0.08,
        life: 500,
        size: [0.025, 0],
        opacity: 1,
      });
    else if (this.style === 'dust' && Math.random() < 0.35)
      this.emit(at, '#d8c4a4', { speed: 0.02, up: 0.02, life: 450, size: [0.02, 0.05], opacity: 0.35 });
  }

  /** A marble lands in a hole (`final`: the last hole of its move). */
  land(at: THREE.Vector3, color: THREE.Color, final: boolean): void {
    const big = final ? 2 : 1;
    if (this.style === 'dust')
      this.times(4 * big, () =>
        this.emit(at, '#e2d2b8', { speed: 0.12, up: 0.03, life: 600, size: [0.02, 0.07], opacity: 0.5 }),
      );
    else if (this.style === 'sparkle')
      this.times(3 * big, () =>
        this.emit(at, '#fff0c0', {
          glow: true,
          speed: 0.1,
          up: 0.25,
          life: 550,
          size: [0.03, 0],
          opacity: 1,
          gravity: 0.6,
        }),
      );
    else
      this.times(3 * big, () =>
        this.emit(at, color, {
          glow: true,
          speed: 0.15,
          up: 0.02,
          life: 380,
          size: [0.05, 0.015],
          opacity: 0.8,
        }),
      );
  }

  /** A kill: sparks in the victim's colour fly out, with a puff of smoke. */
  kill(at: THREE.Vector3, color: THREE.Color): void {
    this.times(26, () =>
      this.emit(at, color, {
        glow: true,
        speed: 0.45,
        up: 0.5,
        life: 800,
        size: [0.045, 0],
        opacity: 1,
        gravity: 1.2,
      }),
    );
    this.times(10, () =>
      this.emit(at, '#f4e6d0', { speed: 0.2, up: 0.06, life: 900, size: [0.04, 0.13], opacity: 0.55 }),
    );
    this.times(6, () =>
      this.emit(at, '#fff4d0', {
        glow: true,
        speed: 0.05,
        up: 0.2,
        life: 400,
        size: [0.12, 0.02],
        opacity: 1,
      }),
    );
  }

  update(now: number, dt: number): void {
    const s = dt / 1000;
    this.live = this.live.filter((p) => {
      const t = (now - p.born) / p.life;
      if (t >= 1) {
        p.sprite.visible = false;
        this.free.push(p.sprite);
        return false;
      }
      p.velocity.y -= p.gravity * s;
      p.velocity.multiplyScalar(1 - 2.5 * s); // air slows everything down
      p.sprite.position.add(this.tmp.copy(p.velocity).multiplyScalar(s));
      p.sprite.scale.setScalar(THREE.MathUtils.lerp(p.size[0], p.size[1], t));
      p.sprite.material.opacity = p.opacity * (1 - t) * Math.min(1, t * 8);
      return true;
    });
  }
}
