import { DurableObject } from 'cloudflare:workers';
import type { Player } from '../src/domain/board';
import { type Read, freshReads, observe } from '../src/domain/adaptive';
import { STYLES, type Style, botPlay } from '../src/domain/bot';
import { COUNTDOWN_MS, TURN_MS, missTurn, tableMs, thinkMs } from '../src/domain/timing';
import {
  type Game,
  type Play,
  applyPlay,
  countBlocks,
  legalPlays,
  newGame,
  viewFor,
} from '../src/domain/game';
import { emptyStats } from '../src/domain/stats';
import {
  type Lobby,
  join,
  leave,
  lobbyView,
  move,
  newLobby,
  backToRoom,
  kick,
  setReady,
  setSetting,
  settingsOf,
  sit,
  start,
} from '../src/domain/lobby';
import { isRoomCode, newRoomCode } from '../src/domain/roomCode';
import { type ChatId, botMoods, isChat, isTeamChat, reactionLabel } from '../src/domain/taunts';

interface Env {
  ROOMS: DurableObjectNamespace<Room>;
}

interface Attachment {
  id: string;
}

/** The running game, saved in storage so it survives hibernation. */
interface Match {
  game: Game;
  bots: boolean[]; // seats nobody sat in at the start
  /** Each bot seat's personality for this match (missing in older saves: balanced). */
  styles?: (Style | undefined)[];
  /** The adaptive bots' read on each seat's play (missing in matches saved before round 6). */
  reads?: Read[];
  deadline: number; // when the current human's turn runs out (ms since epoch)
  auto?: boolean[]; // seats on autoplay (turned on by hand, or after 3 missed turns); missing in older saves
  missed?: number[]; // turns in a row each seat let run out; missing in older saves
  startedAt?: number; // ms since epoch; missing in older saves
  endedAt?: number; // when a team won
}

const IDLE_MS = 30 * 1000; // an empty room is deleted after 30 s (user, 2026-12-11)
const MAX_MESSAGE = 2000;
const TAUNT_GAP_MS = 2000; // one taunt per player every 2 seconds
const PING_GAP_MS = 500; // partner pings: two a second at most
const ID_PATTERN = /^[0-9a-f-]{36}$/;

const random = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
const actorOf = (game: Game): Player => (game.pending?.kind === 'pick' ? game.pending.by : game.turn);
/** Seats a bot plays for: empty seats and players on autoplay. */
const botFor = (match: Match, seat: Player): boolean => match.bots[seat]! || Boolean(match.auto?.[seat]);

/**
 * One Durable Object per room. It holds the lobby and all hidden game state, and runs the bots
 * and the turn timer on its alarm. WebSockets hibernate, so an idle room costs nothing.
 */
export class Room extends DurableObject<Env> {
  private lobby: Lobby | null = null;
  private match: Match | null = null;
  private lastTaunt = new Map<string, number>();
  private lastPing = new Map<string, number>(); // in memory only, like lastTaunt // in memory only: losing it on hibernation is harmless
  private botAt = 0; // when the current bot plays; in memory only: after hibernation it just plays at once

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      this.lobby = (await ctx.storage.get<Lobby>('lobby')) ?? null;
      this.match = (await ctx.storage.get<Match>('match')) ?? null;
    });
  }

  /** Claim this room for a new game. False if the code is already in use. */
  async create(): Promise<boolean> {
    if (this.lobby) return false;
    this.lobby = newLobby();
    await this.save();
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
    return true;
  }

  async info() {
    const lobby = this.lobby;
    if (!lobby) return { exists: false, full: false, started: false };
    return { exists: true, full: lobby.seats.every((s) => s), started: lobby.started };
  }

  async fetch(request: Request): Promise<Response> {
    if (!this.lobby) return new Response('Room not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket')
      return new Response('Expected WebSocket', { status: 426 });
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    if (!this.lobby || typeof data !== 'string' || data.length > MAX_MESSAGE) return;
    let msg: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(data);
      if (typeof parsed !== 'object' || parsed === null) return;
      msg = parsed as Record<string, unknown>;
    } catch {
      return;
    }
    const fail = (message: string) => ws.send(JSON.stringify({ t: 'error', message }));
    const known = (ws.deserializeAttachment() as Attachment | null)?.id;

    if (msg.t === 'join') {
      const id =
        known ?? (typeof msg.id === 'string' && ID_PATTERN.test(msg.id) ? msg.id : crypto.randomUUID());
      const result = join(this.lobby, id, msg.name, msg.trail, msg.color, msg.looks);
      if ('error' in result) return fail(result.error);
      ws.serializeAttachment({ id } satisfies Attachment);
      ws.send(JSON.stringify({ t: 'welcome', id }));
      this.lobby = result;
    } else if (!known) {
      return fail('Join the room first.');
    } else if (msg.t === 'kick') {
      const seat = typeof msg.slot === 'number' ? msg.slot : -1;
      const result = kick(this.lobby, known, msg.slot);
      if ('error' in result) return fail(result.error);
      this.lobby = result;
      if (this.match && seat < 4 && this.lobby.started) {
        this.match.bots[seat] = true; // a bot finishes their game
        if (actorOf(this.match.game) === seat) this.botAt = Date.now() + thinkMs(random);
      }
      const gone = result.banned!.at(-1);
      for (const s of this.ctx.getWebSockets())
        if ((s.deserializeAttachment() as Attachment | null)?.id === gone) {
          s.send(JSON.stringify({ t: 'kicked' }));
          s.close(4000, 'removed by the host');
        }
    } else if (msg.t === 'again') {
      // Play again: the room goes back to its lobby (seats, looks, Ready) once the match is over.
      if (!this.match || this.match.game.winner === null || !this.lobby.started) return;
      this.lobby = backToRoom(this.lobby);
    } else if (msg.t === 'ready') {
      const result = setReady(this.lobby, known, msg.on);
      if ('error' in result) return fail(result.error);
      this.lobby = result;
    } else if (msg.t === 'move' || msg.t === 'sit' || msg.t === 'setting' || msg.t === 'start') {
      const result =
        msg.t === 'move'
          ? move(this.lobby, known, msg.from, msg.to)
          : msg.t === 'sit'
            ? sit(this.lobby, known, msg.to)
            : msg.t === 'setting'
              ? setSetting(this.lobby, known, msg.key, msg.value)
              : start(this.lobby, known);
      if ('error' in result) return fail(result.error);
      this.lobby = result;
      if (msg.t === 'start') this.newMatch();
    } else if (msg.t === 'rematch') {
      if (known !== this.lobby.host) return fail('Only the host can start a rematch.');
      if (!this.match || this.match.game.winner === null) return fail('The game is still going.');
      this.newMatch();
    } else if (msg.t === 'react') {
      // A watcher's reaction: everyone in the room sees it, with their name.
      const watcher = (this.lobby.spectators ?? []).find((s) => s.id === known);
      const now = Date.now();
      if (!watcher || !reactionLabel(msg.id) || now - (this.lastTaunt.get(known) ?? 0) < TAUNT_GAP_MS) return;
      this.lastTaunt.set(known, now);
      const react = JSON.stringify({ t: 'react', name: watcher.name, id: msg.id });
      for (const s of this.ctx.getWebSockets()) s.send(react);
      return;
    } else if (msg.t === 'ping') {
      // A partner ping: a spot on the board, only for the pinger's team.
      const seat = this.lobby.seats.findIndex((s) => s?.id === known);
      const { x, z } = msg;
      const now = Date.now();
      const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1;
      if (seat < 0 || !ok(x) || !ok(z) || now - (this.lastPing.get(known) ?? 0) < PING_GAP_MS) return;
      this.lastPing.set(known, now);
      const ping = JSON.stringify({ t: 'ping', seat, x, z });
      for (const s of this.ctx.getWebSockets()) {
        const them = (s.deserializeAttachment() as Attachment | null)?.id;
        const theirSeat = this.lobby.seats.findIndex((p) => p !== null && p.id === them);
        if (theirSeat >= 0 && theirSeat % 2 === seat % 2) s.send(ping);
      }
      return;
    } else if (msg.t === 'taunt') {
      const seat = this.lobby.seats.findIndex((s) => s?.id === known);
      const now = Date.now();
      if (seat < 0 || !isChat(msg.id) || now - (this.lastTaunt.get(known) ?? 0) < TAUNT_GAP_MS) return;
      this.lastTaunt.set(known, now);
      this.tauntAll(seat, msg.id);
      // Ragebait lines count for the end screen (only during a match).
      if (String(msg.id).startsWith('rage-') && this.match && this.match.game.winner === null) {
        const game = this.match.game;
        (game.stats = { ...emptyStats(), ...game.stats }).ragebaits[seat]! += 1;
        await this.save();
      }
      return;
    } else if (msg.t === 'peek') {
      // A red Q attacker's hover, shown live to the victim only. It says which of the victim's own
      // cards is under the mouse, so nobody learns a hidden card.
      const seat = this.lobby.seats.findIndex((s) => s?.id === known);
      const pending = this.match?.game.pending;
      if (pending?.kind !== 'pick' || pending.by !== seat || typeof msg.index !== 'number') return;
      const size = this.match!.game.hands[pending.victim]!.length;
      const index = Number.isInteger(msg.index) && msg.index >= 0 && msg.index < size ? msg.index : -1;
      const victimId = this.lobby.seats[pending.victim]?.id;
      for (const ws of this.ctx.getWebSockets())
        if ((ws.deserializeAttachment() as Attachment | null)?.id === victimId)
          ws.send(JSON.stringify({ t: 'peek', index }));
      return;
    } else if (msg.t === 'quit') {
      // Quitting mid-match: a bot takes the seat so the others can finish.
      const seat = this.lobby.seats.findIndex((s) => s?.id === known);
      if (seat < 0 || !this.lobby.started) return;
      this.lobby = leave(this.lobby, known, true);
      if (this.match) {
        this.match.bots[seat] = true;
        if (actorOf(this.match.game) === seat) this.botAt = Date.now() + thinkMs(random);
      }
    } else if (msg.t === 'auto') {
      const seat = this.lobby.seats.findIndex((s) => s?.id === known);
      if (!this.match || seat < 0 || typeof msg.on !== 'boolean') return;
      this.match.auto ??= [false, false, false, false];
      this.match.auto[seat] = msg.on;
      (this.match.missed ??= [0, 0, 0, 0])[seat] = 0;
      // Your own turn: autoplay plays after a moment; turning it off gives you a fresh clock.
      if (actorOf(this.match.game) === seat) {
        this.botAt = Date.now() + thinkMs(random);
        this.match.deadline = Date.now() + TURN_MS;
      }
    } else if (msg.t === 'play') {
      const seat = this.lobby.seats.findIndex((s) => s?.id === known);
      if (!this.match || seat < 0) return fail('You are not playing in this game.');
      if (typeof msg.play !== 'object' || msg.play === null) return fail('That move is not allowed.');
      // applyPlay only accepts plays that match a legal play exactly, so the shape is checked there.
      const next = applyPlay(this.match.game, seat as Player, msg.play as Play, random);
      if (next) countBlocks(this.match.game, seat as Player, next);
      if (!next) return fail('That move is not allowed.');
      (this.match.missed ??= [0, 0, 0, 0])[seat] = 0;
      const reads = (this.match.reads ??= freshReads());
      reads[seat] = observe(reads[seat]!, this.match.game, seat as Player, msg.play as Play);
      this.moods = botMoods(this.match.game, next, seat as Player, msg.play as Play, this.match.bots, random);
      this.advance(next);
    } else {
      return;
    }
    await this.save();
    await this.schedule();
    this.broadcast();
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const id = (ws.deserializeAttachment() as Attachment | null)?.id;
    const open = this.ctx.getWebSockets().filter((s) => s !== ws);
    const stillHere = open.some((s) => (s.deserializeAttachment() as Attachment | null)?.id === id);
    // Before the start a dropped player gives up their seat; after it they keep it and can rejoin.
    // Spectators always leave (leave() keeps started seats).
    if (this.lobby && id && !stillHere) {
      this.lobby = leave(this.lobby, id);
      await this.save();
      this.broadcast();
    }
    if (open.length === 0) await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
  }

  /** One alarm does three jobs: a bot's move, a human's timeout, or deleting an empty room. */
  async alarm(): Promise<void> {
    if (this.ctx.getWebSockets().length === 0) {
      this.lobby = null;
      this.match = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    const match = this.match;
    if (!match || match.game.winner !== null) return;
    const actor = actorOf(match.game);
    if (botFor(match, actor) || Date.now() >= match.deadline - 50) {
      // A missed turn: autoplay plays it once; three in a row keep it on until the player turns it off.
      if (!botFor(match, actor)) {
        const missed = (match.missed ??= [0, 0, 0, 0]);
        const miss = missTurn(missed[actor]!);
        missed[actor] = miss.auto ? 0 : miss.missed;
        if (miss.auto) (match.auto ??= [false, false, false, false])[actor] = true;
      }
      const before = match.game;
      const play = botPlay(
        match.game,
        actor,
        random,
        settingsOf(this.lobby!).bots,
        match.reads,
        match.styles?.[actor],
      );
      const next = applyPlay(match.game, actor, play, random)!;
      countBlocks(match.game, actor, next);
      this.advance(next);
      this.moods = botMoods(before, match.game, actor, play, match.bots, random);
      await this.save();
      this.broadcast();
    }
    await this.schedule();
  }

  private newMatch(): void {
    const bots = this.lobby!.seats.map((s) => s === null);
    const dealer = this.match
      ? (((this.match.game.dealer + 1) % 4) as Player)
      : (Math.floor(random() * 4) as Player);
    this.match = {
      game: newGame(random, dealer),
      bots,
      deadline: 0,
      auto: [false, false, false, false],
      missed: [0, 0, 0, 0],
      reads: freshReads(), // bots learn within one match, then forget (user, round 6)
      styles: bots.map((b) => (b ? STYLES[Math.floor(random() * STYLES.length)] : undefined)),
      startedAt: Date.now(),
    };
    this.advance(this.match.game);
    // Everyone sees 3, 2, 1 before the deal: nobody's clock or bot starts until it is over.
    this.botAt += COUNTDOWN_MS;
    this.match.deadline += COUNTDOWN_MS;
    const countdown = JSON.stringify({ t: 'countdown', ms: COUNTDOWN_MS });
    for (const ws of this.ctx.getWebSockets()) ws.send(countdown);
  }

  /** Store the new game state and restart the turn clock once the table has shown the move. */
  private advance(game: Game): void {
    const before = this.match!.game;
    const held = (g: Game) => g.hands.reduce((n, hand) => n + hand.length, 0);
    const dealt = game === before || held(game) > held(before) ? game.hands[game.turn]!.length : 0;
    const shown = tableMs(before.marbles, game.marbles, game.discard.length !== before.discard.length, dealt);
    this.match!.game = game;
    if (game.winner !== null) this.match!.endedAt ??= Date.now();
    this.botAt = Date.now() + shown + thinkMs(random);
    this.match!.deadline = Date.now() + shown + TURN_MS;
  }

  private async schedule(): Promise<void> {
    const match = this.match;
    if (!match || match.game.winner !== null) return;
    const bot = botFor(match, actorOf(match.game));
    await this.ctx.storage.setAlarm(bot ? this.botAt : match.deadline);
  }

  /** A taunt or quick chat line to everyone; a team line only to the speaker and their partner. */
  private tauntAll(seat: number, id: ChatId): void {
    const msg = JSON.stringify({ t: 'taunt', seat, id });
    for (const ws of this.ctx.getWebSockets()) {
      if (isTeamChat(id)) {
        const them = (ws.deserializeAttachment() as Attachment | null)?.id;
        const theirSeat = this.lobby?.seats.findIndex((s) => s !== null && s.id === them) ?? -1;
        if (theirSeat < 0 || theirSeat % 2 !== seat % 2) continue;
      }
      ws.send(msg);
    }
  }

  private async save(): Promise<void> {
    await this.ctx.storage.put({ lobby: this.lobby, match: this.match });
  }

  /** What the bots say about the last play, sent after the table update. */
  private moods: { seat: Player; id: ChatId }[] = [];

  private broadcast(): void {
    const lobby = this.lobby;
    if (!lobby) return;
    const moods = this.moods;
    this.moods = [];
    queueMicrotask(() => moods.forEach((m) => this.tauntAll(m.seat, m.id)));
    const match = this.match;
    for (const ws of this.ctx.getWebSockets()) {
      const id = (ws.deserializeAttachment() as Attachment | null)?.id;
      if (!id) continue;
      const view = lobbyView(lobby, id);
      ws.send(JSON.stringify({ t: 'lobby', ...view }));
      if (match && lobby.started) {
        // Spectators see the table from seat 0 with no cards in hand and nothing to play.
        const seat = Math.max(0, view.you) as Player;
        const watching = view.you < 0;
        const game = viewFor(match.game, seat);
        // Move history off: only the newest line goes out (the table needs it to show the throw).
        if (!view.settings.history) game.log = game.log.slice(-1);
        ws.send(
          JSON.stringify({
            t: 'game',
            ...game,
            ...(watching && { hand: [] }),
            bots: match.bots,
            deadline: botFor(match, actorOf(match.game)) ? null : match.deadline,
            auto: match.auto ?? [false, false, false, false],
            matchMs: match.endedAt && match.startedAt ? match.endedAt - match.startedAt : null,
            plays: watching ? [] : legalPlays(match.game, seat),
          }),
        );
      }
    }
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') return Response.json({ ok: true });

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      for (let tries = 0; tries < 5; tries++) {
        const code = newRoomCode();
        if (await env.ROOMS.getByName(code).create()) return Response.json({ code });
      }
      return Response.json({ error: 'Could not create a room, try again.' }, { status: 503 });
    }

    const match = url.pathname.match(/^\/api\/rooms\/([^/]+)(\/ws)?$/);
    if (match?.[1]) {
      const code = match[1].toUpperCase();
      if (!isRoomCode(code)) return Response.json({ error: 'Invalid room code' }, { status: 400 });
      const room = env.ROOMS.getByName(code);
      return match[2] ? room.fetch(request) : Response.json(await room.info());
    }
    return Response.json({ error: 'Not found' }, { status: 404 });
  },
} satisfies ExportedHandler<Env>;
