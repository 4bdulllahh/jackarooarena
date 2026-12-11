// Playing with the mouse in 3D. Hover a card: it pops out of the hand and every move it allows
// lights up on the board. Click it (or drag it into the well) and it flies to the middle for good,
// no taking it back. A card with one possible play is played at once. A card that can do
// different things (a red 10: Move or Burn) shows those as pills at the bottom centre. Then the
// marbles that can go glow: click one to see its path and where it lands, click it again (or the
// spot) to move it. Number keys pick a card, then a marble; Enter moves it to the spot on show;
// Esc takes back the first half of a 7 (a thrown card stays thrown).
import * as THREE from 'three';
import { BASE, HOME, type Player, marblesOf, ownerOf, partnerOf } from '../domain/board';
import { type Card, rankOf } from '../domain/cards';
import type { Play } from '../domain/game';
import { CARD_MS } from '../domain/timing';

const CYCLE_MS = 900;
import { exitMarble, fiveEntersHome, kingMove, moveMarble } from '../domain/move';
import { cardHelp } from '../lobby/rules';
import { BOARD_RADIUS, BOARD_TOP, type Board, PLAYER_COLORS, WELL, holeWorld, route } from './board';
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
/**
 * Colour lying in the bottom of a hole: the walls shade it darker toward the rim, a soft light pools in
 * the middle, and a fine grain keeps it from looking like flat paint.
 */
function dishTexture(color: string): THREE.CanvasTexture {
  const size = 64;
  const c = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.beginPath();
  g.arc(c, c, c - 1, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
  g.clip();
  for (let i = 0; i < 260; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.1)';
    g.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  const wall = g.createRadialGradient(c, c, c * 0.35, c, c, c);
  wall.addColorStop(0, 'rgba(255,255,255,0.18)');
  wall.addColorStop(0.55, 'rgba(0,0,0,0)');
  wall.addColorStop(0.85, 'rgba(0,0,0,0.35)');
  wall.addColorStop(1, 'rgba(0,0,0,0.75)');
  g.fillStyle = wall;
  g.fillRect(0, 0, size, size);
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(255,255,255,0.22)'; // the lit lip of the hole
  g.beginPath();
  g.arc(c, c, c - 2.5, Math.PI * 0.15, Math.PI * 0.85);
  g.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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
  burnNext: 'Next player burns',
  pickNext: 'Pick a card',
  burn: 'Burn',
  burnAll: 'Burn all',
  pickBurn: 'Burn',
};

/** The small line under each choice pill. */
const HINT: Record<Play['kind'], string> = {
  exit: 'A new marble onto your start',
  move: 'Pick a marble on the board',
  king: 'Knock out everything on the way',
  split: 'Share the 7 between two marbles',
  swap: 'Trade places with another marble',
  burnNext: 'They lose a card of their choice',
  pickNext: "Pick one of the next player's cards",
  burn: 'Lose this card, play passes',
  burnAll: 'Your turn passes',
  pickBurn: 'Burn the card you picked',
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
  /** A 7 split's first half once its spot is chosen: the plays the spot allowed, and the marble. */
  private firstHalf: { open: Play[]; marble: number; play: Play } | null = null;
  /** The first marble's path while you pick the second, so both stay on show. */
  private held = new THREE.Group();
  /** A 7's second half before you pick a marble: every marble that can take the rest, with its path. */
  private hints = new THREE.Group();
  private marble: number | null = null;
  /** The marble you clicked to see its path: clicking it again moves it. */
  private clicked: number | null = null;
  /** A red J: the marble you will trade places with. It floats; clicking it again swaps. */
  private swapTarget: number | null = null;
  private rings = new THREE.Group();
  private raycaster = new THREE.Raycaster();
  // A filled disc, not a thin ring, so a click anywhere on the hole hits it.
  private ringGeometry = new THREE.CircleGeometry(0.026, 12);
  private ringMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0, // only there to be clicked; the white landing ring is what you see
    depthWrite: false,
  });
  // The path preview: every hole the marble passes filled in your colour, the hole it lands in
  // filled white, a red X on every marble it would kill.
  private preview = new THREE.Group();
  /** Every move of the hovered card, before you pick it. */
  private cardPreview = new THREE.Group();
  private previewed: Card | null = null;
  private hoveredCard: Card | null = null;
  /** Plays a sound for a hover, a marble pick or a pill (set by main.ts). */
  sound: (kind: 'hover' | 'select' | 'click') => void = () => {};
  /** When your card left for the middle: the move waits until it gets there. */
  private thrownAt = 0;
  // Hole-sized, so the colour sits down inside the hole instead of covering it.
  private pathGeometry = new THREE.CircleGeometry(0.0185, 24).rotateX(-Math.PI / 2);
  private landGeometry = new THREE.CircleGeometry(0.019, 24).rotateX(-Math.PI / 2);
  /** Ticks every CYCLE_MS: a marble with more than one move (an Ace: 1 or 11) shows them in turn. */
  private phase = 0;
  /** The destination under the mouse, if any (it beats the cycling). */
  private hoverTarget: THREE.Object3D | null = null;
  private pathMaterials = PLAYER_COLORS.map(
    (color) => new THREE.MeshBasicMaterial({ map: dishTexture(color), transparent: true, depthWrite: false }),
  );

  /** Paths are painted in the marble colours players picked. */
  setColors(colors: readonly string[]): void {
    this.pathMaterials.forEach((m, s) => {
      m.map?.dispose();
      m.map = dishTexture(colors[s]!);
      m.needsUpdate = true;
    });
  }
  private landMaterial = new THREE.MeshBasicMaterial({
    map: dishTexture('#fffaf0'),
    transparent: true,
    depthWrite: false,
  });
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
    /** Your card is thrown to the middle the moment you pick it. */
    private throwCard: (card: Card) => void,
  ) {
    board.group.add(this.rings, this.preview, this.cardPreview, this.held, this.hints);
    setInterval(() => {
      this.phase++;
      if (this.previewed !== null) this.drawPreview();
      else if (!this.hoverTarget && this.rings.children.length > 1) this.showPath(this.cycled());
    }, CYCLE_MS);
    canvas.addEventListener('click', (e) => {
      if (e.altKey) return; // Alt + click is a partner ping (main.ts), never a play
      if (this.dragged)
        this.dragged = false; // the end of a drag is not a click
      else this.click(e);
    });
    canvas.addEventListener('pointermove', (e) => (this.grab ? this.drag(e) : this.hover(e)));
    // The open hand closes into a fist while you press on something you can pick up, and a card
    // you press on can be dragged: let go over the card well, or flick it there, to play it.
    canvas.addEventListener('pointerdown', (e) => {
      if (e.altKey || e.button === 1) return; // a partner ping
      if (canvas.dataset.cursor === 'hand') canvas.dataset.cursor = 'fist';
      const card = this.playableUnder(e);
      if (card === undefined || this.picking) return;
      this.grab = {
        card,
        x: e.clientX,
        y: e.clientY,
        moved: false,
        trail: [[e.clientX, e.clientY, e.timeStamp]],
      };
      canvas.setPointerCapture(e.pointerId);
    });
    addEventListener('pointerup', (e) => {
      if (canvas.dataset.cursor === 'fist') canvas.dataset.cursor = 'hand';
      if (this.grab) this.release(e);
    });
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const n = Number(e.key);
      const hand = [...new Set(this.plays.map((p) => ('card' in p ? p.card : null)))].filter(
        (c) => c !== null,
      );
      if (this.picking && n >= 1) this.pick(n - 1);
      else if (n >= 1 && this.card !== null && this.open.length === 0) {
        const pills = [...this.pillGroups().values()]; // number keys pick a choice pill
        if (pills[n - 1]) this.choose(pills[n - 1]!);
      } else if (n >= 1 && this.card !== null) this.pickMarble(this.movable()[n - 1]);
      else if (n >= 1 && n <= hand.length && !this.board.moving) this.pickCard(hand[n - 1]!);
      // Enter moves the picked marble to the spot on show (with several spots they take turns).
      if (e.key === 'Enter' && this.shown?.userData.plays)
        this.chooseSpot(this.shown.userData.plays as Play[]);
      if (e.key === 'Escape' && this.card === null) this.reset();
      else if (e.key === 'Escape') this.undoFirstHalf();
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
    this.firstHalf = null;
    this.held.clear();
    this.marble = null;
    this.clicked = null;
    this.swapTarget = null;
    this.players.select(null);
    this.previewed = null;
    this.cardPreview.clear();
    this.render();
  }

  /** A card is chosen (its pills are showing, or you are picking its marble). */
  get picked(): boolean {
    return this.card !== null;
  }

  private play(play: Play): void {
    if (this.board.moving) return;
    // The marbles move once the card has reached the middle.
    const wait = Math.max(0, this.thrownAt + CARD_MS - performance.now());
    setTimeout(() => this.send(play), wait);
    this.setState(this.marbles, this.me, []); // nothing more to play until the table shows the next turn
  }

  private pickCard(card: Card): void {
    if (this.card !== null) return; // already thrown: no taking it back
    const plays = this.plays.filter((p) => 'card' in p && p.card === card);
    if (plays.length === 0) return;
    this.card = card;
    this.previewCard(null);
    this.thrownAt = performance.now();
    this.throwCard(card);
    if (plays.length === 1) return this.play(plays[0]!);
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

  /** A 7 split: back to choosing where the first marble goes. */
  private undoFirstHalf(): void {
    const first = this.firstHalf;
    if (!first) return;
    this.sound('click');
    this.firstHalf = null;
    this.held.clear();
    this.open = first.open;
    this.secondHalf = false;
    this.marble = this.clicked = first.marble;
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
    // A red J with your marble picked: every marble it can trade places with blinks.
    const targets = this.open.flatMap((p) =>
      p.kind === 'swap' && p.marble === this.marble && p.target !== this.swapTarget ? [p.target] : [],
    );
    this.board.highlight(this.marble === null ? movable : targets.length ? targets : [this.marble]);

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
    this.showPath(this.cycled());
    // A 7 with the first spot chosen and no second marble yet: all the candidates float, paths on show.
    this.hints.clear();
    const candidates = this.secondHalf && this.marble === null ? this.movable() : [];
    for (const m of candidates) {
      const play = this.open.find((p) => this.landingOf(p)?.marble === m)!;
      const land = this.landingOf(play)!;
      this.drawMove(this.hints, play, land, true);
      const hole = new THREE.Mesh(this.landGeometry, this.landMaterial);
      hole.position.copy(holeWorld(land.pos, m)).setY(BOARD_TOP + 0.0015);
      this.hints.add(hole);
    }
    this.board.raised = [this.firstHalf?.marble, this.marble, this.swapTarget, ...candidates].filter(
      (m) => m != null,
    );

    const groups = this.pillGroups();
    this.pills.hidden = groups.size === 0;
    this.pills.replaceChildren(
      ...[...groups].map(([label, plays], i) => {
        const button = document.createElement('button');
        const part = (cls: string, text: string) => {
          const span = document.createElement('span');
          span.className = cls;
          span.textContent = text;
          return span;
        };
        button.append(part('key', String(i + 1)), part('label', label), part('hint', HINT[plays[0]!.kind]));
        button.onclick = () => {
          this.sound('click');
          this.choose(plays);
        };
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

  /** A card being held: where the press started, whether it moved, and the last few pointer spots. */
  private grab: {
    card: Card;
    x: number;
    y: number;
    moved: boolean;
    trail: [number, number, number][];
  } | null = null;
  private dragged = false;

  /** Your playable card under the pointer, if any. */
  private playableUnder(event: MouseEvent): Card | undefined {
    if (this.board.moving) return undefined;
    this.aim(event);
    const card = this.raycaster.intersectObjects(this.players.ownCards(), false)[0]?.object.userData.card as
      Card | undefined;
    return card !== undefined && this.plays.some((p) => 'card' in p && p.card === card) ? card : undefined;
  }

  private ndc(event: MouseEvent): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    return [
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    ];
  }

  private drag(event: PointerEvent): void {
    const grab = this.grab!;
    grab.trail = [
      ...grab.trail.filter((p) => event.timeStamp - p[2] < 90),
      [event.clientX, event.clientY, event.timeStamp],
    ];
    if (!grab.moved && Math.hypot(event.clientX - grab.x, event.clientY - grab.y) < 8) return;
    grab.moved = true;
    this.tip.hidden = true;
    const [x, y] = this.ndc(event);
    this.players.drag = { card: grab.card, x, y, over: this.overWell(event) };
  }

  /** Let go: over the card well, or a fast flick toward it, plays the card; anywhere else it goes back. */
  private release(event: PointerEvent): void {
    const grab = this.grab!;
    this.grab = null;
    const drag = this.players.drag;
    this.players.drag = null;
    if (!grab.moved) return; // a plain click: the click handler plays it
    this.dragged = true;
    const [x0, y0, t0] = grab.trail[0]!;
    const dt = Math.max(1, event.timeStamp - t0);
    const [vx, vy] = [(event.clientX - x0) / dt, (event.clientY - y0) / dt]; // px per ms
    const well = this.wellOnScreen();
    const [tx, ty] = [well.x - event.clientX, well.y - event.clientY];
    const toward = (vx * tx + vy * ty) / (Math.hypot(vx, vy) * Math.hypot(tx, ty) || 1);
    const flick = Math.hypot(vx, vy) > 1.1 && toward > 0.75;
    if (!drag?.over && !flick) return; // short of the well: it slides back into your hand
    this.pickCard(grab.card);
  }

  /** The card well's centre and radius in screen pixels. */
  private wellOnScreen(): { x: number; y: number; r: number } {
    const rect = this.canvas.getBoundingClientRect();
    const screen = (v: THREE.Vector3) => {
      v.project(this.camera);
      return [rect.left + ((v.x + 1) / 2) * rect.width, rect.top + ((1 - v.y) / 2) * rect.height] as const;
    };
    const [x, y] = screen(new THREE.Vector3(0, BOARD_TOP, 0));
    const [ex, ey] = screen(new THREE.Vector3(WELL * BOARD_RADIUS, BOARD_TOP, 0));
    return { x, y, r: Math.hypot(ex - x, ey - y) };
  }

  private overWell(event: MouseEvent): boolean {
    const well = this.wellOnScreen();
    return Math.hypot(event.clientX - well.x, event.clientY - well.y) < well.r * 1.15;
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
    if (playable && this.hoveredCard !== card) this.sound('hover');
    this.hoveredCard = playable ? card! : null;
    this.players.hover(playable ? card : null);
    this.previewCard(playable && this.card === null ? card! : null);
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
    this.hoverTarget = this.targetUnder() ?? null;
    this.showPath(this.hoverTarget ?? this.cycled());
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

  /** Before you pick a card: every move it allows, its marbles glowing, paths and landing holes. */
  private previewCard(card: Card | null): void {
    if (card === this.previewed) return;
    this.previewed = card;
    this.cardPreview.clear();
    if (card === null) return this.render();
    this.drawPreview();
  }

  /** The hovered card's moves: one per marble at a time, taking turns when a marble has several. */
  private drawPreview(): void {
    this.cardPreview.clear();
    const byMarble = new Map<number, Map<number, Play>>();
    for (const play of this.plays.filter((p) => 'card' in p && p.card === this.previewed)) {
      const land = landing(this.marbles, this.me, play);
      if (!land) continue;
      const spots = byMarble.get(land.marble) ?? new Map<number, Play>();
      if (!spots.has(land.pos)) spots.set(land.pos, play);
      byMarble.set(land.marble, spots);
    }
    for (const [marble, spots] of byMarble) {
      const [pos, play] = [...spots][this.phase % spots.size]!;
      this.drawMove(this.cardPreview, play, { marble, pos }, false);
      const hole = new THREE.Mesh(this.landGeometry, this.landMaterial);
      hole.position.copy(holeWorld(pos, marble)).setY(BOARD_TOP + 0.0015);
      this.cardPreview.add(hole);
    }
    this.board.highlight(byMarble.keys());
  }

  /** With several destinations and none hovered, the one whose turn it is to show. */
  private cycled(): THREE.Object3D | null {
    const n = this.rings.children.length;
    return n > 1 ? this.rings.children[this.phase % n]! : null;
  }

  /** One move's path (a ring in your colour on each hole it passes) and red Xs on what it kills. */
  private drawMove(
    group: THREE.Group,
    play: Play,
    land: { marble: number; pos: number },
    secondHalf: boolean,
  ): void {
    const lift = (v: THREE.Vector3) => v.setY(BOARD_TOP + 0.0015);
    // The first half of a 7 only moves the first marble; the rest waits for the second marble.
    const after =
      play.kind === 'split' && !secondHalf
        ? moveMarble(this.marbles, play.a.marble, play.a.steps)
        : afterPlay(this.marbles, this.me, play);
    const steps =
      play.kind === 'swap' ? null : route(this.marbles[land.marble]!, land.pos, ownerOf(land.marble));
    for (const pos of steps?.slice(0, -1) ?? []) {
      const step = new THREE.Mesh(this.pathGeometry, this.pathMaterials[this.me]);
      step.position.copy(lift(holeWorld(pos, land.marble)));
      group.add(step);
    }
    for (const m of killedBy(this.marbles, after)) {
      const cross = new THREE.Mesh(this.crossGeometry, this.crossMaterial);
      cross.position.copy(holeWorld(this.marbles[m]!, m)).setY(BOARD_TOP + 0.03);
      cross.renderOrder = 3;
      group.add(cross);
    }
  }

  /** Show the path to one destination (the hovered one, or the only one), white holes on all of them. */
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
    if (play && land) this.drawMove(this.preview, play, land, this.secondHalf);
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
    if (hit.userData.plays) return this.chooseSpot(hit.userData.plays as Play[]);
    const marble = hit.userData.marble as number | undefined;
    // Clicking the first marble of a 7 again takes back its spot.
    if (marble !== undefined && marble === this.firstHalf?.marble) return this.undoFirstHalf();
    // The second click on a marble moves it, when it has only one place to go.
    const only = this.rings.children.length === 1 ? (this.rings.children[0]!.userData.plays as Play[]) : null;
    if (
      marble !== undefined &&
      marble === this.clicked &&
      marble === this.marble &&
      only?.length === 1 &&
      only[0]!.kind !== 'swap'
    )
      return this.play(only[0]!);
    // A 7's second marble: the rest of the steps is fixed, so clicking it again moves both.
    const rest = this.secondHalf ? this.open.filter((p) => this.landingOf(p)?.marble === marble) : [];
    if (marble !== undefined && marble === this.clicked && marble === this.marble && rest.length === 1)
      return this.play(rest[0]!);
    this.pickMarble(marble);
  }

  /** Marbles you can move now, in marble order (number keys pick them once a card is thrown). */
  private movable(): number[] {
    return [...new Set(this.open.map((p) => this.landingOf(p)?.marble))]
      .filter((m) => m !== undefined)
      .sort((a, b) => a - b);
  }

  private pickMarble(marble: number | undefined): void {
    if (!this.canPick(marble) || this.board.moving) return;
    this.sound('select');
    this.marble = this.clicked = marble!;
    this.swapTarget = null;
    this.render();
  }

  /** A spot is chosen: its play, or for a 7 the first marble's spot (then the second marble). */
  private chooseSpot(options: Play[]): void {
    // A red J: the first click on a target lifts it, the second swaps.
    const option = options[0]!;
    if (option.kind === 'swap') {
      if (this.swapTarget === option.target) return this.play(option);
      this.sound('select');
      this.swapTarget = option.target;
      return this.render();
    }
    // A 7's first spot always stops for the second marble, even when only one can take the rest.
    if (options.length === 1 && (options[0]!.kind !== 'split' || this.secondHalf))
      return this.play(options[0]!);
    // A 7: the first marble's spot is chosen. It keeps floating with its path on show while you
    // pick the second marble and where the rest of the 7 takes it; then both move together.
    this.sound('select');
    this.firstHalf = { open: this.open, marble: this.marble!, play: options[0]! };
    this.held.clear();
    const first = landing(this.marbles, this.me, options[0]!)!;
    this.drawMove(this.held, options[0]!, first, false);
    const hole = new THREE.Mesh(this.landGeometry, this.landMaterial);
    hole.position.copy(holeWorld(first.pos, first.marble)).setY(BOARD_TOP + 0.0015);
    this.held.add(hole);
    this.open = options;
    this.secondHalf = true;
    this.clicked = null;
    this.marble = this.onlyMarble();
    return this.render();
  }
}
