// Everyone's cards in the top view. Yours sit in a straight row at the bottom left of the screen,
// half below the edge, and rise when you hover them. The others lie face down on the table by
// their seat; a red Q's victim lifts theirs, and for the attacker they float big in the middle of
// the screen to pick one. Seat s sits at s * 90°.
import * as THREE from 'three';
import type { Card } from '../domain/cards';
import { CARD_GEOMETRY, cardMaterial, cardTexture } from './cards';
import { TABLE_HEIGHT } from './majlis';

const ROW_DIST = 0.5; // your row's distance in front of the camera
const ROW_HEIGHT = 0.25; // a card's height as a share of the screen height
const PICK_HEIGHT = 0.3; // a red Q pick: the victim's cards in the middle of the screen
const BACKS_R = 0.76; // where the other players' cards lie, from the table's centre
const BACKS_SCALE = 1.3; // a little bigger than real so they read from the top view
const BACKS_GAP = 0.072 * BACKS_SCALE;
const FAN_R = 0.2; // the fanned hand's radius, from the point the cards are held at

export interface SeatsView {
  hand: Card[];
  handSizes: number[];
}

const fract = (n: number) => n - Math.floor(n);
const ease = (from: number, to: number) => THREE.MathUtils.lerp(from, to, 0.22);

export class Seats {
  /** The other players' cards on the table (world space). */
  readonly group = new THREE.Group();
  /** Your row, riding on the camera. */
  private own = new THREE.Group();
  /** A red Q pick for you: the victim's face-down cards, big in the middle of the screen. */
  private pickRow = new THREE.Group();
  private pickShown = 0;
  private backs: THREE.Group[] = [];
  private shown = ['', '', '', ''];
  private me = 0;
  private selected: Card | null = null;
  private hovered: Card | null = null;
  /** 0..1: your row half hidden (0) or fully up to choose from (1). */
  ownUp = 0;
  /** Pushes your row off the bottom of the screen (while the menu is up). */
  ownDrop = 0;
  /** Autoplay is on: your cards turn grey. */
  grey = false;
  /** The seat whose cards are lifted for a red Q pick, or null. */
  raised: number | null = null;
  /** The lifted card under the mouse, by its index in the hand. */
  hoveredVictim: number | null = null;
  /** How many cards you pick from with a red Q (0 when you are not picking). */
  pickCount = 0;
  /** The seat to move: another player lifts their cards into a fanned hand and mulls them over. */
  thinking: number | null = null;

  constructor(private camera: THREE.PerspectiveCamera) {
    camera.add(this.own, this.pickRow);
    for (let s = 0; s < 4; s++) {
      const seat = new THREE.Group();
      seat.rotation.y = (s * Math.PI) / 2;
      const row = new THREE.Group();
      row.position.set(0, TABLE_HEIGHT + 0.002, BACKS_R);
      seat.add(row);
      this.group.add(seat);
      this.backs.push(row);
    }
  }

  /** Your seat, or -1 while watching (then every seat shows its cards on the table). */
  setSeat(seat: number): void {
    this.me = seat;
    this.backs.forEach((row, i) => (row.visible = i !== seat));
    this.shown.fill('');
  }

  /** Your cards face up in the row, everyone else's face down at their seat. */
  setCards(view: SeatsView): void {
    const mine = view.hand.join(',');
    if (this.me >= 0 && mine !== this.shown[this.me]) {
      this.shown[this.me] = mine;
      this.own.clear();
      view.hand.forEach((card) => {
        // Unlit and drawn last: always readable, never hidden by the table.
        const mesh = new THREE.Mesh(
          CARD_GEOMETRY,
          new THREE.MeshBasicMaterial({
            map: cardTexture(card),
            alphaTest: 0.5,
            depthTest: false,
            toneMapped: false,
          }),
        );
        mesh.renderOrder = 10;
        mesh.userData = { card, pop: 0 };
        this.own.add(mesh);
      });
    }
    this.backs.forEach((row, s) => {
      const n = s === this.me ? 0 : (view.handSizes[s] ?? 0);
      if (String(n) === this.shown[s] || s === this.me) return;
      this.shown[s] = String(n);
      row.clear();
      for (let i = 0; i < n; i++) {
        const mesh = new THREE.Mesh(CARD_GEOMETRY, cardMaterial('back', false));
        mesh.rotation.x = -Math.PI / 2;
        mesh.scale.setScalar(BACKS_SCALE);
        mesh.position.x = (i - (n - 1) / 2) * BACKS_GAP;
        mesh.userData = { index: i, pop: 0 };
        row.add(mesh);
      }
    });
  }

  /** Your card meshes, for clicking. Each has `userData.card`. */
  ownCards(): THREE.Object3D[] {
    return this.own.children;
  }

  /** The lifted cards of a red Q's victim, for picking. Each has `userData.index`. */
  victimCards(): THREE.Object3D[] {
    if (this.pickCount > 0) return this.pickRow.children;
    if (this.raised === null || this.raised === this.me) return [];
    return this.backs[this.raised]!.children;
  }

  /** The chosen card stays raised (or none). */
  select(card: Card | null): void {
    this.selected = card;
  }

  /** The card under the mouse rises a little more. */
  hover(card: Card | null): void {
    this.hovered = card;
  }

  /** Where a card played by `seat` leaves from, in world space. */
  reach(seat: number): THREE.Vector3 {
    const from = seat === this.me ? this.own : this.backs[seat]!;
    from.updateWorldMatrix(true, false);
    return from.getWorldPosition(new THREE.Vector3());
  }

  /** A point at the table's edge in front of `seat` (for placing things on screen). */
  seatPoint(seat: number): THREE.Vector3 {
    return this.backs[seat]!.getWorldPosition(new THREE.Vector3());
  }

  update(): void {
    // Your row: sized and placed from the camera's view so it sits in the bottom left on any screen.
    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * ROW_DIST;
    const halfW = halfH * this.camera.aspect;
    const scale = (ROW_HEIGHT * 2 * halfH) / 0.088;
    const w = 0.063 * scale;
    const h = 0.088 * scale;
    const margin = halfH * 0.05;
    const low = -halfH + h * 0.02; // half below the bottom edge
    const high = -halfH + h / 2 + margin;
    (this.own.children as THREE.Mesh[]).forEach((mesh, i) => {
      const card = mesh.userData.card as Card;
      const up = this.ownUp > 0.5 && (card === this.selected || card === this.hovered) ? 1 : 0;
      const pop = (mesh.userData.pop = ease(mesh.userData.pop as number, up));
      mesh.scale.setScalar(scale);
      mesh.position.set(
        -halfW + margin + w / 2 + i * w * 1.08,
        THREE.MathUtils.lerp(low, high, this.ownUp) + pop * h * 0.12 - this.ownDrop * h,
        -ROW_DIST,
      );
      const material = mesh.material as THREE.MeshBasicMaterial;
      material.color.setScalar(this.grey ? 0.45 : 1).lerp(new THREE.Color(1, 0.93, 0.78), pop * 0.6);
    });
    this.updatePick(halfH, halfW);
    // A red Q's victim: their cards stand up off the table; the one under the mouse rises and glows.
    // The player to move picks theirs up into a swaying fan and keeps lifting one, as if choosing.
    const now = performance.now();
    this.backs.forEach((row, s) => {
      const lift = (row.userData.lift = ease((row.userData.lift as number) ?? 0, s === this.raised ? 1 : 0));
      const thinking = s === this.thinking && s !== this.raised && s !== this.me;
      const fan = (row.userData.fan = ease((row.userData.fan as number) ?? 0, thinking ? 1 : 0));
      row.position.y = TABLE_HEIGHT + 0.002 + lift * 0.06 + fan * 0.05;
      const n = row.children.length;
      const beat = Math.floor(now / 650 + s * 7);
      const choosing = Math.floor(fract(Math.sin(beat * 12.9898) * 43758.5453) * n);
      const sway = Math.sin(now / 700 + s) * 0.05 * fan;
      const tilt = lift * 0.9 + fan * 1.05;
      for (const mesh of row.children as THREE.Mesh[]) {
        const i = mesh.userData.index as number;
        const hovered = s === this.raised && i === this.hoveredVictim;
        const pop = (mesh.userData.pop = ease(mesh.userData.pop as number, hovered ? 1 : 0));
        const mull = (mesh.userData.mull = ease(
          (mesh.userData.mull as number) ?? 0,
          thinking && i === choosing ? 1 : 0,
        ));
        // Fanned round a point below the cards, so the bottoms bunch up like a held hand.
        // Standing up means leaning back toward their owner, the printed back facing the table:
        // tilted past flat and turned half round so the card's top still points up.
        const angle = (i - (n - 1) / 2) * 0.26 * fan + sway;
        const along = (Math.cos(angle) - 1) * FAN_R + mull * 0.03; // along the card's own up
        mesh.rotation.set(-Math.PI / 2 - tilt, 0, Math.PI * Math.min(1, tilt * 4) + angle);
        mesh.position.set(
          (i - (n - 1) / 2) * BACKS_GAP * (1 - fan) + Math.sin(angle) * FAN_R,
          Math.sin(tilt) * along,
          -pop * 0.03 + Math.cos(tilt) * along,
        );
        (mesh.material as THREE.MeshStandardMaterial).emissive
          .setRGB(0.35, 0.22, 0.05)
          .multiplyScalar(pop + lift * 0.3 + mull * 0.5);
      }
    });
  }

  /** Your red Q pick: the victim's cards rise into the middle of the screen, the hovered one pops. */
  private updatePick(halfH: number, halfW: number): void {
    if (this.pickRow.children.length !== this.pickCount) {
      this.pickRow.clear();
      for (let i = 0; i < this.pickCount; i++) {
        const mesh = new THREE.Mesh(
          CARD_GEOMETRY,
          new THREE.MeshBasicMaterial({ map: cardTexture('back'), depthTest: false, toneMapped: false }),
        );
        mesh.renderOrder = 10;
        mesh.userData = { index: i, pop: 0 };
        this.pickRow.add(mesh);
      }
    }
    this.pickShown = ease(this.pickShown, this.pickCount > 0 ? 1 : 0);
    this.pickRow.visible = this.pickCount > 0;
    const scale = (PICK_HEIGHT * 2 * halfH) / 0.088;
    const w = 0.063 * scale;
    const n = this.pickRow.children.length;
    const gap = Math.min(w * 1.2, (halfW * 1.6) / Math.max(1, n));
    (this.pickRow.children as THREE.Mesh[]).forEach((mesh, i) => {
      const pop = (mesh.userData.pop = ease(mesh.userData.pop as number, i === this.hoveredVictim ? 1 : 0));
      mesh.scale.setScalar(scale * (1 + pop * 0.08));
      mesh.position.set(
        (i - (n - 1) / 2) * gap,
        (this.pickShown - 1) * halfH + pop * halfH * 0.06,
        -ROW_DIST,
      );
      (mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.85 + pop * 0.15);
    });
  }
}
