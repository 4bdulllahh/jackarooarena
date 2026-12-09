// The pile of played cards in the board's card well. A played card flies from the player's hand
// to the middle, floats there big and facing you (so everyone sees what was played; each screen
// turns it to its own camera), then drops onto the pile. The
// pile is a real stack of cards with backs and thickness, the newest on top and easy to read.
// When the deck is reshuffled the stack squares up and sinks away.
import * as THREE from 'three';
import type { Card } from '../domain/cards';
import { CARD_MS } from '../domain/timing';
import { BOARD_RADIUS, BOARD_TOP, WELL } from './board';
import { cardMaterial } from './cards';
import type { CardStart } from './seats';

const SCALE = 2; // the board is about twice a real one, so its cards are too
const SHOW_SCALE = 3.9; // the card floating in the middle
const SHOW_MS = 1300; // how long it floats before dropping
const DROP_MS = 420;
const LEAVE_MS = 900;
const THICK = 0.00045; // one card's thickness (before scaling)
const FLOOR = BOARD_TOP - 0.006; // the well's floor
const SHOW_AT = new THREE.Vector3(0, BOARD_TOP + 0.26, 0);
const FLIP_SHARE = 0.4; // of the flight: a face-down card first flips face up where it is
const flipQ = new THREE.Quaternion();
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)];
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

const cardGeometry = new THREE.BoxGeometry(0.063, 0.088, THICK);
const edge = new THREE.MeshStandardMaterial({ color: '#ece4d4', roughness: 1, envMapIntensity: 0 });
const back = cardMaterial('back', false);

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
  /** A face-down card flips face up first, over one of 4 ways (an axis and a direction), or null. */
  flip: { axis: THREE.Vector3; sign: number } | null;
  flipped: THREE.Quaternion; // its turn once flipped
}

export class Pile {
  readonly group = new THREE.Group();
  private stack = new THREE.Group();
  private flights: Flight[] = [];
  private leaving: { group: THREE.Group; start: number }[] = [];
  private count = 0;
  private camQ = new THREE.Quaternion();
  /** A card leaves the middle and drops onto the pile: for its sound. */
  onDrop: () => void = () => {};

  constructor() {
    this.group.add(this.stack);
  }

  /** Throw `card` from where it was held onto the pile. */
  throw(card: Card, from: CardStart, now = performance.now(), bunch = false): void {
    // A card still floating makes room, unless it is thrown in the same bunch.
    if (!bunch) for (const f of this.flights) f.dropAt = Math.min(f.dropAt, now);
    const mesh = new THREE.Mesh(cardGeometry, [edge, edge, edge, edge, cardMaterial(card, false), back]);
    const spread = WELL * BOARD_RADIUS * 0.22;
    const to = new THREE.Vector3(
      (Math.random() - 0.5) * spread,
      FLOOR + (this.count++ + 0.5) * THICK * SCALE,
      (Math.random() - 0.5) * spread,
    );
    mesh.userData.card = card;
    mesh.position.copy(from.pos);
    mesh.quaternion.copy(from.quat);
    mesh.scale.setScalar(from.scale);
    this.stack.add(mesh);
    const flip = from.faceDown
      ? { axis: AXES[Math.floor(Math.random() * 2)]!, sign: Math.random() < 0.5 ? 1 : -1 }
      : null;
    this.flights.push({
      mesh,
      from: from.pos.clone(),
      fromQ: from.quat.clone(),
      fromScale: from.scale,
      to,
      toQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, (Math.random() - 0.5) * 0.7)),
      start: now,
      dropAt: now + CARD_MS + SHOW_MS,
      dropping: false,
      flip,
      flipped: flip
        ? from.quat.clone().multiply(flipQ.setFromAxisAngle(flip.axis, flip.sign * Math.PI))
        : from.quat.clone(),
    });
  }

  /** Take a card back off the pile (yours, when autoplay played a different one). */
  take(card: Card): void {
    const mesh = this.stack.children.find((m) => m.userData.card === card);
    if (!mesh) return;
    this.stack.remove(mesh);
    this.flights = this.flights.filter((f) => f.mesh !== mesh);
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
    this.flights = this.flights.filter((f) => {
      const { mesh } = f;
      if (now < f.dropAt) {
        // A face-down card lifts a little and flips face up where it is; then it floats to the
        // middle, growing and turning to face you (a quarter turn for the players at the sides).
        const fly = Math.min(1, Math.max(0, (now - f.start) / CARD_MS));
        const flipT = f.flip ? Math.min(1, fly / FLIP_SHARE) : 1;
        const go = f.flip ? Math.max(0, (fly - FLIP_SHARE) / (1 - FLIP_SHARE)) : fly;
        const e = go * go * (3 - 2 * go);
        const lift = Math.sin(flipT * Math.PI) * Math.max(0.06, 0.05 * f.fromScale); // high enough that a standing card clears the table
        mesh.position.lerpVectors(f.from, SHOW_AT, e);
        mesh.position.y += lift + Math.sin(go * Math.PI) * 0.08 + Math.sin((now - f.start) / 380) * 0.008 * e;
        if (f.flip && flipT < 1) {
          const k = flipT * flipT * (3 - 2 * flipT);
          mesh.quaternion
            .copy(f.fromQ)
            .multiply(flipQ.setFromAxisAngle(f.flip.axis, f.flip.sign * Math.PI * k));
        } else mesh.quaternion.slerpQuaternions(f.flipped, this.camQ, e);
        mesh.scale.setScalar(THREE.MathUtils.lerp(f.fromScale, SHOW_SCALE, e));
        return true;
      }
      if (!f.dropping) {
        // Down onto the pile from wherever it is now.
        f.dropping = true;
        this.onDrop();
        f.from = mesh.position.clone();
        f.fromQ = mesh.quaternion.clone();
        f.fromScale = mesh.scale.x;
      }
      const t = Math.min(1, (now - f.dropAt) / DROP_MS);
      const e = t * t * (3 - 2 * t);
      mesh.position.lerpVectors(f.from, f.to, e);
      mesh.quaternion.slerpQuaternions(f.fromQ, f.toQ, e);
      mesh.scale.setScalar(THREE.MathUtils.lerp(f.fromScale, SCALE, e));
      return t < 1;
    });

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
