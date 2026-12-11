import * as THREE from 'three';
import { HOME, type Player, ownerOf } from './domain/board';
import { freshReads, observe } from './domain/adaptive';
import { type Level, STYLES, botPlay } from './domain/bot';
import { type Game, type Play, applyPlay, countBlocks, legalPlays, newGame, viewFor } from './domain/game';
import { type HomeLook, type KillLook, type Looks, type Pose, isTrail } from './domain/lobby';
import { CARD_MS, COUNTDOWN_MS, TURN_MS, missTurn, thinkMs } from './domain/timing';
import { type GameView, startLobbyUi } from './lobby/ui';
import { BOARD_RADIUS, BOARD_TOP, Board, PLAYER_COLORS } from './scene/board';
import { BOARD_STYLES } from './scene/boards';
import { colorHex } from './domain/colors';
import { Controls } from './scene/controls';
import { CUSHION_R, CUSHION_TOP, buildMajlis, setShadows } from './scene/majlis';
import { cardTexture } from './scene/cards';
import { Seats } from './scene/seats';
import { TurnSpark } from './scene/spark';
import { Effects } from './scene/effects';
import { MarblePreview } from './scene/preview';
import { KillShow } from './scene/kills';
import { PRESETS, QUALITIES, getQuality, setQuality } from './scene/quality';
import { Retro } from './scene/retro';
import { Pile } from './scene/pile';
import { type Channel, getVolume, isMuted, setMuted, setVolume, sounds } from './scene/sound';
import { type ChatId, botMoods, chatLabel, isTaunt, isTeamChat, REACTIONS } from './domain/taunts';
import { ChatWheel } from './lobby/wheel';

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
// antialias off on the canvas: the post-processing target does its own MSAA on Medium and High.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
let quality = getQuality();

const scene = new THREE.Scene();
scene.background = new THREE.Color('#1a0f08');
scene.fog = new THREE.Fog('#2a170c', 6, 14);

const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 30);
const rig = new THREE.Group(); // turns to face the board from your seat
rig.add(camera);

const preset = PRESETS[quality];
const majlis = buildMajlis(preset);
const board = new Board(!preset.shadows);
const players = new Seats(camera);
// The menu window: up on the start screen; in a game Esc raises it as a pause menu.
const menu = document.querySelector<HTMLElement>('#lobby')!;
const tip = document.querySelector<HTMLElement>('#tip')!;
const setMenu = (up: boolean) => {
  menu.hidden = !up;
  if (up) tip.hidden = true;
};
let frameBefore = performance.now();
let menuShown = 1; // eased 0..1: the window pushes your cards off the screen
const pile = new Pile();
const spark = new TurnSpark();
const effects = new Effects(preset.effects);
scene.add(majlis.group, board.group, players.group, pile.group, spark.group, effects.group, rig);
const retro = new Retro(renderer, scene, camera, preset);
setShadows(scene); // what casts and receives; the renderer only draws shadows on Medium and up
// Reflections: the room itself, rendered once from above the table, shows in shiny things.
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(scene, 0.04, 0.1, 20, {
  position: new THREE.Vector3(0, 1.2, 0),
}).texture;
scene.environmentIntensity = 0.45;

const marbleColors = PLAYER_COLORS.map((c) => new THREE.Color(c));
const marbleAt = (m: number) => board.marbleMeshes()[m]!.position;
const celebrated = new Set<number>(); // marbles that already got their home moment
board.onLand = (m, final) => {
  effects.land(marbleAt(m), marbleColors[ownerOf(m)]!, ownerOf(m), final);
  const home = board.positions[m]! >= HOME;
  if (final && home && !celebrated.has(m))
    effects.home(marbleAt(m), marbleColors[ownerOf(m)]!, seatLooks[ownerOf(m)]?.home);
  if (home) celebrated.add(m);
  else celebrated.delete(m);
  if (final) sounds.drop();
  else sounds.tick();
};
players.onDeal = (ms) => sounds.deal(ms / 1000);
pile.onDrop = () => sounds.land();
const kills = new KillShow(effects);
scene.add(kills.group);
let seatLooks: Looks[] = [{}, {}, {}, {}]; // each seat's picked looks (kill animation, ...)
board.onKill = (m, killer) => {
  const look = killer === undefined ? 'surprise' : (seatLooks[ownerOf(killer)]?.kill ?? 'surprise');
  kills.play(look, marbleAt(m), marbleColors[ownerOf(m)]!);
  sounds.kill();
};
// Every frame a marble moves, it leaves this move's trail.
const marblesBefore = board.marbleMeshes().map((mesh) => mesh.position.clone());
function marbleTrails() {
  board.marbleMeshes().forEach((mesh, m) => {
    if (mesh.position.distanceToSquared(marblesBefore[m]!) > 1e-7)
      effects.trail(mesh.position, marbleColors[ownerOf(m)]!, ownerOf(m));
    marblesBefore[m]!.copy(mesh.position);
  });
}

const muteButton = document.querySelector<HTMLButtonElement>('#mute')!;
const showMute = () => {
  muteButton.textContent = isMuted() ? 'Sound off' : 'Sound on';
  muteButton.title = 'Mute or unmute (M)';
  muteButton.setAttribute('aria-pressed', String(isMuted()));
};
const toggleMute = () => {
  setMuted(!isMuted());
  showMute();
};
muteButton.onclick = toggleMute;
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.key.toLowerCase() !== 'm') return;
  toggleMute();
});

let wonBefore: 0 | 1 | null = null;

// Game updates play out one at a time and never overlap: the played card flies to the middle,
// then the marbles move, then any new cards are dealt, and only then is the next player up.
const views: GameView[] = [];
// Replay: the last move's marbles go back and play it again (R or the button).
let lastMove: { from: number[]; to: number[] } | null = null;
const replayButton = document.querySelector<HTMLButtonElement>('#replay')!;
function replay() {
  if (!lastMove || board.moving || showing || views.length) return;
  board.place(lastMove.from);
  board.setPositions(lastMove.to);
}
replayButton.onclick = replay;
addEventListener('keydown', (e) => {
  if (
    e.key.toLowerCase() === 'r' &&
    !(e.target instanceof HTMLInputElement) &&
    inGame &&
    !e.ctrlKey &&
    !e.metaKey
  )
    replay();
});
let showing: { view: GameView; stage: 'card' | 'marbles' | 'deal'; until: number } | null = null;
let heldShown = 0;
/** True while the table is still showing an update (bots and your clock wait for it). */
const tableBusy = () => showing !== null || views.length > 0;
// 3, 2, 1 before a match: the first update waits until it is over.
let holdUntil = 0;
const countdown = Object.assign(document.createElement('div'), { id: 'countdown', hidden: true });
document.body.append(countdown);
function startCountdown(ms: number) {
  holdUntil = performance.now() + ms;
  const steps = Math.round(ms / 1000);
  for (let i = 0; i <= steps; i++)
    setTimeout(() => {
      countdown.hidden = i === steps;
      countdown.textContent = String(steps - i);
      countdown.style.animation = 'none';
      void countdown.offsetWidth; // restart the pop for each number
      countdown.style.animation = '';
      if (i < steps) sounds.click();
      else sounds.whoosh();
    }, i * 1000);
}
function showViews(now: number) {
  if (!showing && performance.now() < holdUntil) return;
  if (!showing) {
    const view = views.shift();
    if (!view) return;
    const held = view.handSizes.reduce((a, b) => a + b, 0);
    // A deal comes in the same update as the last card of the round: first show the hands empty.
    if (held > heldShown) players.setCards({ hand: [], handSizes: [0, 0, 0, 0] });
    else players.setCards(view);
    showAuto(Boolean(view.auto[seat]));
    const thrown = throwPlayed(view);
    showing = { view, stage: 'card', until: now + (thrown ? CARD_MS : 0) };
  }
  const { view } = showing;
  if (showing.stage === 'card' && now >= showing.until) {
    // Remember the move so Replay can show it again.
    if (view.marbles.some((p, m) => p !== board.positions[m])) {
      lastMove = { from: [...board.positions], to: [...view.marbles] };
      replayButton.hidden = !inGame;
    }
    board.setPositions(view.marbles);
    showing.stage = 'marbles';
  }
  if (showing.stage === 'marbles' && !board.moving) {
    showing.until = players.setCards(view, view.turn);
    heldShown = view.handSizes.reduce((a, b) => a + b, 0);
    showing.stage = 'deal';
  }
  if (showing.stage === 'deal' && now >= showing.until) {
    showing = null;
    showTurn(view);
  }
}

// Watchers get a row of reactions at the bottom of the screen.
const reactions = Object.assign(document.createElement('div'), { id: 'reactions', hidden: true });
reactions.setAttribute('aria-label', 'React');
reactions.append(
  ...REACTIONS.map(({ id, label }) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
    b.onclick = () => ui.react(id);
    return b;
  }),
);
document.body.append(reactions);

/** The table has settled: whoever is up now gets the turn. */
function showTurn(view: GameView) {
  ui.render(view);
  reactions.hidden = !watching || view.winner !== null;
  const actor = view.winner !== null ? null : view.pending?.kind === 'pick' ? view.pending.by! : view.turn;
  pills.forEach((el, s) => el.toggleAttribute('data-turn', actor === s));
  // One card left: that player's pill pulses red (a red 10 or Q on them now really hurts).
  pills.forEach((el, s) => el.toggleAttribute('data-last', view.winner === null && view.handSizes[s] === 1));
  turnClock = actor !== null && view.deadline ? { seat: actor, deadline: view.deadline } : null;
  players.thinking = actor;
  burnView(view);
  turnEffects(view);
  controls.setState(view.marbles, seat, autoOn ? [] : view.plays);
  cardSounds(view.plays.length > 0);
  // A new game after a win: the menu closes.
  if (view.winner === null && wonBefore !== null) setMenu(false);
  if (view.winner === null) board.party = [];
  if (view.winner !== null && wonBefore === null) {
    setTimeout(() => {
      if (wonBefore === null) return; // a rematch already started
      ui.showEnd(); // who won, the stats boards, Play again
    }, 2500);
    (view.winner === seat % 2 ? sounds.win : sounds.lose)();
    // The winners' marbles do their owners' victory poses; fireworks in their colours.
    board.party = [view.winner, view.winner + 2].map((s) => ({
      seat: s as Player,
      pose: seatLooks[s]?.pose ?? 'bounce',
    }));
    for (let i = 0; i < 6; i++)
      setTimeout(() => {
        const at = new THREE.Vector3((Math.random() - 0.5) * 0.5, BOARD_TOP, (Math.random() - 0.5) * 0.5);
        effects.home(at, marbleColors[view.winner! + (i % 2) * 2]!, 'fireworks');
      }, i * 350);
  }
  wonBefore = view.winner;
}

/**
 * A newly played card flies from the hand it left (or the last player's) onto the pile. When the
 * play used up the deck, the update already shows a fresh pile: the card still flies in (found in
 * the move log), then the pile sinks away.
 */
let shownDiscard: number | null = null;
let sizesBefore: number[] = [];
let turnBefore = 0;
let loggedBefore = 0;
/** Your own card, thrown on click before the server's update (null once that update came). */
let ownThrown: number | null = null;
let clearPile: (() => void) | null = null;
function throwPlayed(view: GameView): boolean {
  const { lastDiscard: discard, handSizes, log = [], logged = log.length } = view;
  const last = logged !== loggedBefore ? log.at(-1) : undefined;
  loggedBefore = logged;
  const card = discard ?? (last && 'card' in last.play ? last.play.card : null);
  // Your 19 s ran out after you threw a card: autoplay played another one, so yours comes back.
  if (ownThrown !== null && card !== ownThrown) {
    pile.take(ownThrown);
    shownDiscard = null;
  }
  const own = card !== null && card === ownThrown;
  ownThrown = null;
  // Your Burn all: the whole hand is flung at the pile at once, in a huff.
  const burned = last?.play.kind === 'burnAll' && last.by === seat && !watching ? players.leftCards() : [];
  const thrown = burned.length > 0 || (card !== null && card !== shownDiscard);
  if (burned.length) {
    clearPile?.();
    const now = performance.now();
    burned.forEach(([c, from], i) => pile.throw(c, from, now + i * 45, true));
    effects.newMove();
    sounds.toss();
    sounds.flip(0.06);
    sounds.flip(0.13);
  } else if (card !== null && card !== shownDiscard) {
    clearPile?.();
    const sizes = discard === null ? null : handSizes; // a deal came with it: hand sizes say nothing
    const from = sizes ? sizes.findIndex((n, s) => n === (sizesBefore[s] ?? 0) - 1) : -1;
    const start = players.reach(from >= 0 ? from : (last?.by ?? turnBefore), card);
    pile.throw(card, start);
    effects.newMove();
    if (start.faceDown) sounds.flip();
    sounds.toss();
  }
  if (discard === null) {
    const reshuffle = shownDiscard !== null || own;
    clearPile = () => {
      clearPile = null;
      if (reshuffle) sounds.shuffle(); // a new round after a reshuffle
      pile.clear();
    };
    if (thrown || own) setTimeout(() => clearPile?.(), CARD_MS + 700);
    else clearPile();
  }
  shownDiscard = discard;
  sizesBefore = handSizes;
  turnBefore = view.turn;
  return thrown;
}

/** A chime when it becomes your turn. */
let wasMyTurn = false;
function cardSounds(myTurn: boolean) {
  if (myTurn && !wasMyTurn) {
    sounds.ping();
    handUp = true; // your turn: the cards come up by themselves
  }
  wasMyTurn = myTurn;
}

// Camera poses, in your seat's frame: the menu shows the majlis from your seat, a match looks down
// on the board, tilted a little toward you, until the page reloads.
// Development only: `?cam=overview` (corner of the room), `?cam=top`, `?demo` (play seat 0 against
// bots locally), `?demo=auto` (bots play every seat).
const params = new URLSearchParams(location.search);
const POSES = {
  seat: { eye: new THREE.Vector3(0, 0.95, 1.35), target: new THREE.Vector3(0, 0.42, -0.45) },
  top: { eye: new THREE.Vector3(0, BOARD_TOP + 1.5, 0.5), target: new THREE.Vector3(0, BOARD_TOP, 0.03) },
  overview: { eye: new THREE.Vector3(2.6, 2.3, 2.6), target: new THREE.Vector3(-0.6, 0.9, -0.6) },
};
const startPose = params.get('cam');
let pose: keyof typeof POSES = startPose === 'overview' || startPose === 'top' ? startPose : 'seat';
const lookAim = new THREE.Vector2(); // where the mouse asks the menu view to look, -1..1
const lookNow = new THREE.Vector2();
const lookOffset = new THREE.Vector3();
addEventListener('pointermove', (e) => {
  if (pose !== 'seat') return;
  // Over the menu or Customise the view drifts back to centre: moving it there would distract.
  if ((e.target as Element).closest('#lobby, #customise')) return void lookAim.set(0, 0);
  lookAim.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
});
const eye = POSES[pose].eye.clone();
const target = POSES[pose].target.clone();
function setPose(next: keyof typeof POSES) {
  if (next === pose) return;
  pose = next;
  sounds.whoosh();
}

// Development only: frames per second and the graphics setting, top left.
const fps = import.meta.env.DEV ? fpsMeter() : null;
function fpsMeter() {
  const el = document.createElement('p');
  el.id = 'fps';
  document.body.append(el);
  let frames = 0;
  let since = 0;
  return (t: number) => {
    frames++;
    if (t - since < 500) return;
    el.textContent = `${Math.round((frames * 1000) / (t - since))} fps, ${quality}`;
    frames = 0;
    since = t;
  };
}

function resize() {
  retro.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// Your cards rise as soon as the mouse is on them and drop as soon as it leaves (a 16 px margin).
const handBox = new THREE.Box3();
const handCorner = new THREE.Vector3();
function overHand(px: number, py: number): boolean {
  handBox.makeEmpty();
  for (const card of players.ownCards()) handBox.expandByObject(card);
  if (handBox.isEmpty()) return false;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) {
    handCorner
      .set(
        i & 1 ? handBox.max.x : handBox.min.x,
        i & 2 ? handBox.max.y : handBox.min.y,
        i & 4 ? handBox.max.z : handBox.min.z,
      )
      .project(camera);
    const [sx, sy] = [((handCorner.x + 1) / 2) * innerWidth, ((1 - handCorner.y) / 2) * innerHeight];
    [left, top, right, bottom] = [
      Math.min(left, sx),
      Math.min(top, sy),
      Math.max(right, sx),
      Math.max(bottom, sy),
    ];
  }
  return px > left - 16 && px < right + 16 && py > top - 16 && py < bottom + 16;
}
canvas.addEventListener('pointermove', (e) => (handUp = overHand(e.clientX, e.clientY)));
let dim = 0; // the room dims around the board during a match
const look = new THREE.Vector3();
let cardsUp = 0;
let handUp = false;
let last = 0;
renderer.setAnimationLoop((t) => frame(t, true));
// A hidden tab gets no animation frames: keep the table playing out (bots, the update queue, the
// marbles) on a timer instead, without drawing. Browsers slow this timer down, never stop it.
setInterval(() => {
  if (document.hidden) frame(performance.now(), false);
}, 250);
function frame(t: number, draw: boolean) {
  const ease = 1 - Math.exp(-(t - last) / 120); // smooth glide between poses
  last = t;
  showViews(performance.now());
  eye.lerp(POSES[pose].eye, ease);
  target.lerp(POSES[pose].target, ease);
  // The menu shows off the room: the view follows the mouse while it is outside the menu boxes.
  if (pose !== 'seat') lookAim.set(0, 0);
  lookNow.lerp(lookAim, ease * 0.3);
  const sway = pose === 'seat' ? 1 : 0;
  camera.position.set(
    eye.x + Math.sin(t / 2700) * 0.015 * sway,
    eye.y + Math.sin(t / 1900) * 0.008 * sway,
    eye.z,
  );
  // A kill or a marble reaching home jolts the camera a little.
  if (effects.shake > 0)
    camera.position.add(
      look
        .set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
        .multiplyScalar(0.012 * effects.shake),
    );
  const raise = menu.hidden && (handUp || players.raised === seat || controls.picked) ? 1 : 0;
  cardsUp += (raise - cardsUp) * ease * 0.8;
  camera.lookAt(
    rig.localToWorld(look.copy(target).add(lookOffset.set(lookNow.x * 1.3, lookNow.y * 0.55, 0))),
  );
  dim += ((pose === 'top' ? 1 : 0) - dim) * ease * 0.3;
  majlis.update(t, dim);
  board.update(t);
  marbleTrails();
  effects.update(t, Math.min(50, t - frameBefore));
  kills.update(t);
  frameBefore = t;
  pile.update(t, camera);
  spark.update(t);
  menuShown += ((menu.hidden ? 0 : 1) - menuShown) * ease;
  players.ownDrop = menuShown;
  players.ownUp = cardsUp;
  players.update();
  peeks(t);
  placePills();
  showClocks();
  placeBubbles(t);
  if (!draw) return;
  retro.render();
  fps?.(t);
}

const status = document.querySelector<HTMLElement>('#status')!;
fetch('/api/health')
  .then((r) => (r.ok ? 'Server: ok' : `Server: error ${r.status}`))
  .catch(() => 'Server: unreachable')
  .then((text) => (status.textContent = text));

let seat: Player = 0;
let inGame = false;
let watching = false;

// Name pills in the middle of each player's cushion: a dot in their colour and their name; the
// player to move gets a glowing gold pill. Hidden in the menu.
let names: readonly string[] = [];
const pills = PLAYER_COLORS.map((color, s) => {
  const el = document.createElement('p');
  el.className = 'seat';
  el.hidden = true;
  el.style.setProperty('--dot', color);
  el.dataset.team = s % 2 ? 'b' : 'a'; // colours are free picks, so the tag's edge shows the team
  // The turn clock: a little dial left of the name that empties; red and shaking near the end.
  el.innerHTML = '<span class="clock" hidden></span><span class="name"></span>';
  document.body.append(el);
  return el;
});
const pillAt = pills.map(() => ({ x: 50, y: 50 }));
function showNames() {
  pills.forEach((el, s) => (el.querySelector('.name')!.textContent = names[s] ?? ''));
}
/** Whose clock runs and when it runs out (null: nobody's, e.g. a bot moving or your card already thrown). */
let turnClock: { seat: number; deadline: number } | null = null;
function showClocks() {
  pills.forEach((el, s) => {
    const clock = el.querySelector<HTMLElement>('.clock')!;
    clock.hidden = turnClock?.seat !== s;
    if (clock.hidden) return;
    const left = Math.max(0, turnClock!.deadline - Date.now());
    clock.style.setProperty('--left', String(left / TURN_MS));
    clock.toggleAttribute('data-hurry', left <= 5000);
  });
}
const seatPos = new THREE.Vector3();
function placePills() {
  pills.forEach((el, s) => {
    el.hidden = !inGame || !menu.hidden;
    seatPos.copy(players.seatPoint(s)).setY(0).setLength(CUSHION_R).setY(CUSHION_TOP).project(camera);
    const at = pillAt[s]!;
    at.x = Math.min(92, Math.max(8, ((seatPos.x + 1) / 2) * 100));
    at.y = Math.min(95, Math.max(6, ((1 - seatPos.y) / 2) * 100));
    el.style.left = `${at.x}%`;
    el.style.top = `${at.y}%`;
  });
}

// Taunts: a speech bubble over the speaker's name pill for 2.5 s.
const bubbles: { el: HTMLElement; seat: number; until: number }[] = [];
function showTaunt(from: number, id: ChatId) {
  const el = document.createElement('div');
  el.className = isTeamChat(id) ? 'bubble team' : 'bubble';
  el.textContent = chatLabel(id);
  document.body.append(el);
  bubbles.push({ el, seat: from, until: performance.now() + 2500 });
  if (isTaunt(id)) sounds.taunt(id);
  else sounds.chat();
}
function placeBubbles(now: number) {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i]!;
    if (now > b.until) {
      b.el.remove();
      bubbles.splice(i, 1);
      continue;
    }
    const at = pillAt[b.seat]!;
    b.el.style.left = `${at.x}%`;
    b.el.style.top = `calc(${Math.max(10, at.y)}% - 1.4rem)`;
  }
}

let sendTaunt: (id: ChatId) => void = () => {};
// Quick chat: right-click the table (or press T) for the wheel, during a match you play in.
const wheel = new ChatWheel((id) => sendTaunt(id));
const canChat = () => inGame && !watching && menu.hidden;
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (canChat()) wheel.show(e.clientX, e.clientY);
});
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.key.toLowerCase() !== 't' || !canChat()) return;
  if (wheel.shown) wheel.close();
  else wheel.show(innerWidth / 2, innerHeight / 2);
});

// A red 10 or red Q: the victim holds their cards up. Your own red Q pick floats their cards into
// the middle of your screen.
function burnView(view: GameView) {
  const pending = view.pending;
  const victim = pending?.kind === 'pick' ? pending.victim! : pending?.kind === 'mustBurn' ? view.turn : null;
  players.raised = victim;
  const picking = pending?.kind === 'pick' && view.plays.some((p) => p.kind === 'pickBurn') && !autoOn;
  players.pickCount = picking ? view.handSizes[victim!]! : 0;
  // Hit yourself: your cards come to the middle, to burn one or to watch the attacker choose.
  const burning = pending?.kind === 'mustBurn' && view.plays.some((p) => p.kind === 'burn') && !autoOn;
  players.middle = watching
    ? null
    : burning
      ? 'burn'
      : pending?.kind === 'pick' && victim === seat
        ? 'victim'
        : null;
  centerNote.hidden = !burning;
  // Your turn: cards with no move go grey. With none at all, any card can be burned.
  const moves = view.plays.flatMap((p) => (p.kind !== 'burn' && 'card' in p ? [p.card] : []));
  const onlyBurn = !burning && !autoOn && view.plays.some((p) => p.kind === 'burn') && moves.length === 0;
  burnNote.hidden = !onlyBurn;
  players.playable = moves.length && !autoOn ? moves : null;
  players.myTurn = view.plays.length > 0 && !autoOn;
}
const burnNote = document.querySelector<HTMLElement>('#burn-note')!;
const centerNote = document.querySelector<HTMLElement>('#center-note')!;

// The red Q attacker's hover goes to the victim, who sees that card jump. When none comes (a bot
// is picking, or offline), the victim sees the attacker's hand wander over their cards anyway.
let sendPeek: (index: number) => void = () => {};
let peekSent: number | null = null;
let peekAt = 0;
let wanderAt = 0;
function peeks(now: number) {
  const hovered = players.pickCount > 0 ? players.hoveredVictim : null;
  if (hovered !== peekSent) sendPeek((peekSent = hovered) ?? -1);
  if (players.middle !== 'victim' || now - peekAt < 1500 || now < wanderAt) return;
  wanderAt = now + 450 + Math.random() * 700;
  const n = players.ownCards().length;
  players.middleHover = Math.random() < 0.2 ? null : Math.floor(Math.random() * n);
}

// Whose move it is: the spark runs to them; on your move the bottom of the screen glows warm.
let actorBefore: number | null = null;
const glow = document.querySelector<HTMLElement>('#glow')!;
function turnEffects(view: GameView) {
  const actor = view.winner !== null ? null : view.pending?.kind === 'pick' ? view.pending.by! : view.turn;
  if (actor !== null && actorBefore !== null && actor !== actorBefore)
    spark.go(players.seatPoint(actorBefore), players.seatPoint(actor), actor === seat && !watching);
  actorBefore = actor;
  glow.toggleAttribute('data-on', view.plays.length > 0 && !autoOn);
}
let sendPlay: (play: Play) => void = () => {};
// Autoplay: a bot plays your turns. A missed turn (19 s) is played for you once; it stays on by
// hand or after 3 missed turns in a row, and then a click anywhere turns it off.
let sendAuto: (on: boolean) => void = () => {};
let autoOn = false;
const autoButton = document.querySelector<HTMLButtonElement>('#auto')!;
function showAuto(on: boolean) {
  autoOn = on;
  autoButton.hidden = watching;
  autoButton.setAttribute('aria-checked', String(on));
  players.grey = on;
  autoNote.hidden = !on || watching;
}
const autoNote = document.querySelector<HTMLElement>('#auto-note')!;
autoButton.onclick = () => sendAuto(!autoOn);
// Partner ping: Alt + click or middle-click on the board marks the spot for your team.
const pingRay = new THREE.Raycaster();
const tableTop = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BOARD_TOP);
canvas.addEventListener('pointerdown', (e) => {
  if (!inGame || watching || !(e.altKey || e.button === 1)) return;
  e.preventDefault();
  pingRay.setFromCamera(
    new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2),
    camera,
  );
  const hit = pingRay.ray.intersectPlane(tableTop, new THREE.Vector3());
  if (hit && Math.hypot(hit.x, hit.z) < BOARD_RADIUS) ui.ping(hit.x, hit.z);
});
addEventListener('pointerdown', (e) => {
  const target = e.target as Element;
  if (autoOn && !watching && inGame && !target.closest('#auto, #lobby, #wheel')) sendAuto(false);
});
const controls = new Controls(
  camera,
  canvas,
  board,
  players,
  document.querySelector('#choices')!,
  tip,
  (play) => sendPlay(play),
  (card) => {
    const from = players.playOut(card);
    if (!from) return;
    pile.throw(card, from);
    burnNote.hidden = true;
    players.playable = null;
    turnClock = null; // your card is on its way: your clock stops
    shownDiscard = card; // the server's update then shows it as already thrown
    ownThrown = card;
    effects.newMove();
    sounds.toss();
  },
);

controls.sound = (kind) => sounds[kind]();

const preview = new MarblePreview();
const ui = startLobbyUi(document.querySelector('#lobby')!, {
  previewTrail: (trail) => preview.show(trail),
  previewLook: (kind, value) => {
    if (kind === 'kill') preview.showKill(value as KillLook);
    if (kind === 'home') preview.showHome(value as HomeLook);
    if (kind === 'pose') preview.showPose(value as Pose);
  },
  onCountdown: startCountdown,
  onReact: (name, label) => {
    // Floats up from the bottom at a random spot, then fades.
    const bubble = Object.assign(document.createElement('p'), {
      className: 'reaction',
      textContent: `${name}: ${label}`,
    });
    bubble.style.left = `${20 + Math.random() * 60}%`;
    document.body.append(bubble);
    setTimeout(() => bubble.remove(), 2600);
    sounds.chat();
  },
  onPing: (s, x, z) => {
    effects.ping(new THREE.Vector3(x, BOARD_TOP + 0.003, z), marbleColors[s]!);
    sounds.ping();
  },
  onBackToSetup: () => {
    lastMove = null;
    replayButton.hidden = true;
    clearInterval(offline);
    inGame = false;
    setMenu(true);
    setPose('seat');
  },
  onLooks: (looks) => {
    seatLooks = looks;
    board.setFinishes(looks.map((l) => l.finish ?? 'swirl'));
    preview.setFinish(looks[seat]?.finish ?? 'swirl');
  },
  onSeat: (s) => {
    watching = s < 0;
    seat = Math.max(0, s) as Player; // spectators (-1) watch from seat 0
    rig.rotation.y = (seat * Math.PI) / 2;
    board.you = seat;
    preview.setColor('#' + marbleColors[seat]!.getHexString());
    players.setSeat(s);
  },
  onGame: (view) => {
    if (!inGame) setMenu(false); // the first update of a game puts the menu away
    inGame = true;
    setPose('top');
    status.hidden = true; // the server note is for the menu
    // shortcut: a long backlog (a reconnect, a slow tab) skips to the newest update, losing its throws.
    if (views.length > 3) views.length = 0;
    views.push(view);
  },
  onNames: (list) => {
    names = list;
    showNames();
  },
  onTaunt: showTaunt,
  onPeek: (index) => {
    peekAt = performance.now();
    players.middleHover = index;
  },
  onBots: (level) => startOffline(level),
  onLook: (id, rest) => board.setLook(BOARD_STYLES[id], rest),
  onColors: (ids) => {
    const hexes = ids.map(colorHex);
    board.setColors(hexes);
    controls.setColors(hexes);
    hexes.forEach((h, s) => marbleColors[s]!.set(h));
    preview.setColor(hexes[seat]!);
    pills.forEach((el, s) => el.style.setProperty('--dot', hexes[s]!));
  },
  onTrails: (list) => (effects.chosen = list.map((t) => (isTrail(t) ? t : null))),
});
document.getElementById('marble-view')!.append(preview.canvas);
sendPlay = ui.play;
sendTaunt = ui.taunt;
sendAuto = ui.autoplay;
sendPeek = ui.peek;
showMute();

// Settings in the menu: three volume sliders and the graphics level (applied by reloading).
for (const channel of ['master', 'effects', 'taunts'] satisfies Channel[]) {
  const slider = document.querySelector<HTMLInputElement>(`#volume-${channel}`)!;
  slider.value = String(Math.round(getVolume(channel) * 100));
  slider.oninput = () => setVolume(channel, Number(slider.value) / 100);
}
// Graphics: four levels side by side, applied at once (no reload).
const graphics = document.querySelector<HTMLElement>('#graphics')!;
const graphicsButtons = QUALITIES.map((q) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('role', 'radio');
  button.textContent = q[0]!.toUpperCase() + q.slice(1);
  button.onclick = () => applyQuality(q);
  return button;
});
graphics.append(...graphicsButtons);
function applyQuality(q: typeof quality) {
  quality = q;
  setQuality(q);
  const p = PRESETS[q];
  retro.apply(p);
  majlis.setPreset(p);
  board.setBlobs(!p.shadows);
  effects.amount = p.effects;
  graphicsButtons.forEach((b, i) => b.setAttribute('aria-checked', String(QUALITIES[i] === q)));
}
graphicsButtons.forEach((b, i) => b.setAttribute('aria-checked', String(QUALITIES[i] === quality)));

// In a game, Esc (or Back to the game) opens and closes the menu as a pause menu.
document.querySelector<HTMLButtonElement>('#resume')!.onclick = () => setMenu(false);
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || !inGame) return;
  if (!menu.hidden) setMenu(false);
  else {
    setMenu(true);
    ui.menu();
  }
});

// Playing against bots on this device (the menu's "Play with bots", or `?demo` / `?demo=auto`
// in development). Bots wait for the marbles to stop, then think for a human-looking moment.
let offline: ReturnType<typeof setInterval> | undefined;
function startOffline(level: Level, auto = false) {
  clearInterval(offline);
  const trail = localStorage.getItem('trail');
  effects.chosen = [isTrail(trail) ? trail : null, null, null, null]; // you are seat 0, the bots surprise
  setMenu(false);
  inGame = true;
  pile.clear();
  if (!auto) startCountdown(COUNTDOWN_MS);
  let game: Game = newGame(Math.random);
  let reads = freshReads();
  // Each bot gets a personality for this game (adaptive picks its own as it reads you).
  const styles = [0, 1, 2, 3].map((p) => (p ? STYLES[Math.floor(Math.random() * STYLES.length)] : undefined));
  // The bots' reactions to a play (you are seat 0, the rest are bots).
  const moods = (before: Game, by: Player, play: Play) =>
    botMoods(before, game, by, play, [false, true, true, true], Math.random).forEach((m) =>
      showTaunt(m.seat, m.id),
    );
  let mine = false; // autoplay for you
  let missed = 0; // your turns in a row that ran out
  let deadline: number | null = null; // your 19 s turn clock, started once the table settles
  let startedAt = Date.now();
  let endedAt: number | null = null;
  const show = () =>
    ui.local({
      ...viewFor(game, 0),
      matchMs: game.winner === null ? null : (endedAt ??= Date.now()) - startedAt,
      deadline,
      plays: auto ? [] : legalPlays(game, 0),
      auto: [auto || mine, false, false, false],
    });
  sendPlay = (play) => {
    reads[0] = observe(reads[0]!, game, 0, play); // the adaptive bots watch how you play
    const before = game;
    const next = applyPlay(game, 0, play, Math.random);
    if (next) countBlocks(game, 0, next);
    game = next ?? game;
    if (game !== before) moods(before, 0, play);
    [deadline, missed] = [null, 0];
    show();
  };
  sendAuto = (on) => {
    [mine, deadline, missed] = [on, null, 0];
    show();
  };
  sendTaunt = (id) => showTaunt(0, id);
  show();
  let botAt = 0;
  offline = setInterval(() => {
    if (game.winner !== null) {
      if (auto) [game, botAt, startedAt, endedAt] = [newGame(Math.random), 0, Date.now(), null];
      return auto ? show() : undefined;
    }
    const actor = (game.pending?.kind === 'pick' ? game.pending.by : game.turn) as Player;
    let timedOut = false;
    if (actor === 0 && !auto && !mine && !tableBusy()) {
      if (deadline === null) {
        [deadline, botAt] = [Date.now() + TURN_MS, 0];
        show();
      }
      if (Date.now() < deadline) return;
      timedOut = true; // missed the turn: autoplay plays it now
    }
    if ((actor === 0 && !auto && !mine && !timedOut) || tableBusy()) return; // your move, or the table is still moving
    if (timedOut) {
      const miss = missTurn(missed);
      [missed, mine] = [miss.auto ? 0 : miss.missed, miss.auto];
      botAt = performance.now(); // play at once, the clock already ran
    }
    if (!botAt) botAt = performance.now() + thinkMs(Math.random);
    if (performance.now() < botAt) return;
    botAt = 0;
    deadline = null;
    const before = game;
    const play = botPlay(game, actor, Math.random, level, reads, styles[actor]);
    const next = applyPlay(game, actor, play, Math.random)!;
    countBlocks(game, actor, next);
    game = next;
    show();
    moods(before, actor, play);
  }, 100);
}
if (params.has('demo')) startOffline('hard', params.get('demo') === 'auto');

// Development only: reach the table from the browser console (and tools/shot.mjs `eval:` steps).
if (import.meta.env.DEV)
  Object.assign(window, {
    dev: { board, controls, players, pile, ui, cardTexture, effects, preview, kills },
  });
