// Little effects that give the marbles personality, all in the marble's own colour. Every move
// mixes one or two looks at random for each colour: six shared looks (whoosh, sparkle, dust, comet,
// stars, bubbles) plus that colour's own (red embers, blue ripples, yellow sparks, green leaves),
// unless its player picked a fixed look in Settings. Kills and marbles reaching home get a bigger
// moment: a shockwave, a burst and a small screen shake. One pool of sprites; Low graphics uses fewer.
import * as THREE from 'three';
import type { HomeLook, Trail } from '../domain/lobby';

const SHARED: Trail[] = ['whoosh', 'sparkle', 'dust', 'comet', 'stars', 'bubbles'];
/** Each colour's own look (red, blue, yellow, green). */
const SIGNATURE: Trail[] = ['embers', 'ripples', 'sparks', 'leaves'];

interface Particle {
  sprite: THREE.Sprite;
  velocity: THREE.Vector3;
  born: number;
  life: number;
  size: [number, number]; // start and end size
  opacity: number;
  gravity: number;
  spin: number;
}

export interface Emit {
  map?: THREE.Texture;
  glow?: boolean;
  speed: number;
  up: number;
  life: number;
  size: [number, number];
  opacity: number;
  gravity?: number;
  spin?: number;
  /** Drawn over the board even where it dips below it (big shockwave rings). */
  over?: boolean;
}

function canvasTexture(draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function softTexture(stops: [number, string][]): THREE.CanvasTexture {
  return canvasTexture((g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, color] of stops) grad.addColorStop(at, color);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
}

const WHITE = new THREE.Color('#ffffff');
const EMBER = new THREE.Color('#ff8a2a');
const SAND = new THREE.Color('#d8c4a4');

export class Effects {
  readonly group = new THREE.Group();
  private free: THREE.Sprite[] = [];
  private live: Particle[] = [];
  /** This move's looks for each colour. */
  private mix: Trail[][] = [[], [], [], []];
  /** A look each player picked in Settings (null: surprise me, a new mix every move). */
  chosen: (Trail | null)[] = [null, null, null, null];
  /** Screen shake left, 0..1; main.ts jolts the camera by it. */
  shake = 0;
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
  private ring = canvasTexture((g) => {
    g.strokeStyle = '#ffffff';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(32, 32, 26, 0, Math.PI * 2);
    g.stroke();
  });
  private star = canvasTexture((g) => {
    g.fillStyle = '#ffffff';
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 7 : 30;
      const a = (i * Math.PI) / 4;
      g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
    }
    g.fill();
  });
  private leaf = canvasTexture((g) => {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(32, 32, 26, 11, Math.PI / 4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(14, 50);
    g.lineTo(50, 14);
    g.stroke();
  });
  private tmp = new THREE.Vector3();
  private tint = new THREE.Color();

  /** `amount` scales how many particles each effect makes (lower on weak graphics). */
  constructor(public amount: number) {
    for (let i = 0; i < 180; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, toneMapped: false }));
      sprite.visible = false;
      sprite.renderOrder = 4;
      this.free.push(sprite);
      this.group.add(sprite);
    }
  }

  /** A new move: each colour gets its picked look, or one or two at random from the shared looks and its own. */
  newMove(): void {
    this.mix = this.chosen.map((fixed, p) => {
      if (fixed) return [fixed];
      const pool = [...SHARED, SIGNATURE[p]!, SIGNATURE[p]!]; // its own look comes up more often
      const first = pool[Math.floor(Math.random() * pool.length)]!;
      const second = pool[Math.floor(Math.random() * pool.length)]!;
      return Math.random() < 0.5 && second !== first ? [first, second] : [first];
    });
  }

  emit(at: THREE.Vector3, color: THREE.ColorRepresentation, o: Emit): void {
    const sprite = this.free.pop();
    if (!sprite) return;
    const material = sprite.material;
    material.map = o.map ?? (o.glow ? this.glow : this.smoke);
    material.blending = o.glow ? THREE.AdditiveBlending : THREE.NormalBlending;
    material.color.set(color);
    material.rotation = Math.random() * Math.PI * 2;
    material.depthTest = !o.over;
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
      spin: (o.spin ?? 0) * (Math.random() < 0.5 ? -1 : 1),
    });
  }

  times(n: number, fn: () => void): void {
    for (let i = 0; i < Math.max(1, Math.round(n * this.amount)); i++) fn();
  }

  /** The colour lightened toward white (or another colour) by `t`. */
  private toward(color: THREE.Color, t: number, to = WHITE): THREE.Color {
    return this.tint.copy(color).lerp(to, t);
  }

  /** A marble of player `owner` is on its way (called every frame it moves). */
  trail(at: THREE.Vector3, color: THREE.Color, owner: number): void {
    for (const look of this.mix[owner] ?? []) {
      if (Math.random() > 0.5 * this.amount + 0.2) continue;
      const r = Math.random();
      switch (look) {
        case 'whoosh':
          this.emit(at, color, {
            glow: true,
            speed: 0.01,
            up: 0,
            life: 320,
            size: [0.05, 0.01],
            opacity: 0.7,
          });
          break;
        case 'sparkle':
          if (r < 0.5)
            this.emit(at, this.toward(color, 0.6), {
              glow: true,
              speed: 0.05,
              up: 0.08,
              life: 500,
              size: [0.025, 0],
              opacity: 1,
            });
          break;
        case 'dust':
          if (r < 0.35)
            this.emit(at, this.toward(color, 0.6, SAND), {
              speed: 0.02,
              up: 0.02,
              life: 450,
              size: [0.02, 0.05],
              opacity: 0.35,
            });
          break;
        case 'comet':
          this.emit(at, color, { glow: true, speed: 0, up: 0, life: 520, size: [0.08, 0], opacity: 0.6 });
          if (r < 0.4)
            this.emit(at, WHITE, { glow: true, speed: 0.01, up: 0, life: 200, size: [0.03, 0], opacity: 1 });
          break;
        case 'stars':
          if (r < 0.4)
            this.emit(at, this.toward(color, 0.5), {
              map: this.star,
              glow: true,
              speed: 0.04,
              up: 0.06,
              life: 650,
              size: [0.04, 0],
              opacity: 1,
              spin: 4,
            });
          break;
        case 'bubbles':
          if (r < 0.35)
            this.emit(at, this.toward(color, 0.3), {
              map: this.ring,
              speed: 0.015,
              up: 0.06,
              life: 750,
              size: [0.01, 0.04],
              opacity: 0.7,
            });
          break;
        case 'embers':
          if (r < 0.6)
            this.emit(at, this.toward(color, 0.5, EMBER), {
              glow: true,
              speed: 0.03,
              up: 0.1,
              life: 700,
              size: [0.022, 0],
              opacity: 1,
              gravity: -0.15,
            });
          break;
        case 'ripples':
          if (r < 0.2)
            this.emit(at, color, {
              map: this.ring,
              speed: 0,
              up: 0,
              life: 650,
              size: [0.02, 0.08],
              opacity: 0.7,
            });
          break;
        case 'sparks':
          if (r < 0.6)
            this.emit(at, this.toward(color, 0.5), {
              glow: true,
              speed: 0.25,
              up: 0.15,
              life: 350,
              size: [0.016, 0],
              opacity: 1,
              gravity: 1,
            });
          break;
        case 'leaves':
          if (r < 0.3)
            this.emit(at, this.toward(color, 0.15), {
              map: this.leaf,
              speed: 0.05,
              up: 0.04,
              life: 950,
              size: [0.032, 0.026],
              opacity: 0.9,
              gravity: 0.1,
              spin: 3,
            });
          break;
      }
    }
  }

  /** A marble of player `owner` lands in a hole (`final`: the last hole of its move). */
  land(at: THREE.Vector3, color: THREE.Color, owner: number, final: boolean): void {
    const big = final ? 2 : 1;
    for (const look of this.mix[owner] ?? []) {
      switch (look) {
        case 'whoosh':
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
          break;
        case 'sparkle':
          this.times(3 * big, () =>
            this.emit(at, this.toward(color, 0.6), {
              glow: true,
              speed: 0.1,
              up: 0.25,
              life: 550,
              size: [0.03, 0],
              opacity: 1,
              gravity: 0.6,
            }),
          );
          break;
        case 'dust':
          this.times(4 * big, () =>
            this.emit(at, this.toward(color, 0.6, SAND), {
              speed: 0.12,
              up: 0.03,
              life: 600,
              size: [0.02, 0.07],
              opacity: 0.5,
            }),
          );
          break;
        case 'comet':
          this.emit(at, color, {
            glow: true,
            speed: 0,
            up: 0,
            life: 420,
            size: [0.06 * big, 0],
            opacity: 0.9,
          });
          break;
        case 'stars':
          this.times(2 * big, () =>
            this.emit(at, this.toward(color, 0.5), {
              map: this.star,
              glow: true,
              speed: 0.12,
              up: 0.2,
              life: 600,
              size: [0.04, 0],
              opacity: 1,
              gravity: 0.5,
              spin: 5,
            }),
          );
          break;
        case 'bubbles':
          this.times(2 * big, () =>
            this.emit(at, this.toward(color, 0.3), {
              map: this.ring,
              speed: 0.06,
              up: 0.1,
              life: 700,
              size: [0.01, 0.05],
              opacity: 0.7,
            }),
          );
          break;
        case 'embers':
          this.times(3 * big, () =>
            this.emit(at, this.toward(color, 0.5, EMBER), {
              glow: true,
              speed: 0.08,
              up: 0.25,
              life: 800,
              size: [0.024, 0],
              opacity: 1,
              gravity: -0.1,
            }),
          );
          break;
        case 'ripples':
          this.emit(at, color, {
            map: this.ring,
            speed: 0,
            up: 0,
            life: 700,
            size: [0.02, 0.07 * big],
            opacity: 0.8,
          });
          break;
        case 'sparks':
          this.times(4 * big, () =>
            this.emit(at, this.toward(color, 0.5), {
              glow: true,
              speed: 0.35,
              up: 0.3,
              life: 400,
              size: [0.02, 0],
              opacity: 1,
              gravity: 1.5,
            }),
          );
          break;
        case 'leaves':
          this.times(2 * big, () =>
            this.emit(at, this.toward(color, 0.15), {
              map: this.leaf,
              speed: 0.1,
              up: 0.1,
              life: 1000,
              size: [0.032, 0.026],
              opacity: 0.9,
              gravity: 0.15,
              spin: 3,
            }),
          );
          break;
      }
    }
  }

  /** A kill: a shockwave, sparks in the victim's colour, smoke and a jolt of the camera. */
  kill(at: THREE.Vector3, color: THREE.Color): void {
    this.shake = 1;
    this.emit(at, color, {
      map: this.ring,
      glow: true,
      speed: 0,
      up: 0,
      life: 650,
      size: [0.03, 0.35],
      over: true,
      opacity: 1,
    });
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

  /** A marble reaches its home lane: a ring opens and a fountain of stars in its colour. */
  /** A marble reached home: the owner's picked celebration (stars unless they picked another). */
  home(at: THREE.Vector3, color: THREE.Color, look: HomeLook = 'stars'): void {
    this.shake = Math.max(this.shake, 0.4);
    if (look !== 'stars') return this[look](at.clone(), color);
    this.emit(at, color, {
      map: this.ring,
      glow: true,
      speed: 0,
      up: 0,
      life: 800,
      size: [0.03, 0.22],
      over: true,
      opacity: 1,
    });
    this.times(16, () =>
      this.emit(at, this.toward(color, 0.5), {
        map: this.star,
        glow: true,
        speed: 0.18,
        up: 0.55,
        life: 900,
        size: [0.05, 0],
        opacity: 1,
        gravity: 0.9,
        spin: 6,
      }),
    );
    this.times(4, () =>
      this.emit(at, WHITE, { glow: true, speed: 0.03, up: 0.1, life: 500, size: [0.1, 0.02], opacity: 1 }),
    );
  }

  /** A partner ping: two rings pulse out from the spot in the pinger's colour. */
  ping(at: THREE.Vector3, color: THREE.Color): void {
    const ring = {
      map: this.ring,
      glow: true,
      speed: 0,
      up: 0,
      size: [0.02, 0.12] as [number, number],
      over: true,
    };
    this.emit(at, color, { ...ring, life: 700, opacity: 1 });
    setTimeout(() => this.emit(at, color, { ...ring, life: 700, opacity: 0.8 }), 350);
    this.emit(at, WHITE, { glow: true, speed: 0, up: 0, life: 500, size: [0.04, 0.01], opacity: 1 });
  }

  /** Fireworks: two rockets go up and burst into glowing sparks in your colour and gold. */
  private fireworks(at: THREE.Vector3, color: THREE.Color): void {
    const tint = color.clone();
    for (const [delay, dx] of [
      [0, -0.02],
      [260, 0.025],
    ] as const) {
      this.emit(at, '#fff1c0', { glow: true, speed: 0, up: 0.9, life: 300, size: [0.025, 0.01], opacity: 1 });
      setTimeout(() => {
        const top = at.clone().add(new THREE.Vector3(dx, 0.17, 0));
        this.times(22, () =>
          this.emit(top, Math.random() < 0.5 ? tint : '#ffd36a', {
            glow: true,
            speed: 0.35,
            up: 0.25,
            life: 900,
            size: [0.03, 0],
            opacity: 1,
            gravity: 0.6,
          }),
        );
      }, 280 + delay);
    }
  }

  /** Confetti: a pop of little paper bits in many colours that flutter down. */
  private confetti(at: THREE.Vector3): void {
    const colors = ['#e94b3c', '#f5c242', '#3cb4e9', '#5ad16b', '#c45ae9', '#ffffff'];
    this.times(30, () =>
      this.emit(at, colors[Math.floor(Math.random() * colors.length)]!, {
        map: this.leaf,
        speed: 0.3,
        up: 0.7,
        life: 1400,
        size: [0.02, 0.016],
        opacity: 1,
        gravity: 0.9,
        spin: 8,
      }),
    );
  }

  /** Qahwa steam: warm curls of steam rise slowly, with a few cardamom-gold specks. */
  private steam(at: THREE.Vector3): void {
    this.times(14, () =>
      this.emit(at, '#f4efe6', {
        speed: 0.03,
        up: 0.14,
        life: 1800,
        size: [0.03, 0.1],
        opacity: 0.5,
        spin: 1.5,
      }),
    );
    this.times(6, () =>
      this.emit(at, '#d8a84a', {
        glow: true,
        speed: 0.05,
        up: 0.18,
        life: 1100,
        size: [0.012, 0],
        opacity: 1,
      }),
    );
  }

  /** Sky lanterns: a few soft golden lights float up and fade. */
  private lanterns(at: THREE.Vector3, color: THREE.Color): void {
    this.times(6, () =>
      this.emit(at, Math.random() < 0.4 ? this.toward(color, 0.5) : '#ffc35a', {
        glow: true,
        speed: 0.04,
        up: 0.2,
        life: 2000,
        size: [0.035, 0.02],
        opacity: 0.9,
      }),
    );
  }

  /** Rose petals: a burst of red and pink petals that drift down. */
  private petals(at: THREE.Vector3): void {
    this.times(20, () =>
      this.emit(at, Math.random() < 0.5 ? '#d8344f' : '#f28aa0', {
        map: this.leaf,
        speed: 0.2,
        up: 0.45,
        life: 1600,
        size: [0.022, 0.018],
        opacity: 1,
        gravity: 0.5,
        spin: 4,
      }),
    );
  }

  update(now: number, dt: number): void {
    const s = dt / 1000;
    this.shake = Math.max(0, this.shake - s * 3);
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
      p.sprite.material.rotation += p.spin * s;
      p.sprite.material.opacity = p.opacity * (1 - t) * Math.min(1, t * 8);
      return true;
    });
  }
}
