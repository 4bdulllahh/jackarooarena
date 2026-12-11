// The pre-game room: 4 seats (0 and 2 are a team, 1 and 3 the other), spectators, a host, and a
// start. Joining fills the next free seat; once they are full (or the game has started) newcomers
// watch. Anyone takes an empty seat; only the host moves other people. The host picks the room settings.
// Pure functions so the Durable Object and tests share them.
import { LEVELS, type Level } from './bot';
import { type ColorId, isColor, resolveColors } from './colors';

export const MAX_NAME = 14;

/** Marble trail looks a player can pick in Settings (the scene draws them; see scene/effects.ts). */
export const TRAILS = [
  'whoosh',
  'sparkle',
  'dust',
  'comet',
  'stars',
  'bubbles',
  'embers',
  'ripples',
  'sparks',
  'leaves',
] as const;
export type Trail = (typeof TRAILS)[number];
export const isTrail = (v: unknown): v is Trail => TRAILS.includes(v as Trail);

/** Personal looks everyone at the table sees; each list's first entry is the usual look. */
export const LOOKS = {
  finish: ['swirl', 'glossy', 'matte', 'glass', 'metal', 'pearl'],
  pose: ['bounce', 'spin', 'dance', 'wave'],
  home: ['stars', 'fireworks', 'confetti', 'steam', 'lanterns', 'petals'],
  kill: ['surprise', 'stomp', 'pestle', 'slipper', 'puff', 'cannon', 'quicksand', 'sinkhole'],
} as const;
export type LookKind = keyof typeof LOOKS;
export type Looks = { [K in LookKind]?: (typeof LOOKS)[K][number] };
export type Finish = (typeof LOOKS)['finish'][number];
export type KillLook = (typeof LOOKS)['kill'][number];
export type HomeLook = (typeof LOOKS)['home'][number];
export type Pose = (typeof LOOKS)['pose'][number];

/** Only the looks that exist; anything else is dropped (the usual look). */
export function cleanLooks(raw: unknown): Looks {
  const out: Record<string, string> = {};
  if (raw && typeof raw === 'object')
    for (const [kind, list] of Object.entries(LOOKS)) {
      const v = (raw as Record<string, unknown>)[kind];
      if ((list as readonly unknown[]).includes(v)) out[kind] = v as string;
    }
  return out as Looks;
}

export interface Seat {
  id: string; // private player id, kept by the client to reconnect
  name: string;
  /** The trail look this player picked; missing means a new surprise mix every move. */
  trail?: Trail;
  /** The marble colour this player picked; missing means their seat's usual colour. */
  color?: ColorId;
  looks?: Looks;
}

/** Board looks (scene/boards.ts paints them); the layout is the same on all. */
export const BOARDS = ['rosewood', 'marble', 'ebony', 'oak', 'walnut', 'jade'] as const;
export type BoardId = (typeof BOARDS)[number];

/** Where marbles wait before they come out: a slot along the rim, a box of 4, or inside a card suit. */
export const RESTS = ['rim', 'box', 'suit'] as const;
export type Rest = (typeof RESTS)[number];

/** What the host picks for the room. */
export interface RoomSettings {
  bots: Level; // how the bots in empty seats play
  board: BoardId;
  rest: Rest;
  history: boolean; // the move log on screen (the last 8 moves); off makes card counting harder
  locked: boolean; // nobody new can join (people already in can always come back)
}
export const DEFAULT_SETTINGS: RoomSettings = {
  bots: 'hard',
  board: 'rosewood',
  rest: 'rim',
  history: true,
  locked: false,
};

export interface Lobby {
  seats: (Seat | null)[];
  /** People watching. Missing in rooms saved before spectators existed. */
  spectators?: Seat[];
  host: string | null;
  started: boolean;
  /** Missing in rooms saved before room settings existed: the defaults. */
  settings?: Partial<RoomSettings>;
  /** Ids of seated players who pressed Ready (cleared for each new match). */
  ready?: string[];
  /** Ids the host removed: they can't come back. */
  banned?: string[];
}

/** The marble colour of every seat (bots included); a match keeps the colours it started with. */
export const seatColors = (lobby: Lobby): ColorId[] => resolveColors(lobby.seats.map((s) => s?.color));

export const settingsOf = (lobby: Lobby): RoomSettings => ({ ...DEFAULT_SETTINGS, ...lobby.settings });

/** The host changes a room setting, before the game starts. */
export function setSetting(lobby: Lobby, id: string, key: unknown, value: unknown): LobbyResult {
  if (lobby.host !== id) return { error: 'Only the host can change the room settings.' };
  if (lobby.started) return { error: 'The game has already started.' };
  const valid =
    (key === 'bots' && LEVELS.includes(value as Level)) ||
    (key === 'board' && BOARDS.includes(value as BoardId)) ||
    (key === 'rest' && RESTS.includes(value as Rest)) ||
    ((key === 'history' || key === 'locked') && typeof value === 'boolean');
  if (!valid) return { error: 'No such setting.' };
  return { ...lobby, settings: { ...settingsOf(lobby), [key as string]: value } };
}

export const newLobby = (): Lobby => ({
  seats: [null, null, null, null],
  spectators: [],
  host: null,
  started: false,
});

/** Trim and validate a player name. Returns null if it's empty or too long. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const name = raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .replace(/\s+/g, ' ');
  return name.length >= 1 && [...name].length <= MAX_NAME ? name : null;
}

export type LobbyResult = Lobby | { error: string };

const seatOf = (lobby: Lobby, id: string) => lobby.seats.findIndex((s) => s?.id === id);

const watching = (lobby: Lobby) => lobby.spectators ?? [];

/**
 * Join (or rejoin with a new name or trail look). Takes the first free seat, or watches if there is
 * none. An unknown trail is ignored (surprise mix).
 */
export function join(
  lobby: Lobby,
  id: string,
  rawName: unknown,
  rawTrail?: unknown,
  rawColor?: unknown,
  rawLooks?: unknown,
): LobbyResult {
  const name = cleanName(rawName);
  if (!name) return { error: `Pick a name of 1 to ${MAX_NAME} letters.` };
  if (lobby.banned?.includes(id)) return { error: 'The host removed you from this room.' };
  const known = seatOf(lobby, id) >= 0 || watching(lobby).some((s) => s.id === id);
  if (!known && settingsOf(lobby).locked) return { error: 'This room is locked. Ask the host to open it.' };
  const me: Seat = {
    id,
    name,
    ...(isTrail(rawTrail) && { trail: rawTrail }),
    ...(isColor(rawColor) && { color: rawColor }),
  };
  const looks = cleanLooks(rawLooks);
  if (Object.keys(looks).length) me.looks = looks;
  const seats = [...lobby.seats];
  let spectators = [...watching(lobby)];
  const mine = seatOf(lobby, id);
  const free = seats.indexOf(null);
  if (mine >= 0) seats[mine] = me;
  else if (spectators.some((s) => s.id === id)) spectators = spectators.map((s) => (s.id === id ? me : s));
  else if (!lobby.started && free >= 0) seats[free] = me;
  else spectators.push(me);
  return { ...lobby, seats, spectators, host: lobby.host ?? id };
}

/**
 * The host moves someone. `from` is a seat (0-3) or a spectator (4 + their place in the list);
 * `to` is a seat, where whoever sits there swaps places with them, or -1 for the spectators.
 */
export function move(lobby: Lobby, id: string, from: unknown, to: unknown): LobbyResult {
  if (lobby.host !== id) return { error: 'Only the host can move players.' };
  if (lobby.started) return { error: 'The game has already started.' };
  const seats = [...lobby.seats];
  const spectators = [...watching(lobby)];
  const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);
  if (!isInt(from) || !isInt(to) || from < 0 || from >= 4 + spectators.length || to < -1 || to > 3)
    return { error: 'No such seat.' };
  const who = from < 4 ? seats[from] : spectators[from - 4];
  if (!who) return { error: 'That seat is empty.' };
  if (from < 4) seats[from] = null;
  else spectators.splice(from - 4, 1);
  if (to === -1) spectators.push(who);
  else {
    const there = seats[to];
    seats[to] = who;
    if (there && from < 4) seats[from] = there;
    else if (there) spectators.push(there);
  }
  return { ...lobby, seats, spectators };
}

/** Anyone takes an empty seat for themselves (`to` 0-3), or gets up to watch (-1), before the start. */
export function sit(lobby: Lobby, id: string, to: unknown): LobbyResult {
  if (lobby.started) return { error: 'The game has already started.' };
  if (typeof to !== 'number' || !Number.isInteger(to) || to < -1 || to > 3) return { error: 'No such seat.' };
  const from = lobby.seats.findIndex((s) => s?.id === id);
  const watchAt = watching(lobby).findIndex((s) => s.id === id);
  if (from < 0 && watchAt < 0) return { error: 'Join the room first.' };
  if (to >= 0 && lobby.seats[to]) return { error: 'That seat is taken.' };
  if (to === from || (to === -1 && from < 0)) return lobby;
  // The same as the host moving you there; the seat is known to be empty.
  return withHost(move({ ...lobby, host: id }, id, from >= 0 ? from : 4 + watchAt, to), lobby.host);
}
const withHost = (r: LobbyResult, host: Lobby['host']): LobbyResult => ('error' in r ? r : { ...r, host });

/**
 * Leave. Before the start a seat frees up; spectators can always go. A player who quits a started
 * game (`quit`) gives up their seat too, and a bot takes it. The host role passes on.
 */
export function leave(lobby: Lobby, id: string, quit = false): Lobby {
  const spectators = watching(lobby).filter((s) => s.id !== id);
  const seats = lobby.started && !quit ? lobby.seats : lobby.seats.map((s) => (s?.id === id ? null : s));
  const stillIn = seats.some((s) => s?.id === id);
  const next = seats.find((s) => s)?.id ?? spectators[0]?.id ?? null;
  const host = lobby.host === id && !stillIn ? next : lobby.host;
  const ready = lobby.ready?.filter((r) => seats.some((s) => s?.id === r));
  return { ...lobby, seats, spectators, host, ...(ready && { ready }) };
}

/** Only the host can start. Empty seats are played by bots. */
export function start(lobby: Lobby, id: string): LobbyResult {
  if (lobby.host !== id) return { error: 'Only the host can start the game.' };
  if (lobby.started) return { error: 'The game has already started.' };
  if (lobby.seats.some((s) => s && !lobby.ready?.includes(s.id)))
    return { error: 'Everyone at the table has to be ready first.' };
  return { ...lobby, started: true, ready: [] };
}

/** The host removes someone (a seat 0-3, or 4 + their place among the watchers) for good. */
export function kick(lobby: Lobby, id: string, slot: unknown): LobbyResult {
  if (lobby.host !== id) return { error: 'Only the host can remove players.' };
  const spectators = watching(lobby);
  if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot >= 4 + spectators.length)
    return { error: 'No such seat.' };
  const who = slot < 4 ? lobby.seats[slot] : spectators[slot - 4];
  if (!who) return { error: 'Nobody is there.' };
  if (who.id === id) return { error: "You can't remove yourself." };
  return { ...leave(lobby, who.id, true), banned: [...(lobby.banned ?? []), who.id] };
}

/** After a match, back to the room: seats stay, everyone readies up again for the next one. */
export function backToRoom(lobby: Lobby): Lobby {
  return { ...lobby, started: false, ready: [] };
}

/** A seated player is ready (or not) for the next match. Empty seats are bots: always ready. */
export function setReady(lobby: Lobby, id: string, on: unknown): LobbyResult {
  if (lobby.started) return { error: 'The game has already started.' };
  if (seatOf(lobby, id) < 0) return { error: 'Take a seat first.' };
  const ready = (lobby.ready ?? []).filter((r) => r !== id);
  return { ...lobby, ready: on === true ? [...ready, id] : ready };
}

/** What every client sees: names and who is a bot, never anyone's private id. */
export function lobbyView(lobby: Lobby, id: string) {
  return {
    seats: lobby.seats.map((s) =>
      s
        ? {
            name: s.name,
            you: s.id === id,
            trail: s.trail ?? null,
            looks: s.looks ?? {},
            ready: lobby.ready?.includes(s.id) ?? false,
          }
        : null,
    ),
    colors: seatColors(lobby),
    spectators: watching(lobby).map((s) => s.name),
    hostSeat: lobby.seats.findIndex((s) => s !== null && s.id === lobby.host),
    isHost: lobby.host === id,
    you: seatOf(lobby, id),
    started: lobby.started,
    settings: settingsOf(lobby),
  };
}
