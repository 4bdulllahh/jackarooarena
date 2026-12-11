// Kill animations: each player picks how their kills look (Customise), and everyone sees it. Each
// one starts at the moment of the hit (the victim is already flying home), so the prop lands, fires
// or opens right where the victim stood. Props are made in code and fade out after about a second.
import * as THREE from 'three';
import type { Effects } from './effects';
import type { KillLook } from '../domain/lobby';

type Step = (k: number, obj: THREE.Object3D) => void;
interface Show {
  obj: THREE.Object3D;
  start: number;
  ms: number;
  step: Step;
}

const SAND = '#d8c4a4';
const SMOKE = '#d9d2e6';

const std = (color: string, roughness = 0.6, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, transparent: true });

/** Fade every material under `obj` to `opacity`. */
function fade(obj: THREE.Object3D, opacity: number): void {
  obj.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (m) m.opacity = opacity;
  });
}

/** A sand swirl: pale and dark spiral arms fading out at the rim. */
function swirlTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const rim = g.createRadialGradient(64, 64, 10, 64, 64, 64);
  rim.addColorStop(0, '#8a6a42');
  rim.addColorStop(0.8, 'rgba(216,196,164,0.9)');
  rim.addColorStop(1, 'rgba(216,196,164,0)');
  g.fillStyle = rim;
  g.fillRect(0, 0, 128, 128);
  g.lineWidth = 5;
  for (let arm = 0; arm < 3; arm++) {
    g.strokeStyle = arm % 2 ? 'rgba(120,90,55,0.7)' : 'rgba(240,225,195,0.7)';
    g.beginPath();
    for (let t = 0; t < 1; t += 0.02) {
      const a = t * Math.PI * 3 + (arm * Math.PI * 2) / 3;
      g.lineTo(64 + Math.cos(a) * t * 58, 64 + Math.sin(a) * t * 58);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A dark pit with a ragged, cracked edge. */
function holeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const pit = g.createRadialGradient(64, 64, 0, 64, 64, 60);
  pit.addColorStop(0, '#000000');
  pit.addColorStop(0.75, '#1a0f08');
  pit.addColorStop(1, 'rgba(60,40,25,0)');
  g.fillStyle = pit;
  g.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = 50 + (i % 3) * 5;
    g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
  }
  g.fill();
  g.strokeStyle = 'rgba(30,18,10,0.8)';
  g.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    g.beginPath();
    g.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50);
    g.lineTo(64 + Math.cos(a + 0.1) * 63, 64 + Math.sin(a + 0.1) * 63);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 0 until `a`, 1 from `b`, smooth in between. */
const ramp = (k: number, a: number, b: number) => THREE.MathUtils.smoothstep(k, a, b);

export class KillShow {
  readonly group = new THREE.Group();
  private live: Show[] = [];

  /** `scale` sizes the props (1 on the board). */
  constructor(
    private effects: Effects,
    private scale = 1,
  ) {}

  /** Play `look` where a marble was just hit ('surprise': a different one each time). */
  play(look: KillLook, at: THREE.Vector3, color: THREE.Color): void {
    const kinds = KILL_KINDS;
    const kind = look === 'surprise' ? kinds[Math.floor(Math.random() * kinds.length)]! : look;
    const spot = at.clone();
    this[kind](spot, color);
  }

  private add(obj: THREE.Object3D, at: THREE.Vector3, ms: number, step: Step): void {
    obj.position.copy(at);
    obj.scale.setScalar(this.scale);
    this.group.add(obj);
    this.live.push({ obj, start: performance.now(), ms, step });
  }

  private dust(at: THREE.Vector3, n: number, color = SAND, speed = 0.25): void {
    this.effects.times(n, () =>
      this.effects.emit(at, color, { speed, up: 0.08, life: 700, size: [0.025, 0.09], opacity: 0.6 }),
    );
  }

  /** Camel Stomp: a big hoof is already down on the spot, lifts, stomps once more, and lifts away. */
  private stomp(at: THREE.Vector3): void {
    const hoof = new THREE.Group();
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.03, 20), std('#a4774a', 0.85));
    foot.position.y = 0.015;
    const split = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.031, 0.04), std('#3b2716', 0.9));
    split.position.set(0, 0.015, 0.012);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.12, 16), std('#b88a5a', 0.85));
    leg.position.y = 0.09;
    hoof.add(foot, split, leg);
    let stomped = false;
    this.effects.shake = 1;
    this.dust(at, 12);
    this.add(hoof, at, 1300, (k, o) => {
      // Down, up, down again (second stomp at 0.45), then up and gone.
      const lift = k < 0.45 ? Math.sin((k / 0.45) * Math.PI) : ramp(k, 0.6, 1);
      o.position.y = at.y + lift * 0.09 * this.scale;
      if (!stomped && k > 0.45) {
        stomped = true;
        this.effects.shake = 0.8;
        this.dust(at, 14, SAND, 0.35);
      }
      fade(o, 1 - ramp(k, 0.75, 1));
    });
  }

  /** The Slipper: a sandal smacks the spot, bounces up spinning and flies off. */
  private slipper(at: THREE.Vector3): void {
    const sandal = new THREE.Group();
    const sole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 24), std('#7a4a2a', 0.8));
    sole.scale.set(1, 1, 2.3);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.004, 8, 20, Math.PI), std('#c9a15a', 0.5));
    strap.position.set(0, 0.003, -0.012);
    sandal.add(sole, strap);
    this.effects.shake = 1;
    this.dust(at, 10);
    this.effects.emit(at, '#fff4d0', {
      glow: true,
      speed: 0,
      up: 0,
      life: 300,
      size: [0.05, 0.16],
      opacity: 0.9,
    });
    const away = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    sandal.rotation.y = Math.random() * Math.PI;
    this.add(sandal, at, 1000, (k, o) => {
      const fly = ramp(k, 0.15, 1);
      o.position.set(
        at.x + away.x * fly * 0.12 * this.scale,
        at.y + 0.004 + Math.sin(fly * Math.PI) * 0.1 * this.scale,
        at.z + away.z * fly * 0.12 * this.scale,
      );
      o.rotation.x = fly * Math.PI * 3;
      fade(o, 1 - ramp(k, 0.6, 1));
    });
  }

  /** Bakhoor Puff: a soft cloud of incense smoke blooms and drifts up, with a few embers. */
  private puff(at: THREE.Vector3): void {
    this.effects.shake = 0.4;
    this.effects.times(22, () =>
      this.effects.emit(at, SMOKE, {
        speed: 0.12,
        up: 0.12,
        life: 1500,
        size: [0.04, 0.16],
        opacity: 0.7,
        spin: 1,
      }),
    );
    this.effects.times(8, () =>
      this.effects.emit(at, '#ff9a3a', {
        glow: true,
        speed: 0.08,
        up: 0.25,
        life: 900,
        size: [0.012, 0],
        opacity: 1,
      }),
    );
  }

  /** Iftar Cannon: a little brass cannon pops up on the spot and fires the marble home. */
  private cannon(at: THREE.Vector3, color: THREE.Color): void {
    const gun = new THREE.Group();
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.012, 0.06, 16),
      std('#b8862f', 0.35, 0.8),
    );
    barrel.rotation.x = -Math.PI / 2.6; // pointing up and out
    barrel.position.set(0, 0.02, 0.01);
    const cart = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.034), std('#5a3a22', 0.8));
    cart.position.y = 0.006;
    gun.add(barrel, cart);
    // Face away from the middle of the board.
    gun.rotation.y = Math.atan2(at.x, at.z);
    const out = new THREE.Vector3(at.x, 0, at.z).normalize();
    const muzzle = at
      .clone()
      .addScaledVector(out, 0.035 * this.scale)
      .setY(at.y + 0.045 * this.scale);
    this.effects.shake = 1;
    this.effects.emit(muzzle, '#fff1c0', {
      glow: true,
      speed: 0,
      up: 0,
      life: 260,
      size: [0.06, 0.2],
      opacity: 1,
    });
    this.effects.times(14, () =>
      this.effects.emit(muzzle, '#bdb6a8', {
        speed: 0.2,
        up: 0.15,
        life: 1100,
        size: [0.03, 0.12],
        opacity: 0.6,
      }),
    );
    this.effects.times(10, () =>
      this.effects.emit(muzzle, color, {
        glow: true,
        speed: 0.35,
        up: 0.3,
        life: 600,
        size: [0.02, 0],
        opacity: 1,
        gravity: 1,
      }),
    );
    this.add(gun, at, 1200, (k, o) => {
      const rise = ramp(k, 0, 0.08) * (1 - ramp(k, 0.8, 1));
      o.scale.setScalar(this.scale * Math.max(0.001, rise));
      // Recoil: a quick kick back, then it settles.
      const kick = Math.sin(Math.min(1, k / 0.25) * Math.PI) * 0.015 * this.scale;
      o.position.set(at.x - out.x * kick, at.y, at.z - out.z * kick);
    });
  }

  /** Mortar & Pestle: a brass bowl rises round the spot and a pestle pounds it three times. */
  private pestle(at: THREE.Vector3): void {
    const set = new THREE.Group();
    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      std('#b8862f', 0.35, 0.8),
    );
    bowl.material.side = THREE.DoubleSide;
    bowl.position.y = 0.03;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.01, 0.08, 12), std('#8a5a30', 0.7));
    stick.rotation.z = 0.35;
    set.add(bowl, stick);
    let hits = 0;
    this.add(set, at, 1400, (k, o) => {
      const sink = ramp(k, 0, 0.1) * (1 - ramp(k, 0.85, 1)); // the bowl rises out of the board, then sinks
      bowl.position.y = (0.03 - 0.03 * (1 - sink)) * 1;
      // Three pounds: the pestle rises and falls between 0.1 and 0.8.
      const beat = ramp(k, 0.1, 0.8) * 3;
      const up = Math.abs(Math.sin(beat * Math.PI));
      stick.position.set(0.004, 0.035 + up * 0.04, 0);
      if (beat >= hits + 0.5 && hits < 3) {
        hits++;
        this.effects.shake = 0.5;
        this.dust(o.position.clone().setY(at.y + 0.03 * this.scale), 8, '#f2ead8', 0.18);
      }
      fade(o, 1 - ramp(k, 0.85, 1));
    });
  }

  /** Quicksand: a swirl of sand opens on the spot and spins shut, pulling grains in. */
  private quicksand(at: THREE.Vector3): void {
    const swirl = new THREE.Mesh(
      new THREE.CircleGeometry(0.035, 32),
      new THREE.MeshBasicMaterial({ map: swirlTexture(), transparent: true, depthWrite: false }),
    );
    swirl.rotation.x = -Math.PI / 2;
    swirl.renderOrder = 3;
    this.effects.shake = 0.3;
    this.add(swirl, at.clone().setY(at.y + 0.002), 1500, (k, o) => {
      o.rotation.z = k * Math.PI * 5;
      o.scale.setScalar(this.scale * Math.max(0.001, Math.sin(Math.min(1, k * 1.1) * Math.PI)));
      if (Math.random() < 0.5)
        this.effects.emit(o.position, SAND, {
          speed: 0.06,
          up: -0.02,
          life: 500,
          size: [0.012, 0],
          opacity: 0.8,
        });
    });
  }

  /** Sinkhole: the board cracks open into a dark hole, rubble falls in, and it closes over. */
  private sinkhole(at: THREE.Vector3): void {
    const hole = new THREE.Mesh(
      new THREE.CircleGeometry(0.03, 24),
      new THREE.MeshBasicMaterial({ map: holeTexture(), transparent: true, depthWrite: false }),
    );
    hole.rotation.x = -Math.PI / 2;
    hole.renderOrder = 3;
    this.effects.shake = 1;
    this.effects.times(14, () =>
      this.effects.emit(at, '#6b4a2e', {
        speed: 0.18,
        up: 0.25,
        life: 800,
        size: [0.012, 0.004],
        opacity: 1,
        gravity: 1.6,
      }),
    );
    this.dust(at, 8, '#9c8466');
    this.add(hole, at.clone().setY(at.y + 0.002), 1500, (k, o) => {
      const open = ramp(k, 0, 0.12) * (1 - ramp(k, 0.75, 1));
      o.scale.setScalar(this.scale * Math.max(0.001, open));
    });
  }

  update(now: number): void {
    this.live = this.live.filter((s) => {
      const k = Math.min(1, (now - s.start) / s.ms);
      s.step(k, s.obj);
      if (k < 1) return true;
      this.group.remove(s.obj);
      s.obj.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        const material = mesh.material as THREE.MeshBasicMaterial | undefined;
        material?.map?.dispose(); // the swirl and pit textures are made per kill
        material?.dispose();
      });
      return false;
    });
  }
}

/** The kills that exist (the order Surprise me picks from). */
export const KILL_KINDS = [
  'stomp',
  'pestle',
  'slipper',
  'puff',
  'cannon',
  'quicksand',
  'sinkhole',
] as const satisfies readonly Exclude<KillLook, 'surprise'>[];
