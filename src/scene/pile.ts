// The pile of played cards in the board's card well. A played card flies from the player's hand
// to the middle, floats there big and facing you inside a faint pyramid of light (so everyone
// sees what was played; each screen turns it to its own camera), then drops onto the pile. The
// pile is a real stack of cards with backs and thickness, the newest on top and easy to read.
// When the deck is reshuffled the stack squares up and sinks away.
import * as THREE from 'three';
import type { Card } from '../domain/cards';
import { CARD_MS } from '../domain/timing';
import { BOARD_RADIUS, BOARD_TOP, WELL } from './board';
import { cardMaterial } from './players';

const SCALE = 1.6; // the board is about twice a real one, so its cards are too
const SHOW_SCALE = 3.2; // the card floating in the middle
const SHOW_MS = 1300; // how long it floats before dropping
const DROP_MS = 420;
const LEAVE_MS = 900;
const THICK = 0.00045; // one card's thickness (before scaling)
const FLOOR = BOARD_TOP - 0.006; // the well's floor
const SHOW_AT = new THREE.Vector3(0, BOARD_TOP + 0.26, 0);
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

const cardGeometry = new THREE.BoxGeometry(0.063, 0.088, THICK);
const edge = new THREE.MeshStandardMaterial({ color: '#ece4d4', roughness: 1, envMapIntensity: 0 });
const back = cardMaterial('back', false);

/** A soft round glow for the light at the pyramid's base. */
function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,236,200,0.9)');
  gradient.addColorStop(0.4, 'rgba(255,214,150,0.35)');
  gradient.addColorStop(1, 'rgba(255,214,150,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

interface Flight {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  fromQ: THREE.Quaternion;
  fromScale: number;
  to: THREE.Vector3; // its place on the pile
  toQ: THREE.Quaternion;
  start: number;
  dropAt: number; // when it leaves the middle for the pile (sooner if another card comes)
  dropping: boolean;
}

export class Pile {
  readonly group = new THREE.Group();
  private stack = new THREE.Group();
  private flights: Flight[] = [];
  private leaving: { group: THREE.Group; start: number }[] = [];
  private count = 0;
  private holo = new THREE.Group();
  private holoMaterials: THREE.Material[] = [];
  private camQ = new THREE.Quaternion();

  constructor() {
    // The showcase: a faint pyramid of warm light standing in the well, with a glow at its base.
    const pyramid = new THREE.ConeGeometry(0.27, 0.6, 4, 1, true).rotateY(Math.PI / 4);
    const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 };
    const glass = new THREE.MeshBasicMaterial({ color: '#ffcf8a', side: THREE.DoubleSide, ...additive });
    const lines = new THREE.LineBasicMaterial({ color: '#ffe2b0', ...additive });
    const glow = new THREE.MeshBasicMaterial({ map: glowTexture(), ...additive });
    const cone = new THREE.Mesh(pyramid, glass);
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(pyramid), lines);
    const base = new THREE.Mesh(new THREE.CircleGeometry(0.24, 32).rotateX(-Math.PI / 2), glow);
    for (const o of [cone, frame]) o.position.y = 0.3;
    base.position.y = 0.002;
    this.holo.add(cone, frame, base);
    this.holo.position.y = BOARD_TOP;
    this.holo.visible = false;
    this.holoMaterials = [glass, lines, glow];
    this.group.add(this.stack, this.holo);
  }

  /** Throw `card` from world position `from` onto the pile. */
  throw(card: Card, from: THREE.Vector3, now = performance.now()): void {
    for (const f of this.flights) f.dropAt = Math.min(f.dropAt, now); // a card still floating makes room
    const mesh = new THREE.Mesh(cardGeometry, [edge, edge, edge, edge, cardMaterial(card, false), back]);
    const spread = WELL * BOARD_RADIUS * 0.22;
    const to = new THREE.Vector3(
      (Math.random() - 0.5) * spread,
      FLOOR + (this.count++ + 0.5) * THICK * SCALE,
      (Math.random() - 0.5) * spread,
    );
    const fromQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.4, 0, 0));
    mesh.position.copy(from);
    mesh.quaternion.copy(fromQ);
    mesh.scale.setScalar(SCALE);
    this.stack.add(mesh);
    this.flights.push({
      mesh,
      from: from.clone(),
      fromQ,
      fromScale: SCALE,
      to,
      toQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, (Math.random() - 0.5) * 0.7)),
      start: now,
      dropAt: now + CARD_MS + SHOW_MS,
      dropping: false,
    });
  }

  /** A new shuffle: the pile squares up and sinks away. */
  clear(now = performance.now()): void {
    for (const f of this.flights) {
      f.mesh.position.copy(f.to);
      f.mesh.quaternion.copy(f.toQ);
      f.mesh.scale.setScalar(SCALE);
    }
    this.flights = [];
    if (this.stack.children.length) this.leaving.push({ group: this.stack, start: now });
    else this.group.remove(this.stack);
    this.stack = new THREE.Group();
    this.group.add(this.stack);
    this.count = 0;
  }

  update(now: number, camera: THREE.Camera): void {
    camera.getWorldQuaternion(this.camQ);
    let show = 0;
    this.flights = this.flights.filter((f) => {
      const { mesh } = f;
      if (now < f.dropAt) {
        // Up to the middle, growing and turning to face you, then a gentle float.
        const fly = Math.min(1, Math.max(0, (now - f.start) / CARD_MS));
        const e = 1 - (1 - fly) ** 3;
        mesh.position.lerpVectors(f.from, SHOW_AT, e);
        mesh.position.y += Math.sin((now - f.start) / 380) * 0.008 * e;
        mesh.quaternion.slerpQuaternions(f.fromQ, this.camQ, e);
        mesh.scale.setScalar(THREE.MathUtils.lerp(SCALE, SHOW_SCALE, e));
        show = Math.max(show, e);
        return true;
      }
      if (!f.dropping) {
        // Down onto the pile from wherever it is now.
        f.dropping = true;
        f.from = mesh.position.clone();
        f.fromQ = mesh.quaternion.clone();
        f.fromScale = mesh.scale.x;
      }
      const t = Math.min(1, (now - f.dropAt) / DROP_MS);
      const e = t * t * (3 - 2 * t);
      mesh.position.lerpVectors(f.from, f.to, e);
      mesh.quaternion.slerpQuaternions(f.fromQ, f.toQ, e);
      mesh.scale.setScalar(THREE.MathUtils.lerp(f.fromScale, SCALE, e));
      show = Math.max(show, ((1 - t) * (f.fromScale - SCALE)) / (SHOW_SCALE - SCALE));
      return t < 1;
    });
    this.holo.visible = show > 0.01;
    this.holoMaterials.forEach((m, i) => (m.opacity = show * [0.06, 0.35, 0.8][i]!));

    // Old piles square up into a neat stack, then sink out of the well.
    this.leaving = this.leaving.filter((l) => {
      const t = (now - l.start) / LEAVE_MS;
      const gather = Math.min(1, t * 2);
      l.group.children.forEach((card, i) => {
        card.position.x *= 1 - gather * 0.2;
        card.position.z *= 1 - gather * 0.2;
        card.quaternion.slerp(FLAT, gather * 0.2);
        card.position.y = FLOOR + (i + 0.5) * THICK * SCALE - Math.max(0, t - 0.5) * 0.08;
      });
      if (t < 1) return true;
      this.group.remove(l.group);
      return false;
    });
  }
}
