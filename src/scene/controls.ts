// Playing with the mouse in 3D. Hover a card and it pops out of the hand; click it. A card with
// one possible play is played at once. A card that can do different things (a red 10: Move or
// Burn) shows those as pills at the bottom centre. Choosing a move turns the camera top-down:
// the marbles that can go glow, click one, rings show where it can land, click a ring (or the same
// marble again, when it has one place to go) to play. Hovering a card says what it does.
// After the move the camera goes back to your seat. Number keys pick a card, Esc cancels.
import * as THREE from 'three';
import { BASE, HOME, type Player, marblesOf, ownerOf, partnerOf } from '../domain/board';
import { type Card, rankOf } from '../domain/cards';
import type { Play } from '../domain/game';
import { exitMarble, fiveEntersHome, kingMove, moveMarble } from '../domain/move';
import { cardHelp } from '../lobby/rules';
import { BOARD_TOP, type Board, PLAYER_COLORS, holeWorld, route } from './board';
import type { Seats } from './seats';

/** Every marble's position after a play (null for plays that move no marble). */
export function afterPlay(marbles: readonly number[], me: Player, play: Play): number[] | null {
  const own = marblesOf(me).every((m) => marbles[m]! >= HOME) ? partnerOf(me) : me;
  switch (play.kind) {
    case 'move':
      return moveMarble(
        marbles,
        play.marble,
        play.steps,
        rankOf(play.card) === 5 ? fiveEntersHome(me, play.marble) : true,
      );
    case 'king':
      return kingMove(marbles, play.marble);
    case 'split': {
      const half = moveMarble(marbles, play.a.marble, play.a.steps);
      return half && moveMarble(half, play.b.marble, play.b.steps);
    }
    case 'swap': {
      const swapped = [...marbles];
      [swapped[play.marble], swapped[play.target]] = [marbles[play.target]!, marbles[play.marble]!];
      return swapped;
    }
    case 'exit':
      return exitMarble(marbles, own);
    default:
      return null;
  }
}

/** Marbles a play sends back to base (the red X in the preview). */
export const killedBy = (before: readonly number[], after: readonly number[] | null): number[] =>
  after ? before.flatMap((pos, m) => (pos !== BASE && after[m] === BASE ? [m] : [])) : [];

/** A red X with a white outline, drawn once, laid over a marble that would be killed. */
function crossTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  for (const [color, width] of [
    ['#ffffff', 18],
    ['#e02f2f', 9],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(14, 14);
    g.lineTo(50, 50);
    g.moveTo(50, 14);
    g.lineTo(14, 50);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The marble a play mainly moves, and where it ends up. Null for plays without a marble. */
export function landing(
  marbles: readonly number[],
  me: Player,
  play: Play,
): { marble: number; pos: number } | null {
  const own = marblesOf(me).every((m) => marbles[m]! >= HOME) ? partnerOf(me) : me;
  const after = (result: number[] | null, marble: number) =>
    result ? { marble, pos: result[marble]! } : null;
  switch (play.kind) {
    case 'move': {
      const intoHome = rankOf(play.card) === 5 ? fiveEntersHome(me, play.marble) : true;
      return after(moveMarble(marbles, play.marble, play.steps, intoHome), play.marble);
    }
    case 'king':
      return after(kingMove(marbles, play.marble), play.marble);
    case 'split':
      return after(moveMarble(marbles, play.a.marble, play.a.steps), play.a.marble);
    case 'swap':
      return { marble: play.marble, pos: marbles[play.target]! };
    case 'exit': {
      const marble = marblesOf(own).find((m) => marbles[m] === BASE);
      return marble === undefined ? null : after(exitMarble(marbles, own), marble);
    }
    default:
      return null;
  }
}

/** The pill label for each kind of play (a red 10 offers Move and Burn). */
const LABEL: Record<Play['kind'], string> = {
  exit: 'Bring out',
  move: 'Move',
  king: 'Move',
  split: 'Move',
  swap: 'Swap',
  burnNext: 'Burn',
  pickNext: 'Pick a card',
  burn: 'Burn',
  burnAll: 'Burn all',
  pickBurn: 'Burn',
};

/** A card's plays grouped by what they do, in the order they first appear. */
export function optionGroups(plays: readonly Play[]): Map<string, Play[]> {
  const groups = new Map<string, Play[]>();
  for (const p of plays) groups.set(LABEL[p.kind], [...(groups.get(LABEL[p.kind]) ?? []), p]);
  return groups;
}

/** Where the second marble of a 7 split lands. */
export function splitLanding(marbles: readonly number[], play: Play): { marble: number; pos: number } | null {
  if (play.kind !== 'split') return null;
  const half = moveMarble(marbles, play.a.marble, play.a.steps);
  const after = half && moveMarble(half, play.b.marble, play.b.steps);
  return after ? { marble: play.b.marble, pos: after[play.b.marble]! } : null;
}

export class Controls {
  private plays: Play[] = [];
  private marbles: number[] = [];
  private me: Player = 0;
  private card: Card | null = null;
  /** The plays still in the running once a pill is chosen (narrowed to a 7's first half later). */
  private open: Play[] = [];
  private secondHalf = false; // a 7 split: picking the second marble
  private marble: number | null = null;
  /** The marble you clicked to see its path: clicking it again moves it. */
  private clicked: number | null = null;
  private rings = new THREE.Group();
  private raycaster = new THREE.Raycaster();
  // A filled disc, not a thin ring, so a click anywhere on the hole hits it.
  private ringGeometry = new THREE.CircleGeometry(0.026, 12);
  private ringMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0, // only there to be clicked; the white landing ring is what you see
    depthWrite: false,
  });
  // The path preview: a ring in your colour on every hole the marble passes, a white ring where
  // it lands, a red X on every marble it would kill.
  private preview = new THREE.Group();
  private pathGeometry = new THREE.RingGeometry(0.021, 0.028, 28).rotateX(-Math.PI / 2);
  private landGeometry = new THREE.RingGeometry(0.019, 0.03, 28).rotateX(-Math.PI / 2);
  private pathMaterials = PLAYER_COLORS.map(
    (color) => new THREE.MeshBasicMaterial({ color, depthWrite: false }),
  );
  private landMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', depthWrite: false });
  private crossGeometry = new THREE.PlaneGeometry(0.042, 0.042).rotateX(-Math.PI / 2);
  private crossMaterial = new THREE.MeshBasicMaterial({
    map: crossTexture(),
    transparent: true,
    depthTest: false,
  });
  private shown: THREE.Object3D | null | undefined = undefined;

  constructor(
    private camera: THREE.Camera,
    private canvas: HTMLCanvasElement,
    private board: Board,
    private players: Seats,
    private pills: HTMLElement,
    private tip: HTMLElement,
    private send: (play: Play) => void,
  ) {
    board.group.add(this.rings, this.preview);
    canvas.addEventListener('click', (e) => this.click(e));
    canvas.addEventListener('pointermove', (e) => this.hover(e));
    // The open hand closes into a fist while you press on something you can pick up.
    canvas.addEventListener('pointerdown', () => {
      if (canvas.dataset.cursor === 'hand') canvas.dataset.cursor = 'fist';
    });
    addEventListener('pointerup', () => {
      if (canvas.dataset.cursor === 'fist') canvas.dataset.cursor = 'hand';
    });
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const n = Number(e.key);
      const hand = [...new Set(this.plays.map((p) => ('card' in p ? p.card : null)))].filter(
        (c) => c !== null,
      );
      if (this.picking && n >= 1) this.pick(n - 1);
      else if (n >= 1 && n <= hand.length && !this.board.moving) this.pickCard(hand[n - 1]!);
      if (e.key === 'Escape') this.reset();
    });
  }

  /** New state from the server (or the demo): positions, your seat and your legal plays. */
  setState(marbles: number[], me: Player, plays: Play[]): void {
    this.marbles = marbles;
    this.me = me;
    this.plays = plays;
    this.reset();
  }

  private reset(): void {
    this.card = null;
    this.open = [];
    this.secondHalf = false;
    this.marble = null;
    this.clicked = null;
    this.players.select(null);
    this.render();
  }

  /** A card is chosen (its pills are showing, or you are picking its marble). */
  get picked(): boolean {
    return this.card !== null;
  }

  private play(play: Play): void {
    if (!this.board.moving) this.send(play);
  }

  private pickCard(card: Card): void {
    if (this.card === card) return this.reset();
    const plays = this.plays.filter((p) => 'card' in p && p.card === card);
    if (plays.length === 1) return this.play(plays[0]!);
    this.card = card;
    this.players.select(card);
    this.open = [];
    if (optionGroups(plays).size === 1) return this.choose(plays);
    this.render();
  }

  /** A pill (or a card's only kind of play) was chosen: play it, or go pick a marble on the board. */
  private choose(plays: Play[]): void {
    if (plays.length === 1) return this.play(plays[0]!);
    this.open = plays;
    this.secondHalf = false;
    this.marble = this.onlyMarble();
    this.render();
  }

  private onlyMarble(): number | null {
    const movable = new Set(this.open.map((p) => this.landingOf(p)?.marble));
    return movable.size === 1 ? ([...movable][0] ?? null) : null;
  }

  private landingOf(play: Play) {
    return this.secondHalf ? splitLanding(this.marbles, play) : landing(this.marbles, this.me, play);
  }

  /** A red Q: you pick one of the next player's raised face-down cards. */
  private get picking(): boolean {
    return this.plays.length > 0 && this.plays.every((p) => p.kind === 'pickBurn');
  }

  private pick(index: number): void {
    const play = this.plays.find((p) => p.kind === 'pickBurn' && p.index === index);
    if (play) this.play(play);
  }

  private victimUnder(): number | undefined {
    const hit = this.raycaster.intersectObjects(this.players.victimCards(), false)[0];
    return hit?.object.userData.index as number | undefined;
  }

  /** The pills: a card's different options, or Burn all when a fresh hand has nothing to play. */
  private pillGroups(): Map<string, Play[]> {
    const all = this.plays.filter((p) => p.kind === 'burnAll');
    const hand = this.plays.filter((p) => p.kind === 'burn').length;
    if (this.card === null)
      return all.length ? new Map([[`Nothing fits: burn all ${hand} cards`, all]]) : new Map();
    if (this.open.length > 0) return new Map();
    return optionGroups(this.plays.filter((p) => 'card' in p && p.card === this.card));
  }

  private render(): void {
    const movable = new Set<number>();
    for (const p of this.open) {
      const land = this.landingOf(p);
      if (land) movable.add(land.marble);
    }
    this.board.highlight(this.marble === null ? movable : [this.marble]);

    this.rings.clear();
    if (this.marble !== null) {
      const byHole = new Map<number, Play[]>();
      for (const p of this.open) {
        const land = this.landingOf(p);
        if (land?.marble === this.marble) byHole.set(land.pos, [...(byHole.get(land.pos) ?? []), p]);
      }
      for (const [pos, options] of byHole) {
        const ring = new THREE.Mesh(this.ringGeometry, this.ringMaterial);
        ring.rotation.x = -Math.PI / 2;
        ring.position.copy(holeWorld(pos, this.marble));
        ring.renderOrder = 1;
        ring.userData.plays = options;
        this.rings.add(ring);
      }
    }

    this.shown = undefined;
    this.showPath(null);

    const groups = this.pillGroups();
    this.pills.hidden = groups.size === 0;
    this.pills.replaceChildren(
      ...[...groups].map(([label, plays]) => {
        const button = document.createElement('button');
        button.textContent = label;
        button.onclick = () => this.choose(plays);
        return button;
      }),
    );
  }

  private aim(event: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(pointer, this.camera);
  }

  private canPick(marble: unknown): boolean {
    return typeof marble === 'number' && this.open.some((p) => this.landingOf(p)?.marble === marble);
  }

  /** Pop out the card under the mouse when it can be played; an open hand cursor over anything clickable. */
  private hover(event: MouseEvent): void {
    this.aim(event);
    const card = this.raycaster.intersectObjects(this.players.ownCards(), false)[0]?.object.userData.card as
      Card | undefined;
    const playable =
      card !== undefined && !this.board.moving && this.plays.some((p) => 'card' in p && p.card === card);
    const target = this.raycaster
      .intersectObjects([...this.rings.children, ...this.board.marbleMeshes()], false)
      .some((h) => h.object.userData.plays || this.canPick(h.object.userData.marble));
    const victim = this.picking ? this.victimUnder() : undefined;
    this.players.hover(playable ? card : null);
    this.tip.hidden = card === undefined || this.players.ownUp < 0.5;
    if (card !== undefined) {
      this.tip.textContent = cardHelp(card);
      const half = this.tip.offsetWidth / 2 + 8;
      this.tip.style.left = `${Math.min(innerWidth - half, Math.max(half, event.clientX))}px`;
      this.tip.style.top = `${event.clientY}px`;
    }
    this.players.hoveredVictim = victim ?? null;
    if (this.canvas.dataset.cursor !== 'fist')
      this.canvas.dataset.cursor = playable || target || victim !== undefined ? 'hand' : '';
    this.showPath(this.targetUnder() ?? null);
  }

  /** The destination under the mouse: its ring, or a marble sitting on it. */
  private targetUnder(): THREE.Object3D | undefined {
    const hits = this.raycaster.intersectObjects(
      [...this.rings.children, ...this.board.marbleMeshes()],
      false,
    );
    const onTarget = (o: THREE.Object3D) =>
      this.rings.children.find(
        (r) => r.position.distanceTo(o.position) < 0.01 && o.userData.marble !== this.marble,
      );
    const first = hits[0]?.object;
    return hits.find((h) => h.object.userData.plays)?.object ?? (first && onTarget(first));
  }

  /** Show the path to one destination (the hovered one, or the only one), white rings on all of them. */
  private showPath(ring: THREE.Object3D | null): void {
    const target = ring ?? (this.rings.children.length === 1 ? this.rings.children[0]! : null);
    if (target === this.shown) return;
    this.shown = target;
    this.preview.clear();
    const lift = (v: THREE.Vector3) => v.setY(BOARD_TOP + 0.0015);
    for (const r of this.rings.children) {
      const land = new THREE.Mesh(this.landGeometry, this.landMaterial);
      land.position.copy(lift(r.position.clone()));
      this.preview.add(land);
    }
    const play = (target?.userData.plays as Play[] | undefined)?.[0];
    const land = play && this.landingOf(play);
    if (!play || !land) return;
    // The first half of a 7 only moves the first marble; the rest waits for the second marble.
    const after =
      play.kind === 'split' && !this.secondHalf
        ? moveMarble(this.marbles, play.a.marble, play.a.steps)
        : afterPlay(this.marbles, this.me, play);
    const steps =
      play.kind === 'swap' ? null : route(this.marbles[land.marble]!, land.pos, ownerOf(land.marble));
    for (const pos of steps?.slice(0, -1) ?? []) {
      const step = new THREE.Mesh(this.pathGeometry, this.pathMaterials[this.me]);
      step.position.copy(lift(holeWorld(pos, land.marble)));
      this.preview.add(step);
    }
    for (const m of killedBy(this.marbles, after)) {
      const cross = new THREE.Mesh(this.crossGeometry, this.crossMaterial);
      cross.position.copy(holeWorld(this.marbles[m]!, m)).setY(BOARD_TOP + 0.03);
      cross.renderOrder = 3;
      this.preview.add(cross);
    }
  }

  private click(event: MouseEvent): void {
    if (this.plays.length === 0 || this.board.moving) return; // wait for the last move to finish
    this.aim(event);
    if (this.picking) {
      const index = this.victimUnder();
      if (index !== undefined) this.pick(index);
      return;
    }
    // A glowing target wins over a marble sitting on it (that's how you click a kill).
    const hits = this.raycaster.intersectObjects(
      [...this.players.ownCards(), ...this.rings.children, ...this.board.marbleMeshes()],
      false,
    );
    // Clicking a marble that sits on a target counts as clicking the target (red J swaps, kills).
    const hit = this.targetUnder() ?? hits[0]?.object;
    if (!hit) return;
    if (hit.userData.card !== undefined) return this.pickCard(hit.userData.card as Card);
    if (hit.userData.plays) {
      const options = hit.userData.plays as Play[];
      if (options.length === 1) return this.play(options[0]!);
      // A 7: the first marble's spot is chosen, now the second marble and where it goes.
      this.open = options;
      this.secondHalf = true;
      this.clicked = null;
      this.marble = this.onlyMarble();
      return this.render();
    }
    const marble = hit.userData.marble as number | undefined;
    // The second click on a marble moves it, when it has only one place to go.
    const only = this.rings.children.length === 1 ? (this.rings.children[0]!.userData.plays as Play[]) : null;
    if (marble !== undefined && marble === this.clicked && marble === this.marble && only?.length === 1)
      return this.play(only[0]!);
    if (this.canPick(marble)) {
      this.marble = this.clicked = marble!;
      this.render();
    }
  }
}
