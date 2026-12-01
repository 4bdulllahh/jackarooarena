// Playing with the mouse in 3D. Hover a card and it pops out of the hand; click it. A card with
// one possible play is played at once. A card that can do different things (a red 10: Move or
// Burn) shows those as pills at the bottom centre. Choosing a move turns the camera top-down:
// the marbles that can go glow, click one, rings show where it can land, click a ring to play.
// After the move the camera goes back to your seat. Number keys pick a card, Esc cancels.
import * as THREE from 'three';
import { BASE, HOME, type Player, marblesOf, partnerOf } from '../domain/board';
import { type Card, rankOf } from '../domain/cards';
import type { Play } from '../domain/game';
import { exitMarble, fiveEntersHome, kingMove, moveMarble } from '../domain/move';
import { type Board, holeWorld } from './board';
import type { Players } from './players';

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
  private rings = new THREE.Group();
  private raycaster = new THREE.Raycaster();
  // A filled disc, not a thin ring, so a click anywhere on the hole hits it.
  private ringGeometry = new THREE.CircleGeometry(0.026, 12);
  private ringMaterial = new THREE.MeshBasicMaterial({
    color: '#ffe08a',
    transparent: true,
    opacity: 0.6,
    depthTest: false,
  });
  /** True while you pick a marble on the board (main turns the camera top-down). */
  onChoosing: (choosing: boolean) => void = () => {};

  constructor(
    private camera: THREE.Camera,
    private canvas: HTMLCanvasElement,
    private board: Board,
    private players: Players,
    private pills: HTMLElement,
    private send: (play: Play) => void,
  ) {
    board.group.add(this.rings);
    canvas.addEventListener('click', (e) => this.click(e));
    canvas.addEventListener('pointermove', (e) => this.hover(e));
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const n = Number(e.key);
      const hand = [...new Set(this.plays.map((p) => ('card' in p ? p.card : null)))].filter(
        (c) => c !== null,
      );
      if (n >= 1 && n <= hand.length && !this.board.moving) this.pickCard(hand[n - 1]!);
      if (e.key === 'Escape') this.reset();
    });
  }

  /** New state from the server (or the demo): positions, your seat and your legal plays. */
  setState(marbles: number[], me: Player, plays: Play[]): void {
    this.marbles = marbles;
    this.me = me;
    this.plays = plays;
    this.reset(false); // after a play main waits for the marbles before turning the camera back
  }

  private reset(toSeat = true): void {
    this.card = null;
    this.open = [];
    this.secondHalf = false;
    this.marble = null;
    this.players.select(null);
    if (toSeat) this.onChoosing(false);
    this.render();
  }

  /** True from choosing a move until the play is sent and the server answers. */
  get choosing(): boolean {
    return this.open.length > 0;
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
    this.onChoosing(false);
    this.render();
  }

  /** A pill (or a card's only kind of play) was chosen: play it, or go pick a marble on the board. */
  private choose(plays: Play[]): void {
    if (plays.length === 1) return this.play(plays[0]!);
    this.open = plays;
    this.secondHalf = false;
    this.marble = this.onlyMarble();
    this.onChoosing(true);
    this.render();
  }

  private onlyMarble(): number | null {
    const movable = new Set(this.open.map((p) => this.landingOf(p)?.marble));
    return movable.size === 1 ? ([...movable][0] ?? null) : null;
  }

  private landingOf(play: Play) {
    return this.secondHalf ? splitLanding(this.marbles, play) : landing(this.marbles, this.me, play);
  }

  /** The pills: a card's different options, or a red Q's face-down cards to pick from. */
  private pillGroups(): Map<string, Play[]> {
    if (this.plays.length > 0 && this.plays.every((p) => p.kind === 'pickBurn'))
      return new Map(this.plays.map((p, i) => [`Card ${i + 1}`, [p]]));
    if (this.card === null || this.open.length > 0) return new Map();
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

  /** Pop out the card under the mouse when it can be played; a hand cursor over anything clickable. */
  private hover(event: MouseEvent): void {
    this.aim(event);
    const card = this.raycaster.intersectObjects(this.players.ownCards(), false)[0]?.object.userData.card as
      Card | undefined;
    const playable =
      card !== undefined && !this.board.moving && this.plays.some((p) => 'card' in p && p.card === card);
    const target = this.raycaster
      .intersectObjects([...this.rings.children, ...this.board.marbleMeshes()], false)
      .some((h) => h.object.userData.plays || this.canPick(h.object.userData.marble));
    this.players.hover(playable ? card : null);
    this.canvas.style.cursor = playable || target ? 'pointer' : '';
  }

  private click(event: MouseEvent): void {
    if (this.plays.length === 0 || this.board.moving) return; // wait for the last move to finish
    this.aim(event);
    // A glowing target wins over a marble sitting on it (that's how you click a kill).
    const hits = this.raycaster.intersectObjects(
      [...this.players.ownCards(), ...this.rings.children, ...this.board.marbleMeshes()],
      false,
    );
    // Clicking a marble that sits on a target counts as clicking the target (red J swaps, kills).
    const onTarget = (o: THREE.Object3D) =>
      this.rings.children.find(
        (r) => r.position.distanceTo(o.position) < 0.01 && o.userData.marble !== this.marble,
      );
    const first = hits[0]?.object;
    const hit = (hits.find((h) => h.object.userData.plays)?.object ?? (first && onTarget(first))) || first;
    if (!hit) return;
    if (hit.userData.card !== undefined) return this.pickCard(hit.userData.card as Card);
    if (hit.userData.plays) {
      const options = hit.userData.plays as Play[];
      if (options.length === 1) return this.play(options[0]!);
      // A 7: the first marble's spot is chosen, now the second marble and where it goes.
      this.open = options;
      this.secondHalf = true;
      this.marble = this.onlyMarble();
      return this.render();
    }
    const marble = hit.userData.marble as number | undefined;
    if (this.canPick(marble)) {
      this.marble = marble!;
      this.render();
    }
  }
}
