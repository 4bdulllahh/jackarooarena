// The pile of played cards in the board's card well. A played card flies from the player's hand,
// turns face up and lands flat at a slight random angle on top of the pile.
import * as THREE from 'three';
import type { Card } from '../domain/cards';
import { CARD_MS } from '../domain/timing';
import { BOARD_RADIUS, BOARD_TOP, WELL } from './board';
import { CARD_GEOMETRY, cardTexture } from './players';

const KEEP = 24; // older cards underneath are dropped; nobody sees them
const SCALE = 1.25; // table cards are a bit bigger than the ones held near the camera

interface Flight {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  fromQ: THREE.Quaternion;
  toQ: THREE.Quaternion;
  start: number;
}

export class Pile {
  readonly group = new THREE.Group();
  private flights: Flight[] = [];
  private count = 0;

  /** Throw `card` from world position `from` onto the pile. */
  throw(card: Card, from: THREE.Vector3, now = performance.now()): void {
    const mesh = new THREE.Mesh(
      CARD_GEOMETRY,
      new THREE.MeshStandardMaterial({ map: cardTexture(card), roughness: 0.8 }),
    );
    mesh.scale.setScalar(SCALE);
    const spread = WELL * BOARD_RADIUS * 0.25;
    const to = new THREE.Vector3(
      (Math.random() - 0.5) * spread,
      BOARD_TOP - 0.0055 + this.count++ * 0.0003, // a whole deck stacks about 1.5 cm high
      (Math.random() - 0.5) * spread,
    );
    const flat = new THREE.Euler(-Math.PI / 2, 0, (Math.random() - 0.5) * 0.9);
    const fromQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.4, 0, 0));
    mesh.position.copy(from);
    mesh.quaternion.copy(fromQ);
    this.group.add(mesh);
    this.flights.push({
      mesh,
      from: from.clone(),
      to,
      fromQ,
      toQ: new THREE.Quaternion().setFromEuler(flat),
      start: now,
    });
    while (this.group.children.length > KEEP) this.group.remove(this.group.children[0]!);
  }

  /** Empty the well (a new shuffle). */
  clear(): void {
    this.group.clear();
    this.flights = [];
    this.count = 0;
  }

  update(now: number): void {
    this.flights = this.flights.filter((f) => {
      const t = Math.min(1, Math.max(0, (now - f.start) / CARD_MS));
      const e = 1 - (1 - t) ** 3; // fast out of the hand, gentle landing
      f.mesh.position.lerpVectors(f.from, f.to, e);
      f.mesh.position.y += Math.sin(t * Math.PI) * 0.08;
      f.mesh.quaternion.slerpQuaternions(f.fromQ, f.toQ, e);
      return t < 1;
    });
  }
}
