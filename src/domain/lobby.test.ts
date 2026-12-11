import { describe, expect, test } from 'vitest';
import {
  type Lobby,
  type LobbyResult,
  backToRoom,
  cleanName,
  join,
  kick,
  leave,
  lobbyView,
  move,
  newLobby,
  setReady,
  setSetting,
  settingsOf,
  sit,
  start,
} from './lobby';

const allReady = (l: Lobby): Lobby => ({ ...l, ready: l.seats.flatMap((s) => (s ? [s.id] : [])) });

const ok = (r: LobbyResult): Lobby => {
  if ('error' in r) throw new Error(r.error);
  return r;
};

describe('names', () => {
  test('trims and collapses spaces', () => expect(cleanName('  Abu   Ali ')).toBe('Abu Ali'));
  test('Arabic names are fine', () => expect(cleanName('عبدالله')).toBe('عبدالله'));
  test('1 to 14 letters', () => {
    expect(cleanName('')).toBeNull();
    expect(cleanName('   ')).toBeNull();
    expect(cleanName('a'.repeat(14))).toBe('a'.repeat(14));
    expect(cleanName('a'.repeat(15))).toBeNull();
    expect(cleanName(42)).toBeNull();
  });
});

describe('lobby', () => {
  test('first to join is host, players fill seats in order', () => {
    const l = ok(join(ok(join(newLobby(), 'a', 'Ali')), 'b', 'Badr'));
    expect(l.host).toBe('a');
    expect(l.seats.map((s) => s?.name ?? null)).toEqual(['Ali', 'Badr', null, null]);
  });

  test('rejoining keeps your seat and updates your name', () => {
    const l = ok(join(ok(join(newLobby(), 'a', 'Ali')), 'a', 'Ali 2'));
    expect(l.seats[0]).toEqual({ id: 'a', name: 'Ali 2' });
    expect(l.seats[1]).toBeNull();
  });

  test('a fifth player watches, and so does anyone joining after the start', () => {
    let l = newLobby();
    for (const id of ['a', 'b', 'c', 'd', 'e']) l = ok(join(l, id, id));
    expect(l.spectators?.map((s) => s.id)).toEqual(['e']);
    const started = ok(join(ok(join(newLobby(), 'a', 'Ali')), 'b', 'Badr'));
    const late = ok(join({ ...started, started: true }, 'c', 'Cyrus'));
    expect(late.seats[2]).toBeNull();
    expect(late.spectators?.[0]?.name).toBe('Cyrus');
  });

  test('the host moves players: to an empty seat, swapping, to and from the spectators', () => {
    let l = newLobby();
    for (const id of ['a', 'b', 'c']) l = ok(join(l, id, id));
    const ids = (x: Lobby) => [x.seats.map((s) => s?.id ?? null), x.spectators?.map((s) => s.id)];
    l = ok(move(l, 'a', 1, 3)); // b to the empty seat 3
    expect(ids(l)).toEqual([['a', null, 'c', 'b'], []]);
    l = ok(move(l, 'a', 0, 3)); // a swaps with b
    expect(ids(l)).toEqual([['b', null, 'c', 'a'], []]);
    l = ok(move(l, 'a', 2, -1)); // c watches
    expect(ids(l)).toEqual([['b', null, null, 'a'], ['c']]);
    l = ok(move(l, 'a', 4, 0)); // c sits in b's seat, b watches
    expect(ids(l)).toEqual([['c', null, null, 'a'], ['b']]);
  });

  test('only the host moves people, and only to real seats', () => {
    const l = ok(join(ok(join(newLobby(), 'a', 'Ali')), 'b', 'Badr'));
    expect(move(l, 'b', 1, 2)).toEqual({ error: 'Only the host can move players.' });
    expect(move(l, 'a', 0, 4)).toEqual({ error: 'No such seat.' });
    expect(move(l, 'a', 2, 3)).toEqual({ error: 'That seat is empty.' });
    expect(move({ ...l, started: true }, 'a', 0, 1)).toEqual({ error: 'The game has already started.' });
  });

  test('anyone takes an empty seat or gets up to watch; taken seats stay taken', () => {
    let l = newLobby();
    for (const id of ['a', 'b', 'c', 'd', 'e']) l = ok(join(l, id, id)); // e watches
    const ids = (x: Lobby) => [x.seats.map((s) => s?.id ?? null), x.spectators?.map((s) => s.id), x.host];
    expect(sit(l, 'e', 1)).toEqual({ error: 'That seat is taken.' });
    l = ok(sit(l, 'b', -1)); // b gets up
    expect(ids(l)).toEqual([['a', null, 'c', 'd'], ['e', 'b'], 'a']);
    l = ok(sit(l, 'b', 1)); // and sits back down
    l = ok(sit(l, 'c', -1));
    l = ok(sit(l, 'e', 2)); // a watcher takes the free seat
    expect(ids(l)).toEqual([['a', 'b', 'e', 'd'], ['c'], 'a']);
    l = ok(sit(l, 'd', -1));
    l = ok(sit(l, 'a', 3)); // the host moves seats too and stays host
    expect(ids(l)).toEqual([[null, 'b', 'e', 'a'], ['c', 'd'], 'a']);
    expect(sit(l, 'x', 0)).toEqual({ error: 'Join the room first.' });
    expect(sit({ ...l, started: true }, 'c', 0)).toEqual({ error: 'The game has already started.' });
  });

  test('the host picks bot level and move history before the start; bad values are refused', () => {
    let l = ok(join(ok(join(newLobby(), 'a', 'Ali')), 'b', 'Badr'));
    expect(settingsOf(l)).toEqual({
      bots: 'hard',
      board: 'rosewood',
      rest: 'rim',
      history: true,
      locked: false,
    });
    l = ok(setSetting(l, 'a', 'rest', 'suit'));
    l = ok(setSetting(l, 'a', 'bots', 'easy'));
    l = ok(setSetting(l, 'a', 'history', false));
    l = ok(setSetting(l, 'a', 'board', 'ebony'));
    expect(lobbyView(l, 'b').settings).toEqual({
      bots: 'easy',
      board: 'ebony',
      rest: 'suit',
      history: false,
      locked: false,
    });
    expect(setSetting(l, 'a', 'rest', 'pocket')).toEqual({ error: 'No such setting.' });
    expect(setSetting(l, 'a', 'board', 'plastic')).toEqual({ error: 'No such setting.' });
    expect(setSetting(l, 'b', 'bots', 'hard')).toEqual({
      error: 'Only the host can change the room settings.',
    });
    expect(setSetting(l, 'a', 'bots', 'godlike')).toEqual({ error: 'No such setting.' });
    expect(setSetting(l, 'a', 'history', 'no')).toEqual({ error: 'No such setting.' });
    expect(setSetting(l, 'a', '__proto__', true)).toEqual({ error: 'No such setting.' });
    expect(setSetting({ ...l, started: true }, 'a', 'bots', 'hard')).toEqual({
      error: 'The game has already started.',
    });
  });

  test('picked colours show for every seat; a clash goes to whoever sat first', () => {
    let l = ok(join(newLobby(), 'a', 'Ali', null, 'pink'));
    l = ok(join(l, 'b', 'Badr', null, 'pink'));
    l = ok(join(l, 'c', 'Cyr', null, 'nope'));
    expect(lobbyView(l, 'a').colors).toEqual(['pink', 'blue', 'yellow', 'green']);
    l = ok(join(l, 'b', 'Badr', null, 'navy')); // b picks again
    expect(lobbyView(l, 'c').colors).toEqual(['pink', 'navy', 'yellow', 'green']);
  });

  test('a host who watches is still the host', () => {
    const l = ok(move(ok(join(ok(join(newLobby(), 'a', 'Ali')), 'b', 'Badr')), 'a', 0, -1));
    expect(lobbyView(l, 'a')).toMatchObject({ you: -1, isHost: true, spectators: ['Ali'] });
    expect(leave(l, 'a').host).toBe('b');
  });

  test('host leaving passes host on', () => {
    const l = leave(ok(join(ok(join(newLobby(), 'a', 'Ali')), 'b', 'Badr')), 'a');
    expect(l.host).toBe('b');
    expect(l.seats[0]).toBeNull();
  });

  test('quitting a started game frees the seat for a bot; dropping out keeps it', () => {
    const l = ok(start(allReady(ok(join(ok(join(newLobby(), 'a', 'Ali')), 'b', 'Badr'))), 'a'));
    expect(leave(l, 'b').seats[1]?.name).toBe('Badr');
    const q = leave(l, 'a', true);
    expect(q.seats[0]).toBeNull();
    expect(q.host).toBe('b');
  });

  test('only the host starts, and no one joins after', () => {
    const l = ok(join(ok(join(newLobby(), 'a', 'Ali')), 'b', 'Badr'));
    expect(start(l, 'b')).toEqual({ error: 'Only the host can start the game.' });
    expect(start(l, 'a')).toEqual({ error: 'Everyone at the table has to be ready first.' });
    const started = ok(start(allReady(l), 'a'));
    expect(ok(join(started, 'b', 'Badr')).seats[1]?.id).toBe('b'); // reconnecting is fine
  });

  test('Ready: only seated players, shown to all, cleared by the start and when you leave', () => {
    let l = ok(join(ok(join(newLobby(), 'a', 'Ali')), 'b', 'Badr'));
    l = ok(setReady(l, 'a', true));
    expect(lobbyView(l, 'b').seats.map((s) => s?.ready)).toEqual([true, false, undefined, undefined]);
    expect(setReady(l, 'nobody', true)).toEqual({ error: 'Take a seat first.' });
    expect(ok(setReady(l, 'a', false)).ready).toEqual([]);
    expect(leave(l, 'a').ready).toEqual([]);
    expect(ok(start(ok(setReady(l, 'b', true)), 'a')).ready).toEqual([]);
  });

  test('the view never leaks private ids', () => {
    const l = ok(join(ok(join(newLobby(), 'secret-a', 'Ali')), 'secret-b', 'Badr'));
    const view = lobbyView(l, 'secret-b');
    expect(JSON.stringify(view)).not.toContain('secret');
    expect(view).toMatchObject({ hostSeat: 0, you: 1, started: false });
  });
});

test('a picked trail look is kept and shown to everyone; anything else means a surprise mix', () => {
  let lobby = join(newLobby(), 'a', 'Sara', 'embers') as Lobby;
  lobby = join(lobby, 'b', 'Omar', '<script>') as Lobby;
  expect(lobbyView(lobby, 'b').seats.map((s) => s?.trail)).toEqual(['embers', null, undefined, undefined]);
  lobby = join(lobby, 'a', 'Sara', 'leaves') as Lobby; // changed in Settings mid-room
  expect(lobbyView(lobby, 'a').seats[0]?.trail).toBe('leaves');
});

test('picked looks are kept and shown to everyone; unknown ones are dropped', () => {
  let lobby = ok(join(newLobby(), 'a', 'Ali', null, null, { finish: 'pearl', hack: 'x' }));
  lobby = ok(join(lobby, 'b', 'Sara', null, null, { finish: 'lava' }));
  expect(lobbyView(lobby, 'b').seats.map((s) => s?.looks)).toEqual([
    { finish: 'pearl' },
    {},
    undefined,
    undefined,
  ]);
});

test('the host can also take an empty seat for themselves and stays host', () => {
  let lobby = ok(join(newLobby(), 'a', 'Ali'));
  lobby = ok(join(lobby, 'b', 'Sara'));
  lobby = ok(sit(lobby, 'a', 3));
  expect(lobby.seats.map((s) => s?.id ?? null)).toEqual([null, 'b', null, 'a']);
  expect(lobby.host).toBe('a');
});

test('the host removes someone for good, and a locked room only lets people already in back', () => {
  let l = ok(join(ok(join(newLobby(), 'a', 'Ali')), 'b', 'Badr'));
  expect(kick(l, 'b', 0)).toEqual({ error: 'Only the host can remove players.' });
  expect(kick(l, 'a', 0)).toEqual({ error: "You can't remove yourself." });
  l = ok(kick(l, 'a', 1));
  expect(l.seats[1]).toBeNull();
  expect(join(l, 'b', 'Badr')).toEqual({ error: 'The host removed you from this room.' });
  l = ok(setSetting(l, 'a', 'locked', true));
  expect(join(l, 'c', 'Coco')).toEqual({ error: 'This room is locked. Ask the host to open it.' });
  expect(ok(join(l, 'a', 'Ali 2')).seats[0]?.name).toBe('Ali 2');
});

test('Play again: the room is a lobby again, seats kept, everyone readies up anew', () => {
  let l = ok(join(ok(join(newLobby(), 'a', 'Ali')), 'b', 'Badr'));
  l = ok(start(allReady(l), 'a'));
  const back = backToRoom(l);
  expect(back.started).toBe(false);
  expect(back.ready).toEqual([]);
  expect(back.seats.map((s) => s?.id ?? null)).toEqual(['a', 'b', null, null]);
  expect(start(back, 'a')).toEqual({ error: 'Everyone at the table has to be ready first.' });
});
