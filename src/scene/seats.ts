// Everyone's cards in the top view. Yours sit in a straight row at the bottom left of the screen,
// half below the edge, and rise when you hover them. The others lie face down on the table by
// their seat; a red Q's victim lifts theirs, and for the attacker they float big in the middle of
// the screen to pick one. Seat s sits at s * 90°.
import * as THREE from 'three';
import type { Card } from '../domain/cards';
import { DEAL_MS, dealAt } from '../domain/timing';
import { CARD_GEOMETRY, cardMaterial, cardTexture } from './cards';
import { BOARD_RADIUS, BOARD_TOP } from './board';
import { TABLE_HEIGHT, TABLE_RADIUS } from './majlis';

const ROW_DIST = 0.5; // your row's distance in front of the camera
const ROW_HEIGHT = 0.25; // a card's height as a share of the screen height
const PICK_HEIGHT = 0.3; // a red Q pick: the victim's cards in the middle of the screen
const BACKS_R = 0.785; // where the other players' cards lie, from the table's centre
const BACKS_SCALE = 1.65; // bigger than real so they read from the top view
const BACKS_GAP = 0.072 * BACKS_SCALE;
const corner = new THREE.Vector3();
const turned = new THREE.Quaternion();
/** Card corners and edge midpoints, as fractions of half its width and height. */
const RIM = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => [x, y] as const)).filter(([x, y]) => x || y);

/**
 * How far a card back (in its seat's row, the row's origin at height `rowY`) must rise so that no
 * corner or edge dips into the board, its lip or the table under it.
 */
function clearance(mesh: THREE.Mesh, rowY: number): number {
  turned.setFromEuler(mesh.rotation);
  let need = 0;
  for (const [x, y] of RIM) {
    corner
      .set(x * 0.0315, y * 0.044, 0)
      .multiplyScalar(mesh.scale.x)
      .applyQuaternion(turned)
      .add(mesh.position);
    const r = Math.hypot(corner.x, BACKS_R + corner.z);
    const floor = r < BOARD_RADIUS + 0.01 ? BOARD_TOP : r < TABLE_RADIUS + 0.005 ? TABLE_HEIGHT : -1;
    need = Math.max(need, floor + 0.003 - (rowY + corner.y));
  }
  return need;
}

const FAN_R = 0.26; // the fanned hand's radius, from the point the cards are held at
const FAN_STEP = 0.004; // each fanned card sits this far in front of the last, so none clip
const normal = new THREE.Vector3();

/** Where and how a played card starts its flight to the middle (world space). */
export interface CardStart {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: number;
  faceDown: boolean;
}
const FACE_DOWN = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI));

export interface SeatsView {
  hand: Card[];
  handSizes: number[];
}

const fract = (n: number) => n - Math.floor(n);
/** 0..1 with a small overshoot and settle: a card arriving fast and braking into its place. */
const settle = (t: number) => (t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2);
/** How far along its deal flight a card is (1 once it has landed, or if it was never dealt). */
const dealt = (mesh: THREE.Object3D, now: number) =>
  Math.min(1, Math.max(0, (now - ((mesh.userData.born as number) ?? 0)) / DEAL_MS));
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
  /** False while someone else moves: your cards rest dimmed and brighten when your turn comes. */
  myTurn = false;
  /** On your turn: the cards that can move something (the rest turn grey), or null for all. */
  playable: Card[] | null = null;
  /** The seat whose cards are lifted for a red Q pick, or null. */
  raised: number | null = null;
  /** The lifted card under the mouse, by its index in the hand. */
  hoveredVictim: number | null = null;
  /** How many cards you pick from with a red Q (0 when you are not picking). */
  pickCount = 0;
  /** Your cards come to the middle of the screen: to burn one (red 10), or as a red Q's victim. */
  middle: 'burn' | 'victim' | null = null;
  /** As the victim: the card the attacker is hovering, by its index in your hand. */
  middleHover: number | null = null;
  private middleShown = 0;
  /** Your card being dragged: where the pointer is (-1..1 across the screen), and whether it is over the well. */
  drag: { card: Card; x: number; y: number; over: boolean } | null = null;
  /** Your cards that just left the row, where they were (a thrown card starts there). */
  private leftAt = new Map<Card, CardStart>();
  /** A card is dealt (`ms` from now): for its sound. */
  onDeal: (ms: number) => void = () => {};
  /** The seat to move: another player lifts their cards into a fanned hand and mulls them over. */
  thinking: number | null = null;

  constructor(private camera: THREE.PerspectiveCamera) {
    camera.add(this.own, this.pickRow);
    for (let s = 0; s < 4; s++) {
      const seat = new THREE.Group();
      seat.rotation.y = (s * Math.PI) / 2;
      const row = new THREE.Group();
      row.position.set(0, TABLE_HEIGHT + 0.004, BACKS_R);
      seat.add(row);
      this.group.add(seat);
      this.backs.push(row);
    }
  }

  /** Your seat, or -1 while watching (then every seat shows its cards on the table). */
  setSeat(seat: number): void {
    // Every online update re-sends the lobby: what is shown stays unless the seat really changed.
    if (seat !== this.me) this.shown.fill('');
    this.me = seat;
    this.backs.forEach((row, i) => (row.visible = i !== seat));
  }

  /**
   * Your cards face up in the row, everyone else's face down at their seat. New cards are dealt
   * one player at a time, starting with `first`. Returns when the last one lands (ms, page clock).
   */
  setCards(view: SeatsView, first = 0): number {
    const mine = view.hand.join(',');
    const now = performance.now();
    const perHand = Math.max(...view.handSizes, view.hand.length);
    const order = (s: number) => (s - first + 4) % 4;
    let landed = now;
    const deal = (s: number, i: number) => {
      const born = now + dealAt(order(s), i, perHand);
      this.onDeal(born - now);
      landed = Math.max(landed, born + DEAL_MS);
      return born;
    };
    if (this.me >= 0 && mine !== this.shown[this.me]) {
      // Cards you already held keep their place; new ones fly in from the deck one by one.
      const before = new Map(this.own.children.map((m) => [m.userData.card as Card, m.userData]));
      let fresh = 0;
      this.shown[this.me] = mine;
      this.leftAt.clear();
      for (const mesh of this.own.children)
        if (!view.hand.includes(mesh.userData.card as Card))
          this.leftAt.set(mesh.userData.card as Card, {
            pos: mesh.getWorldPosition(new THREE.Vector3()),
            quat: mesh.getWorldQuaternion(new THREE.Quaternion()),
            scale: mesh.getWorldScale(new THREE.Vector3()).x,
            faceDown: false,
          });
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
        const old = before.get(card);
        mesh.userData = old ?? { card, pop: 0, born: deal(this.me, fresh++), x: null };
        this.own.add(mesh);
      });
    }
    this.backs.forEach((row, s) => {
      const n = s === this.me ? 0 : (view.handSizes[s] ?? 0);
      if (String(n) === this.shown[s] || s === this.me) return;
      const had = row.children.length;
      this.shown[s] = String(n);
      row.clear();
      for (let i = 0; i < n; i++) {
        const mesh = new THREE.Mesh(CARD_GEOMETRY, cardMaterial('back', false));
        mesh.rotation.x = -Math.PI / 2;
        mesh.scale.setScalar(BACKS_SCALE);
        mesh.position.x = (i - (n - 1) / 2) * BACKS_GAP;
        // A deal adds cards: the new ones fly in after the others, one by one.
        mesh.userData = { index: i, pop: 0, born: i < had ? 0 : deal(s, i - had) };
        row.add(mesh);
      }
    });
    return landed;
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

  /** You threw `card`: it leaves your row now (the pile takes it from where it was). */
  playOut(card: Card): CardStart | null {
    const mesh = this.own.children.find((m) => m.userData.card === card);
    if (!mesh) return null;
    const start = {
      pos: mesh.getWorldPosition(new THREE.Vector3()),
      quat: mesh.getWorldQuaternion(new THREE.Quaternion()),
      scale: mesh.getWorldScale(new THREE.Vector3()).x,
      faceDown: false,
    };
    this.own.remove(mesh);
    this.shown[this.me] = this.own.children.map((m) => m.userData.card as Card).join(',');
    return start;
  }

  /** Every card that just left your hand, where it sat (a Burn all throws them all at once). */
  leftCards(): [Card, CardStart][] {
    return [...this.leftAt];
  }

  /** Where a card played by `seat` leaves from: your card where it sat in your row, else that seat's cards. */
  reach(seat: number, card: Card): CardStart {
    const left = seat === this.me ? this.leftAt.get(card) : undefined;
    if (left) return left;
    const row = seat === this.me ? this.own : this.backs[seat]!;
    const quat = row.getWorldQuaternion(new THREE.Quaternion());
    // Lying face down on the table, the way that seat's cards lie.
    quat.multiply(FACE_DOWN);
    return { pos: row.getWorldPosition(new THREE.Vector3()), quat, scale: BACKS_SCALE, faceDown: true };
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
    const now = performance.now();
    const hoveredAt = this.own.children.findIndex((m) => m.userData.card === this.hovered);
    const mid = (this.middleShown = ease(this.middleShown, this.middle ? 1 : 0));
    const midScale = (PICK_HEIGHT * 2 * halfH) / 0.088;
    const midGap = Math.min(0.063 * midScale * 1.15, (halfW * 1.6) / Math.max(1, this.own.children.length));
    const midTarget = this.middle === 'victim' ? this.middleHover : hoveredAt;
    (this.own.children as THREE.Mesh[]).forEach((mesh, i) => {
      const card = mesh.userData.card as Card;
      const up = this.ownUp > 0.5 && (card === this.selected || card === this.hovered) ? 1 : 0;
      const pop = (mesh.userData.pop = ease(mesh.userData.pop as number, up));
      // Cards slide along when one leaves the row; a dealt card flies in from the middle, spinning,
      // and brakes into place.
      const slot = -halfW + margin + w / 2 + i * w * 1.08;
      const x = (mesh.userData.x = mesh.userData.x === null ? slot : ease(mesh.userData.x as number, slot));
      const t = dealt(mesh, now);
      const e = settle(t);
      const y = THREE.MathUtils.lerp(low, high, this.ownUp) + pop * h * 0.12 - this.ownDrop * h;
      mesh.visible = now >= (mesh.userData.born as number);
      // Held up, the row breathes; the hovered card grows, leans and nudges its neighbours aside.
      const near = hoveredAt < 0 || i === hoveredAt ? 0 : Math.sign(i - hoveredAt) / Math.abs(i - hoveredAt);
      const bob = Math.sin(now / 520 + i * 1.3) * h * 0.012 * this.ownUp;
      mesh.scale.setScalar(scale * (0.55 + 0.45 * e) * (1 + pop * 0.07));
      mesh.position.set(
        THREE.MathUtils.lerp(0, x + near * w * 0.07 * this.ownUp, e),
        THREE.MathUtils.lerp(halfH * 0.15, y + bob, e) + Math.sin(t * Math.PI) * h * 0.25,
        -ROW_DIST + pop * 0.001,
      );
      mesh.rotation.z = (1 - e) * 2.2 - pop * 0.06 + Math.sin(now / 700 + i) * 0.012 * this.ownUp;
      // Held in your fist: it follows the pointer, leaning the way it moves, and glows over the well.
      const held = this.drag?.card === card ? this.drag : null;
      const dx = held ? held.x * halfW - mesh.position.x : 0;
      const dy = held ? held.y * halfH - mesh.position.y : 0;
      const ox = (mesh.userData.ox = THREE.MathUtils.lerp(
        (mesh.userData.ox as number) ?? 0,
        dx,
        held ? 0.5 : 0.2,
      ));
      const oy = (mesh.userData.oy = THREE.MathUtils.lerp(
        (mesh.userData.oy as number) ?? 0,
        dy,
        held ? 0.5 : 0.2,
      ));
      const lean = (mesh.userData.lean = THREE.MathUtils.lerp(
        (mesh.userData.lean as number) ?? 0,
        held ? (dx - ox) * -40 : 0,
        0.3,
      ));
      mesh.position.x += ox;
      mesh.position.y += oy;
      mesh.rotation.z += THREE.MathUtils.clamp(lean, -0.5, 0.5);
      if (held) mesh.scale.multiplyScalar(held.over ? 1.18 : 1.08);
      // In the middle of the screen, big. As a red Q's victim, the card the attacker hovers jumps
      // up and shakes, teasing you; to burn, the one under your mouse rises.
      const lift = (mesh.userData.lift = ease((mesh.userData.lift as number) ?? 0, i === midTarget ? 1 : 0));
      if (mid > 0.001) {
        const n = this.own.children.length;
        const lerp = THREE.MathUtils.lerp;
        mesh.position.x = lerp(mesh.position.x, (i - (n - 1) / 2) * midGap, mid);
        mesh.position.y = lerp(mesh.position.y, -halfH * 0.05 + lift * halfH * 0.12, mid);
        mesh.scale.setScalar(lerp(mesh.scale.x, midScale * (1 + lift * 0.1), mid));
        const shake = this.middle === 'victim' ? Math.sin(now / 45) * 0.06 * lift : 0;
        mesh.rotation.z = lerp(mesh.rotation.z, shake, mid);
      }
      const material = mesh.material as THREE.MeshBasicMaterial;
      const off = this.grey || (this.playable && !this.playable.includes(card));
      const bright = this.middle ? 1 : off ? 0.22 : this.myTurn ? 1 : 0.5;
      mesh.userData.bright = THREE.MathUtils.lerp(mesh.userData.bright ?? bright, bright, 0.12); // eases in and out
      material.color
        .setScalar(mesh.userData.bright as number)
        .lerp(new THREE.Color(1, 0.93, 0.78), Math.max(pop * 0.6, held?.over ? 0.9 : 0, lift * mid * 0.8));
    });
    this.updatePick(halfH, halfW);
    // A red Q's victim: their cards stand up off the table; the one under the mouse rises and glows.
    // The player to move picks theirs up into a swaying fan and keeps lifting one, as if choosing.
    this.backs.forEach((row, s) => {
      const lift = (row.userData.lift = ease((row.userData.lift as number) ?? 0, s === this.raised ? 1 : 0));
      const thinking = s === this.thinking && s !== this.raised && s !== this.me;
      const fan = (row.userData.fan = ease((row.userData.fan as number) ?? 0, thinking ? 1 : 0));
      row.position.y = TABLE_HEIGHT + 0.004 + lift * 0.06 + fan * 0.09; // the fan floats: whose turn it is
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
        const angle = (i - (n - 1) / 2) * 0.24 * fan + sway;
        const along = (Math.cos(angle) - 1) * FAN_R + mull * 0.03; // along the card's own up
        mesh.rotation.set(-Math.PI / 2 - tilt, 0, Math.PI * Math.min(1, tilt * 4) + angle);
        mesh.position.set(
          (i - (n - 1) / 2) * BACKS_GAP * (1 - fan) + Math.sin(angle) * FAN_R,
          Math.sin(tilt) * along,
          -pop * 0.03 + Math.cos(tilt) * along,
        );
        // Stacked like a held hand: each card a hair in front of the one before it.
        mesh.position.addScaledVector(
          normal.set(0, 0, 1).applyEuler(mesh.rotation),
          (i - (n - 1) / 2) * FAN_STEP * fan,
        );
        // Being dealt: flying in from the middle of the table in an arc, then braking into place.
        const t = dealt(mesh, now);
        const away = 1 - settle(t);
        mesh.visible = now >= (mesh.userData.born as number);
        mesh.position.x *= 1 - away;
        mesh.position.z -= BACKS_R * away;
        mesh.position.y += Math.sin(t * Math.PI) * 0.12;
        mesh.rotation.z += away * 2.5;
        // Never through anything: lift the card until its lowest point clears what is under it.
        mesh.position.y += clearance(mesh, row.position.y);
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
