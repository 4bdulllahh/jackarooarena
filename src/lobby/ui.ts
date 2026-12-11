// The menu and lobby: a window in the middle of the screen over the majlis (main.ts shows and
// hides it). Also the turn bar, the match end stats and the networking.
import { LEVELS, type Level } from '../domain/bot';
import { type ColorId, MARBLE_COLORS, colorHex, colorLabel, isColor, resolveColors } from '../domain/colors';
import { cardName } from '../domain/cards';
import type { LogEntry, Play } from '../domain/game';
import {
  BOARDS,
  type BoardId,
  MAX_NAME,
  RESTS,
  type Rest,
  LOOKS,
  type LookKind,
  type Looks,
  TRAILS,
  type Trail,
  cleanLooks,
  isTrail,
} from '../domain/lobby';
import { BOARD_STYLES } from '../scene/boards';
import {
  CARD_STYLES,
  CARD_STYLE_NAMES,
  type CardStyle,
  cardThumb,
  isCardStyle,
  setCardStyle,
} from '../scene/cards';
import { type Stats, leader, mvpScore } from '../domain/stats';
import { RULES, logLine } from './rules';
import { isRoomCode } from '../domain/roomCode';
import { type ChatId, type ReactionId, isChat, reactionLabel } from '../domain/taunts';

interface LobbyView {
  seats: ({ name: string; you: boolean; trail?: string | null; looks?: Looks; ready?: boolean } | null)[];
  spectators: string[];
  hostSeat: number;
  isHost: boolean;
  /** Your seat, or -1 while you watch. */
  you: number;
  started: boolean;
  settings: { bots: Level; board: BoardId; rest: Rest; history: boolean; locked?: boolean };
  colors: ColorId[];
}

export interface GameView {
  marbles: number[];
  hand: number[];
  handSizes: number[];
  turn: number;
  pending: { kind: string; by?: number; victim?: number } | null;
  winner: 0 | 1 | null;
  lastDiscard: number | null;
  /** Every play so far (missing from servers older than round 4). */
  log?: LogEntry[];
  logged?: number;
  deadline: number | null;
  plays: Play[];
  /** Seats on autoplay. */
  auto: boolean[];
  stats: Stats;
  /** How long the match took, once it is won. */
  matchMs: number | null;
}

const TEAM = ['A', 'B', 'A', 'B'];

export interface TableHooks {
  /** Your seat once you have one (0-3), or -1 while you watch. */
  onSeat(seat: number): void;
  /** Every game update from the server. */
  onGame(view: GameView): void;
  /** Who sits where (bots too), for the name tags. */
  onNames(names: string[]): void;
  /** The trail look each seat picked in Settings (null: a surprise mix every move). */
  onTrails(trails: (string | null)[]): void;
  /** Someone watching reacted (their name and the reaction's words). */
  onReact(name: string, label: string): void;
  /** Your partner (or you) pinged a spot on the board. */
  onPing(seat: number, x: number, z: number): void;
  /** Play again: the table goes back behind the menu for the next match's setup. */
  onBackToSetup(): void;
  /** A match is about to start: show 3, 2, 1 for `ms`. */
  onCountdown(ms: number): void;
  /** Each seat's looks (finish, ...), in seat order. */
  onLooks(looks: Looks[]): void;
  /** A look was picked in Customise: show it on the big marble. */
  previewLook(kind: LookKind, value: string): void;
  /** A trail was picked in Customise: play it on the big marble. */
  previewTrail(trail: Trail | null): void;
  /** The room's board look and where waiting marbles rest (the host's picks). */
  onLook(board: BoardId, rest: Rest): void;
  /** Every seat's marble colour. */
  onColors(colors: ColorId[]): void;
  /** Someone threw a taunt. */
  onTaunt(seat: number, id: ChatId): void;
  /** You are a red Q's victim: the attacker is hovering your card at this index (null: none). */
  onPeek(index: number | null): void;
  /** Start (or restart) a game against bots on this device. */
  onBots(level: Level): void;
}

const LEVEL_CHOICES: [string, Level][] = LEVELS.map((l) => [l[0]!.toUpperCase() + l.slice(1), l]);
const BOARD_CHOICES: [string, BoardId][] = BOARDS.map((b) => [BOARD_STYLES[b].label, b]);
const LOOK_TITLES: Record<LookKind, string> = {
  finish: 'Marble finish',
  home: 'Home celebration',
  pose: 'Victory pose',
  kill: 'Kill animation',
};
/** Display names where a look's id isn't the name. */
const LOOK_NAMES: Record<string, string> = {
  surprise: 'Surprise me',
  stomp: 'Camel Stomp',
  slipper: 'The Slipper',
  puff: 'Bakhoor Puff',
  cannon: 'Iftar Cannon',
  pestle: 'Mortar & Pestle',
  quicksand: 'Quicksand',
  sinkhole: 'Sinkhole',
  steam: 'Qahwa Steam',
  lanterns: 'Sky Lanterns',
  petals: 'Rose Petals',
};
const QH = 24; // the queen of hearts and king of spades show off each card design (cardOf in domain/cards)
const KS = 12;
const REST_CHOICES: [string, Rest][] = [
  ['Rim', 'rim'],
  ['Box', 'box'],
  ['Suit', 'suit'],
];

/** A row of side-by-side choices (radio buttons); the picked one is brass. */
function choiceRow<T>(
  id: string,
  options: [string, T][],
  current: T,
  pick: (value: T) => void,
  enabled: boolean,
  swatch?: (value: T) => string,
) {
  document.getElementById(id)!.replaceChildren(
    ...options.map(([label, value]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(value === current));
      button.textContent = label;
      if (swatch) button.prepend(Object.assign(document.createElement('i'), { className: 'swatch' }));
      button.querySelector('i')?.style.setProperty('--swatch', swatch!(value));
      button.disabled = !enabled;
      button.onclick = () => pick(value);
      return button;
    }),
  );
}

export function startLobbyUi(
  root: HTMLElement,
  hooks: TableHooks,
): {
  play(play: Play): void;
  taunt(id: ChatId): void;
  /** A watcher's reaction, seen by everyone. */
  react(id: ReactionId): void;
  /** Ping a spot on the board for your partner (offline: just for you). */
  ping(x: number, z: number): void;
  menu(): void;
  local(view: GameView): void;
  /** The turn bar shows this update (called once the table has played it out). */
  render(view: GameView): void;
  autoplay(on: boolean): void;
  peek(index: number): void;
  /** The match is over: the end screen. */
  showEnd(): void;
} {
  const codeFromUrl = location.pathname.slice(1).toUpperCase();
  root.innerHTML = `
    <section id="home">
      <h1><img src="/logo.jpg" alt="" width="132" height="132" /><span>JackarooArena</span></h1>
      <div class="big" id="big">
        <button type="button" data-go="entry" id="go-play"><strong>Play online</strong><small>Create a room or join a friend's</small></button>
        <button type="button" data-go="bots" id="go-bots"><strong>Play with bots</strong><small>Easy to hard, or adaptive</small></button>
      </div>
      <button type="button" id="resume" hidden>Back to the game</button>
      <button type="button" id="rematch" hidden>Rematch</button>
      <button type="button" id="leave" hidden>Back to start menu</button>
      <button type="button" id="copy-game" hidden>Copy room link</button>
      <div id="pause-panel" hidden></div>
      <div class="small">
        <button type="button" id="go-rules" data-go="rules">How to play</button>
        <button type="button" data-go="settings" id="go-settings">Settings</button>
        <button type="button" disabled id="chaos">Chaos (soon)</button>
      </div>
    </section>
    <section id="bots" hidden>
      <h2>Play with bots</h2>
      <div class="setting"><span id="pick-level-label">Bots</span><div class="choice" id="pick-level" role="radiogroup" aria-labelledby="pick-level-label"></div></div>
      <p class="center" id="level-note"></p>
      <p class="center" id="look-note">Your marbles and the board are in Customise.</p>
      <button type="button" id="bots-start">Start game</button>
      <button type="button" data-go="home">Back</button>
    </section>
    <section id="rules" hidden>
      <h2>How to play</h2>
      <dl id="rules-list">${RULES.map(([title, text]) => `<dt>${title}</dt><dd>${text}</dd>`).join('')}</dl>
      <button type="button" data-go="home">Back</button>
    </section>
    <form id="entry" hidden>
      <h2>Play online</h2>
      <input id="name" maxlength="${MAX_NAME}" aria-label="Your name" placeholder="Your name" autocomplete="nickname" />
      <button type="button" id="create">Create room</button>
      <p class="center or">or join a friend's room</p>
      <div class="join-row">
        <input id="code" aria-label="Room code or link" placeholder="Code or link" autocomplete="off" spellcheck="false" />
        <button type="submit" id="join">Join room</button>
      </div>
      <button type="button" data-go="home">Back</button>
    </form>
    <section id="settings" hidden>
      <h2>Settings</h2>
      <div id="settings-controls">
      <label>Master <input type="range" id="volume-master" min="0" max="100" step="5" /></label>
      <label>Effects <input type="range" id="volume-effects" min="0" max="100" step="5" /></label>
      <label>Taunts <input type="range" id="volume-taunts" min="0" max="100" step="5" /></label>
      <div class="setting"><span id="graphics-label">Graphics</span><div class="choice" id="graphics" role="radiogroup" aria-labelledby="graphics-label"></div></div>
      </div>
      <button type="button" data-go="home">Back</button>
    </section>
    <section id="room" hidden>
      <h2>Your room</h2>
      <p class="center">Room code <strong id="room-code"></strong>: send it, or the link, to your friends.</p>
      <button type="button" id="copy">Copy link</button>
      <div id="seats" aria-label="Seats round the table"></div>
      <div id="watchers"></div>
      <p class="center" id="move-hint" hidden></p>
      <button type="button" id="kick" hidden></button>
      <div id="room-settings">
        <div class="setting"><span id="bots-label">Bots</span><div class="choice" id="bot-level" role="radiogroup" aria-labelledby="bots-label"></div></div>
        <div class="setting"><span id="locked-label">Room</span><div class="choice" id="locked" role="radiogroup" aria-labelledby="locked-label"></div></div>
        <div class="setting"><span id="history-label">Move history</span><div class="choice" id="history" role="radiogroup" aria-labelledby="history-label"></div></div>
      </div>
      <p class="center" id="ready-count"></p>
      <button type="button" id="ready" hidden>Ready</button>
      <button type="button" id="start" hidden>Start game</button>
      <p id="wait" hidden>Waiting for the host</p>
      <button type="button" id="leave-room">Leave room</button>
    </section>
    <p id="message" role="alert"></p>`;

  // Customise: one scrolling panel left of the window while you set up a game (Play online, Play
  // with bots, the room): your marble colour and trail, the board and where marbles wait.
  const customise = document.createElement('aside');
  customise.id = 'customise';
  customise.setAttribute('aria-label', 'Customise');
  customise.innerHTML = `
    <h2>Customise</h2>
    <div id="marble-view"></div>
    <div class="row"><span id="colors-label">Marble colour <em id="color-name"></em></span><div id="colors" role="radiogroup" aria-labelledby="colors-label"></div></div>
    <div class="row"><span id="trails-label">Marble trail</span><div class="choice wrap" id="trails" role="radiogroup" aria-labelledby="trails-label"></div></div>
    ${(Object.keys(LOOKS) as LookKind[])
      .map(
        (k) =>
          `<div class="row"><span id="look-${k}-label">${LOOK_TITLES[k]}</span><div class="choice wrap" id="look-${k}" role="radiogroup" aria-labelledby="look-${k}-label"></div></div>`,
      )
      .join('')}
    <div class="row"><span id="board-label">Board design <em id="board-lock" hidden>the host picks</em></span><div class="choice wrap" id="board-style" role="radiogroup" aria-labelledby="board-label"></div></div>
    <div class="row"><span id="rest-label">Marbles wait</span><div class="choice" id="rest-style" role="radiogroup" aria-labelledby="rest-label"></div></div>`;
  root.after(customise);
  // Card design: a panel right of the window. Only you see your pick (the backs never change).
  const cardPanel = document.createElement('aside');
  cardPanel.id = 'card-design';
  cardPanel.setAttribute('aria-label', 'Card design');
  cardPanel.innerHTML = `<h2 id="card-design-label">Card design</h2><div id="card-styles" role="radiogroup" aria-labelledby="card-design-label"></div>`;
  customise.after(cardPanel);
  const myCards = (): CardStyle => {
    const v = localStorage.getItem('cards');
    return isCardStyle(v) ? v : 'classic';
  };
  const renderCards = () =>
    cardPanel.querySelector('#card-styles')!.replaceChildren(
      ...CARD_STYLES.map((style) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('role', 'radio');
        button.setAttribute('aria-checked', String(style === myCards()));
        const label = CARD_STYLE_NAMES[style];
        const pics = (thumbs[style] ??= [QH, KS].map((c) => cardThumb(c, style)));
        button.innerHTML = `<span class="pair">${pics.map((src) => `<img alt="" src="${src}" />`).join('')}</span><span>${label}</span>`;
        button.onclick = () => {
          localStorage.setItem('cards', style);
          setCardStyle(style);
          renderCards();
        };
        return button;
      }),
    );
  const thumbs: Partial<Record<CardStyle, string[]>> = {};
  setCardStyle(myCards());
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const SCREENS = ['home', 'entry', 'bots', 'settings', 'rules', 'room'];
  let screen = 'home';
  const showCustomise = () => {
    customise.hidden = cardPanel.hidden = !$('game').hidden || !['entry', 'room', 'bots'].includes(screen);
    if (!cardPanel.hidden && !cardPanel.querySelector('button')) renderCards(); // thumbnails on first show
  };
  function show(next: string) {
    screen = next;
    for (const s of SCREENS) $(s).hidden = s !== next;
    showCustomise();
    if (next !== 'home') queueMicrotask(renderLook); // after setup: it reads state declared below
    say('');
    $(next).querySelector<HTMLElement>('input, button:not(:disabled):not([hidden])')?.focus();
  }
  for (const button of root.querySelectorAll<HTMLElement>('[data-go]'))
    button.onclick = () => show(button.dataset.go!);
  // Esc steps back to the main screen; the page then leaves Esc alone (preventDefault).
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || screen === 'home' || screen === 'room') return;
    e.preventDefault();
    show('home');
  });

  const nameInput = $<HTMLInputElement>('name');
  nameInput.value = localStorage.getItem('name') ?? '';
  const say = (text: string) => ($('message').textContent = text);
  show('home');
  // A room link opens straight on the Play online screen with its code filled in.
  const codeInput = $<HTMLInputElement>('code');
  if (isRoomCode(codeFromUrl)) {
    codeInput.value = codeFromUrl;
    show('entry');
  }

  let socket: WebSocket | null = null;
  let sentLook = false;
  let lobby: LobbyView | null = null;
  let game: GameView | null = null;
  const send = (msg: object) => socket?.send(JSON.stringify(msg));
  // Your marble trail look: Surprise me (a new mix every move) or one fixed look, kept on this device.
  const myTrail = (): Trail | null => {
    const saved = localStorage.getItem('trail');
    return isTrail(saved) ? saved : null;
  };
  const TRAIL_CHOICES: [string, Trail | null][] = [
    ['Surprise me', null],
    ...TRAILS.map((t): [string, Trail] => [t[0]!.toUpperCase() + t.slice(1), t]),
  ];
  const renderTrails = () =>
    choiceRow(
      'trails',
      TRAIL_CHOICES,
      myTrail(),
      (t) => {
        if (t) localStorage.setItem('trail', t);
        else localStorage.removeItem('trail');
        renderTrails();
        hooks.previewTrail(t);
        if (socket) rejoin();
        else hooks.onTrails([myTrail(), null, null, null]); // a game against bots: you are seat 0
      },
      true,
    );
  renderTrails();
  // Your other looks (finish, ...): kept on this device, everyone at the table sees them.
  const myLooks = (): Looks => {
    try {
      return cleanLooks(JSON.parse(localStorage.getItem('looks') ?? '{}'));
    } catch {
      return {}; // a broken saved value: the usual looks
    }
  };
  const renderLooks = () => {
    for (const kind of Object.keys(LOOKS) as LookKind[]) {
      const options = LOOKS[kind].map((v): [string, string] => [
        LOOK_NAMES[v] ?? v[0]!.toUpperCase() + v.slice(1),
        v,
      ]);
      choiceRow(
        `look-${kind}`,
        options,
        myLooks()[kind] ?? LOOKS[kind][0],
        (v) => {
          localStorage.setItem('looks', JSON.stringify({ ...myLooks(), [kind]: v }));
          renderLooks();
          hooks.previewLook(kind, v);
          if (socket) rejoin();
          else hooks.onLooks([myLooks(), {}, {}, {}]);
        },
        true,
      );
    }
  };
  renderLooks();
  hooks.onLooks([myLooks(), {}, {}, {}]);
  // Tell the room your name and looks (joining again with the same id only updates them).
  const rejoin = () => {
    if (socket?.readyState === WebSocket.OPEN)
      socket.send(
        JSON.stringify({
          t: 'join',
          name: nameInput.value.trim(),
          trail: myTrail(),
          color: myColor(),
          looks: myLooks(),
        }),
      );
  };

  // Your marble colour: 20 swatches, each pair of opposites stacked. One someone else at the table
  // has is In use. Against bots you are seat 0 and the bots take what is left.
  const myColor = (): ColorId | null => {
    const saved = localStorage.getItem('color');
    return isColor(saved) ? saved : null;
  };
  const colorsNow = (): ColorId[] => lobby?.colors ?? resolveColors([myColor()]);
  function renderColors() {
    const mine = colorsNow()[Math.max(0, lobby?.you ?? 0)]!;
    const taken = new Set(lobby?.seats.flatMap((s, i) => (s && !s.you ? [lobby!.colors[i]!] : [])) ?? []);
    $('color-name').textContent = colorLabel(mine);
    $('colors').replaceChildren(
      ...MARBLE_COLORS.map(({ id, label, hex }) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('role', 'radio');
        button.setAttribute('aria-checked', String(id === mine));
        button.style.setProperty('--swatch', hex);
        button.disabled = taken.has(id);
        button.title = taken.has(id) ? `${label}: in use` : label;
        button.setAttribute('aria-label', button.title);
        button.onclick = () => {
          localStorage.setItem('color', id);
          if (socket) rejoin();
          else hooks.onColors(colorsNow());
          renderColors();
        };
        return button;
      }),
    );
  }
  renderColors();
  hooks.onColors(colorsNow());
  const nameOf = (seat: number) => lobby?.seats[seat]?.name ?? `Bot (${colorLabel(colorsNow()[seat]!)})`;

  function connect(code: string) {
    const name = nameInput.value.trim();
    localStorage.setItem('name', name);
    history.replaceState(null, '', `/${code}`);
    $('room-code').textContent = code;
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
    socket = new WebSocket(`${protocol}://${location.host}/api/rooms/${code}/ws`);
    socket.onopen = () =>
      socket!.send(
        JSON.stringify({
          t: 'join',
          name,
          id: localStorage.getItem(`id:${code}`),
          trail: myTrail(),
          color: myColor(),
          looks: myLooks(),
        }),
      );
    socket.onclose = () => {
      say('Connection lost. Reconnecting...');
      setTimeout(() => connect(code), 2000);
    };
    socket.onmessage = (event) => {
      const msg = JSON.parse(String(event.data)) as { t: string; id?: string; message?: string } & LobbyView &
        GameView;
      if (msg.t === 'welcome') {
        localStorage.setItem(`id:${code}`, msg.id!);
        if ($('room').hidden) show('room');
        say('');
      } else if (msg.t === 'error') say(msg.message!);
      else if (msg.t === 'lobby') {
        // A new room takes its host's board picks once.
        if (msg.isHost && !msg.started && !sentLook) {
          sentLook = true;
          for (const [key, list, fallback] of [
            ['board', BOARDS, 'rosewood'],
            ['rest', RESTS, 'rim'],
          ] as const)
            send({ t: 'setting', key, value: saved<string>(key, list, fallback) });
        }
        renderSeats((lobby = msg));
        renderColors();
        hooks.onColors(msg.colors);
        hooks.onNames([0, 1, 2, 3].map(nameOf));
        hooks.onTrails(msg.seats.map((s) => s?.trail ?? null));
        hooks.onLooks(msg.seats.map((s) => s?.looks ?? {}));
        hooks.onSeat(msg.you);
      } else if (msg.t === 'react') {
        const r = msg as unknown as { name: string; id: unknown };
        const label = reactionLabel(r.id);
        if (label) hooks.onReact(r.name, label);
      } else if (msg.t === 'ping') {
        const p = msg as unknown as { seat: number; x: number; z: number };
        hooks.onPing(p.seat, p.x, p.z);
      } else if (msg.t === 'kicked') {
        // Removed by the host: stop reconnecting and go back to the start.
        socket!.onclose = null;
        socket = null;
        lobby = null;
        history.replaceState(null, '', '/');
        show('home');
        say('The host removed you from the room.');
      } else if (msg.t === 'countdown') {
        hooks.onCountdown((msg as unknown as { ms: number }).ms);
      } else if (msg.t === 'taunt') {
        const t = msg as unknown as { seat: number; id: unknown };
        if (isChat(t.id)) hooks.onTaunt(t.seat, t.id);
      } else if (msg.t === 'peek') {
        const index = (msg as unknown as { index: unknown }).index;
        hooks.onPeek(typeof index === 'number' && index >= 0 ? index : null);
      } else if (msg.t === 'game') {
        game = msg; // the turn bar follows once the table has shown it (render)
        hooks.onGame(msg);
      }
    };
  }

  // The host moves people: tap a player (a seat 0-3, or 4 + their place among the watchers), then
  // a seat to move or swap them there, or the watchers box to make them watch.
  let picked: number | null = null;
  // Anyone (host too) taps an empty seat: it lights up and asks "Switch seats?"; a second tap sits.
  let confirm: number | null = null;
  function renderSeats(view: LobbyView) {
    const canMove = view.isHost && !view.started;
    // Everyone else can take an empty seat, or get up to watch.
    const canSit = !view.isHost && !view.started;
    if (!canMove) picked = null;
    if (view.started || (confirm !== null && view.seats[confirm])) confirm = null;
    const pick = (slot: number, filled: boolean) => {
      if (picked === null) picked = filled ? slot : null;
      else {
        if (picked !== slot) send({ t: 'move', from: picked, to: slot < 4 ? slot : -1 });
        picked = null;
      }
      renderSeats(view);
    };
    const slot = (i: number, name: string | null, note: string) => {
      const empty = i < 4 && name === null && !view.started;
      const sitAt = canSit && i === 99 && view.you >= 0 ? -1 : null;
      const el = document.createElement(canMove || empty || sitAt !== null ? 'button' : 'div');
      el.className = 'slot';
      if (el instanceof HTMLButtonElement) {
        el.type = 'button';
        el.onclick = () => {
          if (empty && picked === null) {
            if (confirm === i) send({ t: 'sit', to: i });
            confirm = confirm === i ? null : i;
            return renderSeats(view);
          }
          confirm = null;
          if (canMove) pick(i, name !== null);
          else if (sitAt !== null) send({ t: 'sit', to: sitAt });
        };
      }
      // The host drags anyone onto a seat (swapping) or onto Watching.
      if (canMove && name !== null) {
        el.draggable = true;
        el.ondragstart = (e) => e.dataTransfer?.setData('text/plain', String(i));
      }
      if (canMove && (i < 4 || i === 99)) {
        el.ondragover = (e) => {
          e.preventDefault();
          el.toggleAttribute('data-over', true);
        };
        el.ondragleave = () => el.toggleAttribute('data-over', false);
        el.ondrop = (e) => {
          e.preventDefault();
          const from = Number(e.dataTransfer?.getData('text/plain'));
          picked = confirm = null;
          if (Number.isInteger(from) && from !== i) send({ t: 'move', from, to: i < 4 ? i : -1 });
          renderSeats(view);
        };
      }
      el.toggleAttribute('data-picked', picked === i);
      el.toggleAttribute('data-confirm', confirm === i);

      const who = document.createElement('strong');
      who.textContent = name ?? (view.started ? 'Bot' : 'Empty seat');
      const small = document.createElement('small');
      small.textContent =
        confirm !== i ? note : view.you >= 0 ? 'Switch seats? Tap again' : 'Sit here? Tap again';
      el.append(who, small);
      return el;
    };
    const table = document.createElement('div');
    table.className = 'table';
    $('seats').replaceChildren(
      table,
      ...view.seats.map((seat, i) => {
        const note = `Team ${TEAM[i]}${seat?.you ? ', you' : ''}${i === view.hostSeat ? ', host' : ''}${seat?.ready && !view.started ? ', ready' : ''}`;
        const el = slot(i, seat?.name ?? null, note);
        el.toggleAttribute('data-ready', Boolean(seat?.ready));
        el.dataset.seat = String(i);
        el.style.setProperty('--dot', colorHex(view.colors[i]!));
        return el;
      }),
    );
    const title = slot(99, null, view.spectators.length ? 'Watching' : 'Nobody is watching');
    title.querySelector('strong')!.textContent =
      (canMove && picked !== null && picked < 4) || (canSit && view.you >= 0) ? 'Watch instead' : '';
    $('watchers').replaceChildren(
      title,
      ...view.spectators.map((name, i) =>
        slot(4 + i, name, view.you < 0 && view.isHost ? 'host' : 'watching'),
      ),
    );
    $('move-hint').hidden = !canMove && !canSit;
    $('move-hint').textContent = canSit
      ? 'Tap an empty seat to sit there.'
      : picked === null
        ? 'Drag a player to a seat, or tap a player then a seat.'
        : 'Now tap a seat, or Watch instead.';
    // Room settings: the host picks, everyone else sees what was picked.
    const choices = <T>(id: string, options: [string, T][], current: T, key: string) =>
      choiceRow(id, options, current, (value) => send({ t: 'setting', key, value }), canMove);
    choices('bot-level', LEVEL_CHOICES, view.settings.bots, 'bots');
    renderLook();
    choices(
      'history',
      [
        ['On', true],
        ['Off', false],
      ],
      view.settings.history,
      'history',
    );
    choices(
      'locked',
      [
        ['Open', false],
        ['Locked', true],
      ],
      view.settings.locked ?? false,
      'locked',
    );
    // The host taps someone, then can remove them from the room for good.
    const target =
      picked === null
        ? null
        : picked < 4
          ? view.seats[picked]
          : { you: false, name: view.spectators[picked - 4] };
    $('kick').hidden = !view.isHost || !target || target.you;
    $('kick').textContent = `Remove ${target?.name ?? ''} from the room`;
    $('kick').onclick = () => {
      send({ t: 'kick', slot: picked });
      picked = null;
    };
    $('room-settings').hidden = view.started;
    $('log').hidden = !view.settings.history;
    $('start').hidden = view.started || !view.isHost;
    // Ready: every seated person presses it; empty seats are bots. The host starts once all are.
    const seated = view.seats.filter((s) => s !== null);
    const ready = seated.filter((s) => s.ready).length;
    const me = view.seats[view.you];
    $('ready').hidden = view.started || !me;
    $('ready').textContent = me?.ready ? 'Not ready' : 'Ready';
    $('ready').toggleAttribute('data-on', Boolean(me?.ready));
    $('ready-count').hidden = view.started;
    $('ready-count').textContent = `${ready}/${seated.length} ready`;
    $<HTMLButtonElement>('start').disabled = ready < seated.length;
    $('start').title = ready < seated.length ? 'Waiting for everyone to be ready' : '';
    $('wait').hidden = view.started || view.isHost;
  }

  function renderGame(view: GameView) {
    $('game').hidden = false;
    // In a game the window is a pause menu: no Play or Chaos, a way back to the table instead.
    $('big').hidden = $('chaos').hidden = true;
    // The pause menu holds the sound and graphics controls itself, plus the room link when online.
    $('pause-panel').append($('settings-controls'));
    $('pause-panel').hidden = false;
    showCustomise();
    $('go-settings').hidden = true;
    $('copy-game').hidden = socket === null;
    const over = view.winner !== null;
    $('resume').hidden = over;
    $('rematch').hidden = !over || !lobby?.isHost;
    $('leave').hidden = false;
    if ($('leave').dataset.sure === undefined)
      $('leave').textContent = over ? 'Back to start menu' : 'Quit game';
    if (!over) end.hidden = true;
    renderTurn();
  }

  // The end screen: who won, big; the match board (who did best at what, with badges) in the middle
  // and your own numbers beside it; then Play again or back to the start.
  const end = document.createElement('section');
  end.id = 'end';
  end.hidden = true;
  end.innerHTML = `
    <h2 id="end-title"></h2>
    <p id="end-sub"></p>
    <div class="boards">
      <div class="board"><h3>Match</h3><dl id="end-game"></dl></div>
      <div class="board" id="end-you-board"><h3>You</h3><dl id="end-you"></dl><div id="end-badges"></div></div>
    </div>
    <div class="end-buttons">
      <button type="button" id="end-again">Play again</button>
      <button type="button" id="end-leave">Back to start menu</button>
    </div>`;
  document.body.append(end);
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  /** Each badge goes to whoever did most of one thing (the winning team first on a tie). */
  const BADGES: [badge: string, line: string, pick: (s: Stats) => number[], unit: [string, string]][] = [
    ['MVP', 'MVP', (s) => [0, 1, 2, 3].map((p) => mvpScore(s, p)), ['point', 'points']],
    ['Butcher', 'Most kills', (s) => s.kills, ['kill', 'kills']],
    ['The Wall', 'Most blocks', (s) => s.blocks ?? [], ['block', 'blocks']],
    ['Menace', 'Most ragebaits', (s) => s.ragebaits ?? [], ['ragebait', 'ragebaits']],
    ['Trickster', 'Most swaps', (s) => s.swaps ?? [], ['swap', 'swaps']],
    ['Arsonist', 'Most burned', (s) => s.burned, ['card', 'cards']],
    ['Marathon', 'Longest move', (s) => s.longest, ['hole', 'holes']],
  ];
  const pairs = (rows: [string, string, string?][]) =>
    rows.flatMap(([label, value, badge]) => {
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = value;
      if (badge) dd.append(Object.assign(document.createElement('em'), { textContent: badge }));
      return [dt, dd];
    });
  function showEnd(view: GameView) {
    if (view.winner === null) return;
    const you = lobby?.you ?? 0;
    const stats = view.stats;
    const winners = [view.winner, view.winner + 2];
    $('end-title').textContent = `Team ${TEAM[view.winner]} wins!`;
    end.style.setProperty('--team', colorHex(colorsNow()[view.winner]!));
    end.dataset.won = String(you >= 0 && view.winner === you % 2);
    $('end-sub').textContent =
      you < 0
        ? `${winners.map(nameOf).join(' and ')} take it.`
        : view.winner === you % 2
          ? `You and ${nameOf((you + 2) % 4)} take it. Well played!`
          : `${winners.map(nameOf).join(' and ')} take it. Next time.`;
    const rows: [string, string, string?][] = BADGES.map(([badge, line, pick, [one, many]]) => {
      const values = pick(stats);
      const p = leader(values, view.winner);
      return [
        line,
        p === null ? 'Nobody' : `${nameOf(p)} · ${count(values[p]!, one, many)}`,
        p === null ? undefined : badge,
      ];
    });
    if (view.matchMs !== null) {
      const s = Math.round(view.matchMs / 1000);
      rows.push(['Match time', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`]);
    }
    $('end-game').replaceChildren(...pairs(rows));
    $('end-you-board').hidden = you < 0;
    if (you >= 0) {
      const mine = (values: number[] | undefined) => values?.[you] ?? 0;
      $('end-you').replaceChildren(
        ...pairs([
          ['Kills', String(mine(stats.kills))],
          ['Marbles home', String(mine(stats.home))],
          ['Blocks', String(mine(stats.blocks))],
          ['Swaps', String(mine(stats.swaps))],
          ['Ragebaits', String(mine(stats.ragebaits))],
          ['Cards burned', String(mine(stats.burned))],
          ['Longest move', count(mine(stats.longest), 'hole', 'holes')],
        ]),
      );
      const earned = BADGES.filter(([, , pick]) => leader(pick(stats), view.winner) === you).map(([b]) => b);
      $('end-badges').replaceChildren(
        ...(earned.length ? earned : ['No badge this time']).map((b) =>
          Object.assign(document.createElement('span'), {
            textContent: b,
            className: earned.length ? 'badge' : 'none',
          }),
        ),
      );
    }
    end.hidden = false;
  }
  // Play again: back to the room (online: seats, looks, Ready, then the host starts) or to the
  // Play with bots setup. The first one to press it turns the room back into a lobby for everyone.
  $('end-again').onclick = () => {
    end.hidden = true;
    $('game').hidden = true;
    hooks.onBackToSetup();
    if (socket) {
      send({ t: 'again' });
      show('room');
    } else {
      renderBots();
      show('bots');
    }
  };
  $('end-leave').onclick = () => location.assign('/');

  let shown: GameView | null = null; // what the table shows now (behind `game` while it plays out)
  let logged = -1;
  /** The move log under the turn bar (opens on hover): newest first, kills in red. */
  function renderLog() {
    const log = shown?.log ?? [];
    const count = shown?.logged ?? log.length;
    if (count === logged) return;
    logged = count;
    $('log').replaceChildren(
      ...log
        .map((entry) => {
          const li = document.createElement('li');
          li.textContent = logLine(entry, entry.by === lobby?.you ? 'You' : nameOf(entry.by), (seat) =>
            colorLabel(colorsNow()[seat]!).toLowerCase(),
          );
          li.style.setProperty('--dot', colorHex(colorsNow()[entry.by]!));
          if (entry.killed.length) li.dataset.kill = '';
          return li;
        })
        .reverse(),
    );
  }

  function renderTurn() {
    if (!shown) return;
    renderLog();
    const last = shown.lastDiscard === null ? '' : ` · last card: ${cardName(shown.lastDiscard)}`;
    const bar = $('game');
    if (shown.winner !== null) {
      const you = lobby?.you ?? 0;
      const won = shown.winner === you % 2;
      bar.dataset.state = won || you < 0 ? 'won' : 'lost';
      $('turn').textContent =
        you < 0 ? `Team ${TEAM[shown.winner]} wins!` : won ? 'Your team wins!' : 'The other team wins.';
      return;
    }
    const actor = shown.pending?.kind === 'pick' ? shown.pending.by! : shown.turn;
    bar.dataset.state = actor === lobby?.you ? 'mine' : 'other';
    bar.style.setProperty('--seat', colorHex(colorsNow()[actor]!));
    $('turn').textContent = `${actor === lobby?.you ? 'Your turn' : `${nameOf(actor)} is playing`}${last}`;
  }
  setInterval(renderTurn, 500);

  function named(): boolean {
    if (nameInput.value.trim()) return true;
    say('Type your name first.');
    nameInput.focus();
    return false;
  }

  async function roomExists(code: string): Promise<boolean> {
    const res = await fetch(`/api/rooms/${code}`).catch(() => null);
    if (!res?.ok) {
      say('Could not reach the server. Try again.');
      return false;
    }
    const info = (await res.json()) as { exists?: boolean };
    if (!info.exists) say('This room has closed. Make a new one from the start menu.');
    return Boolean(info.exists);
  }

  $('entry').onsubmit = async (event) => {
    event.preventDefault();
    if (!named()) return;
    if (!codeInput.value.trim()) return $('create').click(); // Enter with no code: make a room
    // A code, or a whole pasted link: the code is its last part.
    const code = codeInput.value.trim().replace(/\/+$/, '').split('/').pop()!.toUpperCase();
    if (!isRoomCode(code)) {
      say('Type the 4-letter room code, or paste the link.');
      return codeInput.focus();
    }
    if (await roomExists(code)) connect(code);
  };
  $('create').onclick = async () => {
    if (!named()) return;
    const res = await fetch('/api/rooms', { method: 'POST' }).catch(() => null);
    const body = ((await res?.json().catch(() => null)) ?? {}) as { code?: string; error?: string };
    if (body.code) connect(body.code);
    else say(body.error ?? 'Could not create a room.');
  };
  $('start').onclick = () => send({ t: 'start' });
  $('ready').onclick = () => send({ t: 'ready', on: !lobby?.seats[lobby.you]?.ready });
  // Board design and where marbles wait: yours against bots (kept on this device), the host's in a
  // room (everyone else sees it locked). The board behind the menu shows the pick at once.
  function renderLook() {
    const room = socket && lobby?.settings ? lobby : null;
    const can = !room || (room.isHost && !room.started);
    const look = room?.settings ?? {
      board: saved<BoardId>('board', BOARDS, 'rosewood'),
      rest: saved<Rest>('rest', RESTS, 'rim'),
    };
    const pick = (key: string) => (value: string) => {
      localStorage.setItem(key, value);
      if (room) send({ t: 'setting', key, value });
      renderLook();
    };
    const style = (b: BoardId) =>
      `linear-gradient(135deg, ${BOARD_STYLES[b].face} 50%, ${BOARD_STYLES[b].line} 50%)`;
    choiceRow('board-style', BOARD_CHOICES, look.board, pick('board'), can, style);
    choiceRow('rest-style', REST_CHOICES, look.rest, pick('rest'), can);
    $('board-lock').hidden = can;
    hooks.onLook(look.board, look.rest);
  }
  // Offline there is no server: the levels and Rematch start a new local game.
  let level: Level | null = null;
  // Play with bots: pick the level, board and where marbles wait (kept on this device), then start.
  function saved<T>(key: string, list: readonly T[], fallback: T): T {
    const v = localStorage.getItem(key) as T | null;
    return v !== null && list.includes(v) ? v : fallback;
  }
  const LEVEL_NOTES: Record<Level, string> = {
    easy: 'Relaxed bots that make plenty of mistakes.',
    medium: 'Decent bots with a few slips.',
    hard: 'Sharp bots that keep their marbles safe.',
    adaptive: 'Learns how you play as the match goes, and keeps it close.',
  };
  const renderBots = () => {
    const pick = saved<Level>('bots', LEVELS, 'medium');
    const set = (key: string) => (value: string) => {
      localStorage.setItem(key, value);
      renderBots();
    };
    choiceRow('pick-level', LEVEL_CHOICES, pick, set('bots'), true);
    $('level-note').textContent = LEVEL_NOTES[pick];
  };
  $<HTMLElement>('go-bots').addEventListener('click', renderBots);
  $('bots-start').onclick = () => hooks.onBots((level = saved<Level>('bots', LEVELS, 'medium')));
  // A fresh page leaves the room and resets the table. Mid-match, a second tap confirms the quit
  // and the server hands the seat to a bot; the page waits for the socket to close so it gets there.
  $('leave').onclick = () => {
    const quitting = game !== null && game.winner === null;
    if (quitting && $('leave').dataset.sure === undefined) {
      $('leave').dataset.sure = '';
      $('leave').textContent = 'Tap again to quit';
      return;
    }
    if (!quitting || !socket) return location.assign('/');
    send({ t: 'quit' });
    socket.onclose = () => location.assign('/');
    socket.close();
    setTimeout(() => location.assign('/'), 1500);
  };
  // Leaving before the start: a fresh page closes the socket and the server frees the seat.
  $('leave-room').onclick = () => location.assign('/');
  $('rematch').onclick = () => (level ? hooks.onBots(level) : send({ t: 'rematch' }));
  // Coming back to a room link you were already in: rejoin your seat straight away.
  if (isRoomCode(codeFromUrl) && nameInput.value && localStorage.getItem(`id:${codeFromUrl}`))
    void roomExists(codeFromUrl).then((ok) => ok && connect(codeFromUrl));
  $('copy').onclick = $('copy-game').onclick = () =>
    navigator.clipboard.writeText(location.href).then(() => say('Link copied.'));
  $('settings-controls').prepend($('mute')); // sound on or off sits with the volume sliders
  return {
    play: (play) => send({ t: 'play', play }),
    taunt: (id) => send({ t: 'taunt', id }),
    react: (id) => send({ t: 'react', id }),
    ping: (x, z) => (socket ? send({ t: 'ping', x, z }) : hooks.onPing(0, x, z)),
    autoplay: (on) => send({ t: 'auto', on }),
    peek: (index) => send({ t: 'peek', index }),
    showEnd: () => shown && showEnd(shown),
    menu: () => {
      delete $('leave').dataset.sure;
      if (game) renderGame(game);
      show('home');
    },
    render: (view) => renderGame((shown = view)),
    local: (view) => {
      lobby ??= {
        seats: [{ name: 'You', you: true }, null, null, null],
        spectators: [],
        hostSeat: 0,
        isHost: true,
        you: 0,
        started: true,
        settings: { bots: level ?? 'hard', board: 'rosewood', rest: 'rim', history: true },
        colors: resolveColors([myColor()]),
      };
      hooks.onColors(lobby.colors);
      game = view;
      hooks.onNames([0, 1, 2, 3].map(nameOf));
      hooks.onGame(view);
    },
  };
}
