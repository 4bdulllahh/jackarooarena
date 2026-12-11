# JackarooArena: handover

For the next Claude session. The user starts it with **"continue read the handover"**: read
this file, check `git status` and `git log --oneline -5`, say in 2 or 3 lines where things
stand, then carry on with the next milestone (or ask what's next if no plan is open).

**Feedback round 7 (H1-H27, plan below) is released as 0.9.0: pushed, tagged `v0.9.0`, deployed and published as a GitHub release (2026-12-11). The user will play it and come back with feedback round 8.** Feedback round 6 (F1-F21) is released as 0.8.0: pushed, tagged `v0.8.0`, deployed and published as a GitHub release (2026-12-09), CI green. The user is playing it and will come back with feedback.** Next: card designs (the user's separate prompt, held back from round 6), then feedback round 7 from playing 0.8.0; after that music, partner signals + replay last move, Chaos mode (`docs/roadmap.md`). Before: feedback round 5 (S1-S13) is 0.7.0 (2026-12-08).** Before it: feedback round 3 (Q1-Q9) and the fixes after it (user's logo, card throw sound, filled path holes, Ace 1/11, 5 on own start) are pushed and deployed (2026-12-07, last commit 603a396) on top of 0.5.0, without a version bump (the next release, 0.6.0, will list it). The user will come back with feedback round 4, or change the game themselves** (tag `v0.5.0`). At the start of the
next session, run `git log --oneline 603a396..HEAD` and `git diff --stat 603a396` (plus `git status` for uncommitted work), read what they changed,
and update this file to match before building on it. Never undo their changes.

After every milestone: commit, update this file, then stop and report what's done, the next
milestone and its size, and ask the user's usage % (see "Usage log" below to estimate).

## What it is

Online 4-player Jackaroo (2v2, "upgraded Levant" house rules) in a 3D majlis, played from a tilted top view. The
server (one Cloudflare Durable Object per room) holds all hidden state so nobody can cheat.
Every rule and design decision is in [docs/braindump.md](docs/braindump.md): read it before
M2-M3 (rules) and M8-M16 (look and feel).

| What | Where |
| --- | --- |
| Folder | `E:\Github Repos\jackarooarena`, branch `main` |
| Remote | https://github.com/4bdulllahh/jackarooarena |
| Live site | https://jackarooarena.abdullahkamran823.workers.dev (0.9.0, deployed 2026-12-11) |
| CI | `.github/workflows/ci.yml`: `npm run check` on every push to `main` |

## Starting a session

```
npm install
npm run check
npm run dev
```

Skills live in `.claude/`, which is gitignored. On a new PC, reinstall them from
[docs/commands.md](docs/commands.md).

## How the code is organised

| Folder | What's in it |
| --- | --- |
| `src/domain/` | Pure game logic shared by client and server, fully tested (`*.test.ts` next to the code) |
| `src/domain/board.ts` | Board constants: track 0..75 (19 holes per section: blank ring + 1..18), marbles go clockwise and turns go right, so start = ((4 - p) % 4) * 19; home entrance = start - 2 (hole 17), positions (`BASE` = -1, `HOME` + 0..3) |
| `src/scene/layout.ts` | Where every hole sits on the board (the X board turned 45° into a + by `BOARD_TURN`) (track, home lanes, base slots, seat angles), pure maths shared by the 3D board and the debug page; tested |
| `src/domain/move.ts` | `moveMarble` (normal and backward moves), `kingMove`, `exitMarble`, `fiveEntersHome`. Each returns new positions or `null` when illegal |
| `src/domain/cards.ts` | Cards as ids 0..51 (`rankOf`, `suitOf`, `isRed`, `cardName`), shuffling |
| `src/domain/bot.ts` | `botPlay(game, player, random, level, reads?)`: tries every legal play, keeps the one that leaves its team furthest ahead, saves A/K/5/7 on ties. Levels `easy` (60% random), `medium` (noisy), `hard` (also keeps marbles out of opponents' reach; the online default), `adaptive` (plays to the read in domain/adaptive.ts, counts cards when strong) |
| `src/domain/game.ts` | Whole game: `newGame`, `legalPlays(game, player)`, `applyPlay(game, player, play, random)` (null = illegal), `viewFor` (what one player may see). Plays: exit, move, king, split, swap, burnNext (red 10), pickNext (red Q), burn, burnAll, pickBurn |
| `debug.html`, `src/debug/main.ts` | Dev-only rules debug board at http://localhost:5173/debug.html: 2D canvas board, your legal plays as buttons, 3 bots, play log. Not in the production build (Vite only builds `index.html`) |
| `src/main.ts` | Client entry: renderer, scene, camera rig turned to your seat. Poses: `seat` (menu, the majlis from your seat) and `top` (set by the first game update, tilted toward you, kept until reload); `majlis.update(t, dim)` dims the room lights in a match. `startOffline(level)` runs a game against bots on this device (the menu's Play with bots; waits for `board.moving` and `thinkMs`). `throwPlayed` sends played cards to the pile. Dev URLs: `?cam=overview`, `?cam=top`, `?demo`, `?demo=auto` |
| `src/scene/board.ts` | 3D board: dark rosewood veneer, light holes, engraved numbers (upright per section), start rings, home lanes and curved base slots painted on one canvas texture plus height map; light wood edge; recessed card well (`WELL`) in the middle; 16 marbles. `setPositions(marbles)` animates hole-by-hole hops (kills fly back to base after the killer lands); `onLand(marble)` hook for sounds; `route` tested |
| `src/scene/majlis.ts` | The room: walls with arch niches and star frieze, wood ceiling and beams, carpet, Sadu wall seating, floor cushions, low round table (`TABLE_HEIGHT` 0.34), brass chandelier, 4 lanterns. `props()`: lit mashrabiya lattice in each centre niche, brass vases in the side niches, a dallah coffee set and an incense burner in the front corners |
| `src/scene/seats.ts` | `Seats`: your cards in a straight row in camera space at the bottom left (`ROW_HEIGHT` share of the screen, half hidden at `ownUp` 0, fully up at 1; the row breathes, the hovered card grows, leans and nudges its neighbours; new cards are dealt one by one from the middle with an overshoot `settle`), the others' face-down backs on the table rim by their seat (`BACKS_R`, `BACKS_SCALE` 1.65); `thinking` fans the backs of the player to move; `raised` lifts a red Q victim's backs (printed side toward the table); for the red Q player `pickCount` floats the victim's cards big into the middle of the screen (`victimCards`, `hoveredVictim`); `middle` ('burn' / 'victim') brings your own row to the middle, `middleHover` lifts and shakes the attacker's hovered card; `drag` makes a card follow the pointer, `thrownFrom` starts its throw where you let go; `reach(seat)`, `seatPoint(seat)` |
| Name pills (main.ts) | `.seat` pills in style.css, one per seat, placed each frame on the middle of that seat's cushion (`CUSHION_R`, `CUSHION_TOP` from majlis.ts); `data-turn` turns the player to move gold and glowing; taunt bubbles sit over the speaker's pill (`pillAt`). Hidden in the menu |
| `src/scene/cards.ts` | Card art in code: `cardTexture`, `cardMaterial`, `CARD_GEOMETRY` (63 x 88 real deck proportions). The back is a Sadu weave with `/favicon.svg` drawn in a gold medallion once it loads |
| `src/domain/timing.ts` | Move animation lengths (`HOP_MS`, `JUMP_MS`, `CARD_MS`), `animationMs(before, after)` (marbles), the deal (`DEAL_MS`, `DEAL_GAP_MS`, `DEAL_SEAT_MS`, `dealAt(order, card, perHand)`, `dealMs`), `tableMs` (card + marbles + deal: the server waits this long before bots play or the 15 s clock starts) and bot `thinkMs` |
| Update queue (main.ts) | `views` / `showViews`: each game update plays out in stages and never overlaps: your own hand first (empty if a deal is coming), the thrown card (`CARD_MS`), then `board.setPositions`, then `players.setCards(view, view.turn)` deals one player at a time, then `showTurn` (pills, thinking fan, spark, controls, turn bar via `ui.render`, burn note, greyed cards). `tableBusy()` holds offline bots. More than 3 waiting updates are dropped (shortcut) |
| `src/scene/pile.ts` | `throw(card, CardStart)`: your card flies from where it sat in your row; others' cards start face down on the table by their seat, flip face up over one of 4 random ways (`FLIP_SHARE` of the flight), then float to the middle turning to face the camera (a quarter turn from the sides), then drop onto a real stack in the card well (`onDrop` hook for the sound); the stack squares up and sinks on reshuffle. `main.ts` `throwPlayed` picks the thrower from hand sizes; your own card is thrown on click by the `Controls` `throwCard` hook (`Seats.playOut`) |
| `src/scene/controls.ts` | Playing in 3D: hover a playable card to pop it and preview every move it allows (`previewCard`: glowing marbles, paths, landing rings, kill Xs); click it and it is thrown at once (`throwCard`, no taking it back, Esc does nothing then; the play is sent once the card reaches the middle). One-option cards play at once, a card with different kinds of play shows pills (Move / Burn ...) in `#choices`, movable marbles glow, click a marble to see its path and destinations; click a disc, or the same marble again when it has one destination (a 7 then asks for the second marble). `sound` hook: hover, select, click. Hovering a card shows `#tip`. Drag a playable card (`grab`, `release`): let go within 1.15x the well's screen radius or flick faster than 1.1 px/ms toward it to play, else it slides back; a drag never counts as a click. Sets `canvas.dataset.cursor` (hand / fist). Nothing works while `board.moving`. `landing`, `optionGroups` are tested |
| `src/scene/sound.ts` | CC0 recordings (`public/sounds/`, listed with their take counts in `BANK`: `name-1.ogg` ...) plus Web Audio made in code. One sound per action: `deal` (per dealt card, from `Seats.onDeal`), `hover`, `toss` (a card played: Kenney `flip` + a low `wood` tap), `flip` (others' card), `land` (card drops on the pile, `Pile.onDrop`), `tick` / `drop` (marble step / settle), `select`, `click`, `ping` (your turn), `kill` (one of 6 hits + one of 8 tails at random), `shuffle`, `win`, `lose`, `whoosh`, taunts, `chat` (a soft pop for quick chat lines); room ambience; muted while the tab is hidden (`level()`). Master, effects and taunts volumes, `muted` |
| `src/domain/taunts.ts` | The 6 preset taunts (`TAUNTS`, `isTaunt`, `tauntLabel`), the quick chat catalogue `CHAT` (Taunts, Team, Messages, Compliments, Ragebait; `isChat`, `chatLabel`, `isTeamChat`) and `killed(before, after)` used for bot gloating |
| `src/lobby/wheel.ts` | `ChatWheel`: the right-click quick chat wheel (SVG, walnut and brass), opened from main.ts (`contextmenu` on the canvas or T, only in a match you play in) |
| `tools/shot.mjs` | Browser check (scrollbars shown): `node tools/shot.mjs <url> <out-dir> log:<js> (prints a value; `await import('/src/domain/game.ts')` in an eval builds any game state, fed through `dev.ui.local(view)`) wait:<ms> key:<Key> click:<x>,<y> move:<x>,<y> shot:<name> text:<selector>` (x and y are fractions of the 1280x720 window) drives the installed Edge (playwright-core) and reports page errors |
| `src/scene/textures.ts` | Procedural canvas textures (plaster, wood, carpet, Sadu weave, frieze, brass), small and nearest-filtered |
| `src/scene/retro.ts` | Render pipeline (three's EffectComposer): full-res render with MSAA, ACES tone mapping, gentle bloom on Medium/High (threshold 2.5: only flames and lamps). The CRT pass was removed in R2 |
| `src/scene/quality.ts` | Graphics presets Low/Medium/High/Ultra (`PRESETS`: pixel ratio cap and floor, shadow map size, bloom, MSAA, SMAA, particle amount; applied live). `getQuality()` reads localStorage `graphics`; `?q=low` overrides for testing |
| `server/index.ts` | Worker: `/api/health`, `POST /api/rooms` (claims a free code in its Durable Object), `GET /api/rooms/:code` (exists/full/started; the client only uses `exists`: a full room makes you a watcher), `/api/rooms/:code/ws` (WebSocket). `Room` Durable Object: hibernating WebSockets, lobby saved in storage under `lobby`, empty rooms deleted by an alarm after 1 hour |
| `src/domain/lobby.ts` | Lobby rules: `join` (name 1-14 letters; first free seat, else watch; after the start always watch), `move` (host only, before the start: from a seat 0-3 or watcher 4+i to a seat, swapping, or -1 to watch), `leave` (seats free up only before the start; watchers always; host passes to the next seated player, then a watcher), `start` (host only), `lobbyView` (no private ids; `spectators` names, `isHost`, `you` = -1 while watching) |
| `src/lobby/rules.ts` | How to play as one scrolling list (`RULES`: title + text) and `cardHelp(card)`, the line shown when you hover a card (tested) |
| `src/scene/effects.ts` | `Effects`: one sprite pool for marble trails and landings (10 looks in `TRAILS`, mixed per colour by `newMove`), kill bursts and home moments, `shake`; main.ts feeds it from `board.onLand`, `board.onKill` and a per-frame trail check. Amount by preset (0.35 / 0.7 / 1) |
| `public/cursors/` | Cursor SVGs: wooden `arrow`, open `hand`, `fist`; set in style.css |
| `public/sounds/` | CC0 recordings (Kenney Casino Audio, Interface Sounds, Impact Sounds), credited in `THIRD-PARTY-NOTICES.md` |
| `src/scene/spark.ts` | `TurnSpark`: a brass light runs round the rim to whoever moves next and blooms there (bigger for you); `#glow` warms the bottom of the screen on your move |
| `src/lobby/ui.ts` | Menu and lobby as the centre window (`#lobby`, styled in style.css; main.ts `setMenu` shows/hides it, Esc in a game toggles it as a pause menu) (a tablet-sized smoked-glass window: big Play online / Play with bots, small How to play / Settings; screens `home`, `entry`, `bots`, `settings`, `rules`, `room`; rows marked `data-row`), networking (join, create, seats, start, auto-reconnect), turn bar states (`#game[data-state]`: mine, other, won, lost) and rematch. `local(view)` feeds offline games through the same path |
| `src/debug/board2d.ts` | 2D board drawing and `describePlay`, shared by the debug page and the temporary online table |
| `wrangler.jsonc` | Worker config: static assets, SPA fallback for room links, `ROOMS` Durable Object binding |
| `docs/reference/` | Board layout, groove look, logo meme references |
| `public/` | `logo.svg` (flat-colour Invincible-style comic: the lower half of a furious face, black moustache, clenched blue-white teeth, a red marble cracking in the side teeth on the right, name below), `favicon.svg` (the same art cropped to the mouth, also on card backs), `cursors/`, PNGs and `og.png` share image made by `node tools/assets.mjs` (renders the SVGs in Edge) |

## Data and storage

No database. A room's state lives in its Durable Object storage (`lobby` key; the game from M7).
In the browser, localStorage keeps `name` and `id:<CODE>` (the private player id for that room,
used to rejoin), plus the settings (`volume:*`, `muted`, `graphics`, `trail`, `color`) and the Play with bots picks (`bots`, `board`, `rest`).

WebSocket messages, client to server: `{t:'join', name, id?, trail?, color?}` (also re-sent to change your trail look or colour), `{t:'move', from, to}` (host), `{t:'sit', to}` (anyone: an empty seat 0-3 or -1 to watch, before the start), `{t:'setting', key, value}` (host, before the start: `bots`, `board`, `rest`, `history`), `{t:'start'}`. Watchers get the game from seat 0 with an empty hand and no plays.
Also `{t:'peek', index}` (red Q attacker's hover, relayed only to the victim as `{t:'peek', index}`), `{t:'quit'}`, `{t:'auto', on}` (autoplay on or off for your seat), `{t:'play', play}` (a play copied from the server's `plays` list), `{t:'rematch'}` (host, after a win) and
`{t:'taunt', id}` (any quick chat id from `CHAT`, one per player per 2 s; broadcast as `{t:'taunt', seat, id}`, team lines only to that team; bots taunt after half their kills).
Server to client: `{t:'welcome', id}`, `{t:'lobby', seats, hostSeat, you, started}`, `{t:'error', message}`,
`{t:'game', ...viewFor(game, seat), bots, deadline, plays, auto}` (`auto`: seats on autoplay) (only your own hand; `plays` = your legal plays now).

Storage keys in the Room: `lobby` and `match` (`{game, bots, deadline, auto, missed}`). `{t:'quit'}` mid-match hands your seat to a bot. One alarm runs bots
and autoplay seats, the 19 s human timeout (`TURN_MS` in `domain/timing.ts`: autoplay plays that one turn; `missTurn`
turns autoplay on after 3 missed turns in a row, counted in `match.missed`; a click anywhere turns it off) and the 1-hour empty-room delete.

## Rules that must not break

- Never send hidden cards to the wrong player: the anti-cheat promise of the game.
- Durable Objects must stay SQLite-backed (`new_sqlite_classes`): the only kind on the free plan.
- Durable Object migrations are append-only: never edit the `v1` tag, add a new one.

## Checking your work

`npm run check` runs lint, format check, typecheck, tests and build. For the server, run
`npm run dev` and `curl` the `/api` routes. For anything visual, open the dev server in a
browser and take a screenshot.

## Milestones

| # | Milestone | Size | Status |
| --- | --- | --- | --- |
| M1 | Setup: Vite + three.js + TS, Worker + Durable Object skeleton, CI, docs | S | ✅ done |
| M2 | Rules engine 1: 72-tile board, base, home lane, movement, jump limit, kills, invincible start, home entrance block | M | ✅ done |
| M3 | Rules engine 2: all cards (7 split, 5, red 10/J/Q, K), burn/pass, deal 4-4-5, turn order, teams, win | M | ✅ done |
| M4 | Bots: legal moves, prefer kills and sabotage | S | ✅ done |
| M5 | Flat 2D debug board, play a full game to check rules | S | ✅ done |
| M6 | Online rooms: create/join by code or link, name, pick seat/team, host starts, bots fill seats | M | ✅ done |
| M7 | Online play: hidden hands, network moves, reconnect, 15 s turn timer then bot plays, rematch | M | ✅ done |
| M8 | 3D majlis: room, low table, warm light, chandelier, PS1/CRT look | M | ✅ done |
| M9 | 3D board: wooden board, grooves, marbles, movement | M | ✅ done |
| M10 | Players: floating heads, hands with cards, snack trays | M | ✅ done |
| M11 | Cameras (first person / top-down, `V`) + picking cards and marbles + legal move highlights | M | ✅ done |
| M12 | Procedural sound, mute toggle | M | ✅ done |
| M13 | Taunts / quick emotes with sounds | S | ✅ done |
| M14 | Phone menu: phone left hand, tea right, Play / Chaos (soon) / Settings, name, room code | M | ✅ done |
| G1 | Render pipeline: full resolution, softer CRT filter, no vertex wobble, Low/Med/High presets, sharp phone and cards, dev fps meter | M | ✅ done |
| G2 | Lighting: chandelier shadows (Med/High), blob shadows (Low), bloom glow, lanterns/candles, better materials (shiny marbles, brass, glass) | M | ✅ done |
| G3 | Room and table detail: smoother table, cushions, arches, chandelier, sharper procedural textures | M | ✅ done |
| G4 | Board, marbles and phone: carved board, deeper grooves, round glossy marbles, proper phone model | M | ✅ done |
| G5 | Characters: smoother faceless heads, hair, beards, shemagh folds, hands with fingers holding cards, phone and tea | M | ✅ done |
| M15 | Settings (Master/Effects/Taunts volume, Graphics Low/Med/High), How to play pages on the phone, Esc raises the phone in game | M | ✅ done |
| M16 | Logo (full + small icon), favicon, share image | S | ✅ done |
| M17 | Deploy to Cloudflare (free workers.dev for now), release 0.1.0 | S | ✅ done |

## Usage log

| Milestone | Size | Usage before | Usage after |
| --- | --- | --- | --- |
| M1 | S | 9% | 10% |
| M2 | M | 10% | 13% |
| M3 | M | 13% | 15% |
| M4 | S | 15% | 16% |
| M5 | S | 16% | 17% |
| M6 | M | 17% | 19% |
| M7 | M | 19% | 22% |
| M8 | M | 22% | 24% |
| M9 | M | 24% | 27% |
| M10 | M | 27% | 29% |
| M11 | M | 29% | 36% (many screenshots: keep image checks few) |
| M12 | M | 36% | 38% |
| M13 | S | 38% | 40% |
| M14 | M | 40% | 46% (many screenshots) |
| G1-G5 | 5 x M | 46% | 58% |
| M15-M17 | M + S + S | 58% | ? |
| Rework R1-R5, C4, D, E, F, G, J, K, L, M and release 0.2.0 (one session, new weekly usage) | many | 7% | about 40% |
| Feedback round 1: plan + S1-S3 | S + S + M | 0% | 9% |
| S4 | M | 9% | 13% |
| S5 | M | 13% | 15% |
| S6 | M | 15% | 19% |
| S7 | M | 19% | 23% |
| S8 | M | 23% | 27% |
| S9 | M | 27% | 31% |
| S10 | M | 31% | 33% (session reset after this; screenshots at 1 fps cost the most) |
| S11 | S | 33% | 37% |
| S12 | M | 37% | 40% |
| S13 | M | 40% | 43% |
| S14 | S | 43% | 44% |
| S15 | S | 44% | 46% |
| Buttons, README, release 0.3.0, playtest | S + S | 46% | 51% (README and playtest screenshots cost the most) |
| Redesign plan + N1 (new weekly usage) | M | 0% | 6% |
| N2 | M | 6% | 8% |
| N3 | M | 8% | 11% |
| N4 | M | 11% | 12% |
| N5 | M | 12% | 14% |
| N6 | M | 14% | 18% |
| N7 | S | 18% | 19% |
| N8 release 0.4.0 | S | 19% | 20% |
| P1-P4 (new weekly usage) | S + S + S + M | 0% | 8% |
| P5-P12 release 0.5.0 | 7 x M + S | 8% | 21% |
| Round 3 Q1-Q9 (new weekly usage) | 3 x S + 5 x M + S | 3% | 17% (about 1.5% per milestone; screenshots for the logo and play flow cost the most) |
| Round 3 follow-ups: user's logo, sounds, highlights, Ace, 5 | 2 x M | 17% | ? |
| Round 5 S1-S13, release 0.7.0, README screenshots | 6 x S + 7 x M | 20% | 35% (about 1.1% per milestone); README screenshots + CI fix after it: 35% to 39% |
| Round 6 F1-F21, release 0.8.0, README screenshots | 21 milestones (S/M) | 3% | 41% before release; release, screenshots, deploy about 3% |
| Round 7 H1 | S | 1% | 2% |
| Round 7 H2-H10 | 4 x S + 5 x M | 2% | 14% (about 1.3% per milestone) |
| Round 7 H11-H20 | 2 x S + 8 x M | 14% | 32% (about 1.8% per milestone) |
| Round 7 H21-H27 and release | 2 x S + 5 x M | 32% | 44% (about 1.7% per milestone) |
| Round 4 R1-R15, release 0.6.0 (new weekly usage) | 6 x S + 9 x M | 3% | 20% (about 1.1% per milestone; browser checks and screenshots cost the most) |

## Redesign 2026-12-03 (0.4.0): the plan, finished

Approved by the user; the decisions are in docs/braindump.md items 18, 19, 26, 30, 45. Answers:
other hands = face-down card backs by each seat; names = walnut pill at each table edge with
taunt bubbles and a turn glow; in-game room stays, dimmed; seats = joining fills the next free
seat, host moves anyone (seats or spectators), full room = spectator.

| # | What | Size | Status |
| --- | --- | --- | --- |
| N1 | Board: 19 holes per section (blank ring + 1-18), 76 total, sharp corners on 5, 10, 15 and the ring; rules tests, bots, debug board, braindump | M | done |
| N2 | Camera: remove POV, `V`, free look; menu = seated majlis view, match = fixed top-down tilted toward you, room dimmed | M | done |
| N3 | No characters: delete heads/hands (keep card faces); own cards in a row bottom left, half hidden, rise on hover; card backs by each seat; played card to the middle, no pyramid | M | done |
| N4 | Seat pills at table edges, taunt bubbles, turn glow; red Q pick on card backs; burn flow without the camera turn | M | done |
| N5 | Centre window replaces the phone: menu, settings, how to play, Esc pause, match end | M | done |
| N6 | Lobby: name, Make room, copy link; 4-seat diagram; join fills seats, host moves anyone; spectators (server + tests) | M | |
| N7 | HUD pass: autoplay note bottom right, server note hidden in a match, Taunt and Autoplay hidden for watchers | S | done |
| N8 | Docs, README, release 0.4.0 (tag `v0.4.0`) | S | done |

## Feedback round 2 (2026-12-06, toward 0.5.0): approved plan

User answers: logo = bold ink comic (lower half of an angry face, teeth crushing a marble); kill sound = a random mocking sting each kill; effects bold but scaled by the Graphics preset; drag a card into the card well (or flick it) to play, short of it slides back. Sounds: free CC0 audio is allowed (overrides "assets made in code" for audio; credit in THIRD-PARTY-NOTICES.md). Custom cursors are wanted (overrides the global "no custom cursor" rule). Also: make yellow marbles stand out from the light holes.

| # | What | Size | Status |
| --- | --- | --- | --- |
| P1 | Quit game in the pause menu (tap twice); the server gives the seat to a bot (`{t:'quit'}`, `leave(lobby, id, true)`) | S | done |
| P2 | Autoplay: 15 s away plays one turn only; 3 missed turns in a row turns autoplay on; cards grey out, "Autoplay is on. Click anywhere to turn it off." | S | done |
| P3 | Custom cursors in code (`public/cursors/*.svg`, set in style.css; `controls.ts` sets `canvas.dataset.cursor` hand/fist): wooden arrow, open hand over anything pickable, fist while pressed | S | done |
| P4 | Bigger name tags centred on the cushions (`CUSHION_R` in majlis.ts), gold glow on turn; the player to move (`Seats.thinking`) lifts and fans their card backs, lifting one at a time | M | done |
| P5 | Bigger card backs (`BACKS_SCALE` 1.65) and pile cards (`SCALE` 2, `SHOW_SCALE` 3.9); new cards fly in one by one from the middle (`DEAL_MS`, `DEAL_GAP_MS`, `settle` overshoot in seats.ts); your row slides when a card leaves | M | done |
| P6 | Thrown cards swirl to the middle in a shrinking loop with a ripple (pile.ts, `CARD_MS` 760); your row breathes when up, the hovered card grows, leans and nudges its neighbours | M | done |
| P7 | Drag and throw (controls.ts `grab`/`release`, seats.ts `drag`, `thrownFrom`): let go within 1.15x the well's screen radius, or a flick faster than 1.1 px/ms toward it, plays the card; else it slides back. Not tried by hand yet | M | done |
| P8 | `src/scene/effects.ts`: each move picks dust, whoosh or sparkle (`newMove` on every played card) for trails and landings; kills burst in the victim's colour; amount 0.35/0.7/1 by preset. Yellow is lemon `#ffd60a` with amber swirls and a colour boost; every marble has a dark halo under it | M | done |
| P9 | CC0 recordings in `public/sounds/` (Kenney Casino Audio, OpenGameArt laugh and crowd; credits in THIRD-PARTY-NOTICES.md), loaded on the first click (`sample()` in sound.ts, falls back to the synth). Kill = thud + clack + a random sting (`STINGS`: laugh, sad trombone in code, crowd, buzzer). Your turn = card fan + soft low chime; reshuffle = shuffle sound. Ogg only (no old Safari) | M | done |
| P10 | New logo: ink comic lower face, clenched teeth crushing a red marble, steam from the nose (`public/logo.svg`; `favicon.svg` is the same art cropped to the mouth); PNGs and og.png re-rendered; card backs show the favicon in a gold medallion | M | done |
| P11 | `Seats.middle` ('burn' / 'victim') moves your own row to the middle of the screen. Red 10: click one there, `#center-note` says "Pick a card to burn". Red Q victim: `{t:'peek', index}` relays the attacker's hover to the victim only; with no peek for 1.5 s (bots, offline) the hover wanders at random. Not seen in a real 2-browser room yet | M | done |
| P12 | Docs, README, release 0.5.0 (tag `v0.5.0`, notes in `docs/releases/v0.5.0.md`) | S | done (push and deploy waiting for the user's OK) |

## Feedback round 5 (2026-12-08, toward 0.7.0): approved plan

User answers: throw sound = soft paper snap + wood tap; wheel = right-click opens, hover a category, left-click a line, left-click elsewhere or Esc closes (like GTA V's weapon wheel, walnut/brass/beige, zen); pause menu = sound on/off, volume, graphics, How to play, Copy room link (Autoplay stays bottom right); contrast = darker holes + richer marbles; team quick chat never talks about cards; customisation: trail unlocked now, marbles/cards/table "Coming soon". Run without stopping.

| # | What | Size | Status |
| --- | --- | --- | --- |
| S1 | No clipping: `clearance()` in seats.ts lifts each card back until its corners and edge midpoints clear the board (`BOARD_TOP`), its lip and the table; the fan floats 9 cm; pile flips lift by the card's size | M | done |
| S2 | Throw sound: `toss()` = Kenney `flip` (lowpass 3.8 kHz) + quiet low `wood` tap; the Pixabay `card-throw` clips and their notice removed | S | done |
| S3 | Red 10 can now move 10 too (rule change: `fixedSteps` in game.ts, braindump 40-41, rules text, test); pills Move / Next player burns | S | done |
| S4 | 7 split: after A's spot, every marble that can take the rest floats with its path and landing (`hints` group in controls.ts) until you pick one | M | done |
| S5 | Contrast: honey holes (`#b98c58` to `#4b2f17`), `PLAYER_COLORS` deeper (yellow `#ffc21a` gold), darker halo rim (`blobTexture`) | S | done |
| S6 | Background tab: main.ts `frame(t, draw)`; a 250 ms timer runs it without drawing while `document.hidden`; sound.ts `level()` is 0 while hidden. Not tried in a real hidden tab | M | done |
| S7 | Your cards rise when the mouse is on them and drop when it leaves: `overHand` in main.ts projects their bounding box, 16 px margin | S | done |
| S8 | Choice pills: polished brass in a walnut ring, number badge, label + hint line (`HINT` in controls.ts); number keys pick a pill | S | done |
| S9 | Pause menu: `#settings-controls` (sound on/off moved in from `#tools`, sliders, graphics) is moved into `#pause-panel` in a match; `#copy-game` online; How to play stays; `#lobby` z-index 20 over the notes. The top right loses the Taunt button in S11 | M | done |
| S10 | `#customise` aside (made in ui.ts, placed after `#lobby`, styled in style.css): Marble trail (the `#trail` button, moved out of Settings) + locked Marble colours, Card style, Table style; shown on the home and room screens only, under the window below 1100 px | M | done |
| S11 | `ChatWheel` (src/lobby/wheel.ts, SVG): right-click the table or T opens it in a match you play in; inner ring = groups, hover fills the outer ring, left-click a line sends it; left-click elsewhere, right-click or Esc closes. Taunt button, `#taunts` menu and `#tools` buttons gone; the turn pill is alone top right (`#game` top 1rem) | M | done |
| S12 | `CHAT` in domain/taunts.ts (Taunts, Team, Messages, Compliments, Ragebait; `isChat`, `chatLabel`, `isTeamChat`, tested: no card talk in Team). Same `{t:'taunt', id}` message; the server's `tauntAll` sends team lines only to the speaker's team; team bubbles have a green edge and "Team:"; non-taunt lines play `sounds.chat()` | M | done |
| S13 | Tested: team chat routing with 3 WebSocket clients on the dev server (partner yes, opponent no), checks green. Release 0.7.0: version, `docs/releases/v0.7.0.md`, README, roadmap. Hero screenshot not refreshed | S | done |

## Feedback round 7 (2026-12-11, toward 0.9.0): approved plan

User answers: red 10 gets the same fix as red Q; bots = B (self-play tuning) then C (Racer/Helper/Blocker/Hunter personalities, Adaptive counters your style) then A (look-ahead, measure DO CPU first); a "block" = your marble stopped an opponent's possible move (on your start, or in the way of big cards), a bit of everything; Customise extras = marble finish, home-run celebration, victory pose; 7 card designs (Minimal, Noir, Vintage, Majlis Gold, Big & Bold, Neon Night, Desert Sand), face only, client side (each player sees their own pick), made in code; home marker = arrow in each owner's colour above the home lane, yours bigger and pulsing; kill animation = each player's pick seen by all, random each kill until picked (names: Camel Stomp, Mortar & Pestle, The Slipper, Bakhoor Puff, Iftar Cannon, Quicksand, Sinkhole); Ready = every seated human incl. host, empty seats become bots and count ready; everything unlocked (unlocks later with accounts); stats per match only. Customise = one scrollable panel on the LEFT on Play online / Join / Play with bots / lobby (sketch is a reference), settings (bot level etc.) on the right, card design panel on the right too; board is the host's pick online (greyed in Customise there), yours offline; picking a board swaps the table behind the menu; each board name has a small preview circle; "Table style" removed.

| # | What | Size | Status |
| --- | --- | --- | --- |
| H1 | Red Q and red 10 hit only the very next seat; no cards there = played for nothing (game.ts, bot.ts, taunts.ts, test) | S | done |
| H2 | Menu camera recentres over the menu, Leave button in the room, empty rooms close after 30 s | S | done |
| H3 | Home markers: owner-colour arrow above each home lane, yours bigger and pulsing | S | done |
| H4 | 7 split: second marble shows the remaining steps at once, second click moves | S | done |
| H5 | Customise panel rework (left, scrollable, board design with swatches, locked online, marbles wait moved in, table style gone) | M | done |
| H6 | Big live marble preview, trails as buttons with a 3 s preview | M | done |
| H7 | Marble finishes | M | done |
| H8 | Card designs 1: panel + Minimal, Big & Bold | M | done |
| H9 | Card designs 2: Noir, Vintage | M | done |
| H10 | Card designs 3: Majlis Gold, Neon Night, Desert Sand | M | done |
| H11 | Kill animations 1: synced pick + Camel Stomp, The Slipper, Bakhoor Puff, Iftar Cannon | M | done |
| H12 | Kill animations 2: Mortar & Pestle, Quicksand, Sinkhole | M | done |
| H13 | Home-run celebrations | M | done |
| H14 | Lobby seats: click empty seat, "Switch seats?", click again; host drag and drop | M | done |
| H15 | Ready button, "2/4 ready", start gate, 3-2-1 countdown and sounds | M | done |
| H16 | Host kick and room lock | S | done |
| H17 | Stats: swaps, ragebaits, blocks | M | done |
| H18 | End screen: team win moment, game + personal stat boards, badges | M | done |
| H19 | Victory pose, Play again back to the lobby | M | done |
| H20 | Last-card warning on your pill | S | done |
| H21 | Partner signals | M | done |
| H22 | Replay last move | M | done |
| H23 | Watcher emote reactions | S | done |
| H24 | Bots B: self-play tuner + attack/defence/partner/block sense | M | done |
| H25 | Bots C: personalities, Adaptive counters | M | done |
| H26 | Bots A: look-ahead for Hard and Adaptive | M | done |
| H27 | Release 0.9.0 | S | done |

## Feedback round 6 (2026-12-09, toward 0.8.0): approved plan

User answers: each player picks 1 of 20 marble colours (10 opposite pairs, "In use" when taken; teams shown by a team edge on name tags); adaptive bot learns within one match from public info only; graphics = live Low/Medium/High/Ultra dropdown + SMAA; move history = last 8 (server sends only 8), host can turn it off; boards = current rosewood + white marble with bronze-gold lines (ref img 1) + ebony with cream holes and white suits (img 4) + light oak + walnut with brass inlay + green jade with gold lines, layout unchanged; where marbles rest = rim slot, box of 4 beside the start, or inside a card-suit shape, chosen by the host (offline: you); timer = 19 s circle clock beside the moving player's name tag, red blink + shake in the last 5 s, no numbers; bot moods = new angry/crying lines + Alright/Please on setbacks (a 5 pushing them back out of home reach, kills, red Q/10), happy lines sometimes; Play with bots: pick difficulty (Adaptive too), then colour, board, rest style, trail (no random board). Card designs come in a later update.

| # | What | Size | Status |
| --- | --- | --- | --- |
| F1 | Burn all: hand clears (online every update re-sent the lobby, `setSeat` reset the shown-hand cache), the whole hand is flung at the pile in one bunch (`Seats.leftCards`, `Pile.throw(..., bunch)`) | S | done |
| F2 | Red J: own marble on own start can be swapped (game.ts, test, braindump 41); flow: own marble floats, targets blink (`Controls.swapTarget`), click or Enter a target (floats), again swaps. `Board.highlight` is now a white blink (part of F4) | M | done |
| F3 | Yellow marble: lemon `#ffea2e`, bold dark bands (`marbleTexture(..., bold)`), its own soft glow (`userData.glow`, kept by highlight and kill flash), 1.3x halo; CSS `--yellow` to match. Screenshot checked | M | done |
| F4 | White blinking hints on every marble a hovered or played card can move (done by F2's `Board.highlight` blink: hover preview and thrown card) | S | done |
| F5 | Your cards rest at half brightness off-turn and ease bright on your turn (`Seats.myTurn`, set in `burnView`) | S | done |
| F6 | Turn timer 19 s (`TURN_MS`): `.clock` dial inside each name pill (main.ts `turnClock`, `showClocks` per frame), red blink + shake last 5 s (reduced motion: blink only); seconds gone from the turn bar. Bots have no clock (no deadline) | M | done |
| F7 | Move history: `viewFor` sends the last `LOG_SHOWN` (8) lines plus `logged` (total count, used by `throwPlayed` and `renderLog` to spot a new move); tested | S | done |
| F8 | Chat wheel: rounded segments (round-joined stroke, `ROUND`), calm walnut with warm sand hover, hand cursor, wider rings, labels shrink to fit (`fit`, `data-room`) | S | done |
| F9 | Graphics: `#graphics` row of 4 radio buttons (Low/Medium/High/Ultra), `applyQuality` in main.ts switches live: `Retro.apply` rebuilds the composer (MSAA, bloom, SMAA on High/Ultra) and recompiles shaders when shadows toggle, `Majlis.setPreset` (spot shadow, lantern lights), `Board.setBlobs`, `effects.amount`. Ultra renders at 2x or more (`minRatio`, supersampling), 8x MSAA, 4096 shadows | M | done |
| F10 | Menu look-around: `lookAim`/`lookNow` in main.ts bend the seat view toward the mouse (held still over `#lobby`/`#customise`, zero in a match); Customise box 18rem, brass edge and glow, bigger text (sits under the window below 1250 px) | M | done |
| F11 | Play online screen: name, Create room, then a code box (code or pasted link) + Join room; a room link fills the code; the room shows its code (`#room-code`). `sit(lobby, id, to)` in domain/lobby.ts (tested), `{t:'sit', to}` on the server: anyone takes an empty seat or gets up to watch; the host still moves others. Tested with 2 WebSocket clients | M | done |
| F12 | Room settings (`RoomSettings`, `settingsOf`, `setSetting` in domain/lobby.ts, tested; `{t:'setting', key, value}`, host only, before the start; `lobbyView.settings`): bot level used by the server's bots; history off sends only the newest log line and hides `#log`. `#room-settings` rows of `.choice` buttons (disabled for guests). Board and rest style rows join in F13/F15, Adaptive in F18 | M | done |
| F13 | Board looks: `BOARD_STYLES` in scene/boards.ts (face colour, wood streaks or stone clouds and veins, hole gradient, line colour, edge wood, roughness, optional suits), `boardTexture(style)`, `Board.setStyle` (live). Ids `BOARDS` + `settings.board` in domain/lobby.ts (host's Board row; `onBoard` hook). Rosewood, White marble, Ebony with suits; screenshots checked | M | done |
| F14 | Light oak (mid-brown holes so blue and green show), Walnut (brass lines, honey holes), Green jade (stone, gold lines, pale holes, roughness 0.55 against glare); screenshots checked | M | done |
| F15 | Where marbles wait (`RESTS` rim/box/suit, `settings.rest`, host row 'Marbles wait'): `baseHole(p, i, style)` in layout.ts (module-level `setRest`, shortcut noted), box = 2x2 in a rounded square, suit = diamond of 4 inside a big engraved suit, both at `CORNER_R` 0.75; overlap test runs for every style. `Board.setLook(style, rest)` repaints and moves waiting marbles | M | done |
| F16 | 20 marble colours: `MARBLE_COLORS`, `resolveColors` in domain/colors.ts (tested; a clash goes to the earlier seat, free seats take their usual colour or the first free one). Pick sent in `join` (`color`, like `trail`), `Seat.color`, `lobbyView.colors`. Customise `#colors` swatches (pairs stacked, In use = another player's), localStorage `color`; `onColors` hook repaints marbles (`Board.setColors`: light colours get dark bands, glow, wide halo), paths, trail tints, name dots, log. Name tags: team edge (A gold, B teal) | M | done |
| F17 | Adaptive read: domain/adaptive.ts `judge` (the played card's every option on the same table: quality = score rank, caution = danger rank), `observe` folds it into a per-seat `Read` (moving average), `skillOf`. Tested (kill = 1, miss = 0; hard bot rates > 0.7, random < 0.55). Server keeps `match.reads` (human plays only, fresh each match), offline `reads` in `startOffline`. Not used to play yet (F18) | M | done |
| F18 | Level `adaptive` (in `LEVELS`: host Bots row, Play with bots button): `adaptiveStrength` = the other team's humans' skill + 0.1, minus 0.3 x our lead (0.15..1); low strength adds random weak moments and noise, high adds caution; above 0.75 it counts cards (`cardOdds`: unseen cards' share per distance vs a fresh deck weighs `danger`). Server and offline pass `reads`. Tests: strength follows the read and the score, counting, beats easy bots. Measured over 30 games vs medium: hard 16, adaptive 18 (the game is luck-heavy) | M | done |
| F19 | Bot moods: `botMoods(before, after, by, play, bots, random)` in domain/taunts.ts (tested): a marble pushed by an opponent (5, red J) 70% cross line, killed 50% sulk, red 10/Q victim 50%, a bot killer gloats 50%, a bot bringing a marble home cheers 30%; new wheel group Moods (Seriously?, Why me?, Noooo, *sobs*, Yes!, Revenge time). Server queues `moods` and sends them after the broadcast; offline `moods` in startOffline | S | done |
| F20 | Play with bots screen: rows for Bots (with a note per level), Board, Marbles wait (`choiceRow` helper in ui.ts, saved as localStorage `bots`, `board`, `rest`; the board behind the menu repaints at once), Customise box beside it for colour and trail, Start game | S | done |
| F21 | Release 0.8.0: version, `docs/releases/v0.8.0.md`, README (features, controls, new screenshots: table on walnut with the clock, Play with bots, room with host settings, six-board collage; menu.jpg dropped), roadmap, braindump, CLAUDE.md. Tagged `v0.8.0`, pushed and deployed (user's go) | S | done |

## Feedback round 4 (2026-12-08, toward 0.6.0): approved plan

User answers: board B (+ board, base in the corner by your start); 7 = click A and its spot (A floats), click B (floats, shows the rest), click B's spot, both move together; move log = card + plain words, newest on top, kills highlighted, whole match; effects = all four ideas (per-colour sets, shared tinted set, own pick in Settings seen by everyone, combos on kills and home); court cards match the number cards' style; card back = mouth + marble crop of the new logo (`E:\Abdullah Work\jackarooarena\logo\jackarooarena new logo.jpeg`); throw sound = trim to the flick + soft thud. Run without stopping.

| # | What | Size | Status |
| --- | --- | --- | --- |
| R1 | + board mock-ups (A, B) | S | done |
| R2 | + board: `BOARD_TURN` in layout.ts turns track, homes and bases 45°; numbers turned in board.ts; tests | M | done |
| R3 | Card backs never clip: `BACKS_R` 0.785 (clear of the board edge), 4 mm up | S | done |
| R4 | New logo: `public/logo.jpg` (menu), `logo-mark.jpg` (mouth + marble crop: card backs, icons), og.png (`?v=2` in index.html so link previews refresh) | S | done |
| R5 | Throw sound: `toss()` starts takes 1 and 3 at the flick (180 / 125 ms, 8 ms fade in), lowpass 5.2 kHz, quiet low `thud` under it. Not heard yet | S | done |
| R6 | Court cards (`courtHalf` in cards.ts): K bearded with tall crown, ermine and sword; Q long dark hair, tiara, pearls, rose; J young, plumed cap, ruff, spear | M | done |
| R7 | Path and landing highlights hole-sized (0.0185 / 0.019) with `dishTexture` in controls.ts: dark walls, light pooled in the middle, grain, lit lip | M | done |
| R8 | 7 split: after A's spot, A keeps floating with its path in `held`, B floats when picked (`Board.raised` is now a list), one split play moves both at once; Esc or clicking A again = `undoFirstHalf`. Not tried by hand | M | done |
| R9 | Move log: `Game.log` (`LogEntry`: by, play, killed; public info) sent in `viewFor`; `logLine` in rules.ts (tested); `#log` list in `#game` opens on hover (style.css), newest first, kills red | M | done |
| R10 | Effects (effects.ts): 10 looks (`TRAILS`), 6 shared + each colour's own (red embers, blue ripples, yellow sparks, green leaves), all tinted in the marble's colour; `newMove` mixes 1 or 2 per colour (or the player's `chosen` look) | M | done |
| R11 | Settings button `#trail` (ui.ts) cycles Surprise me + 10 looks, saved as localStorage `trail`; sent in `{t:'join', ..., trail}` (re-sent on change), kept on the `Seat` (`TRAILS`, `isTrail` in domain/lobby.ts, tested), `lobbyView` seats carry `trail`, `onTrails` hook sets `effects.chosen`; offline you are seat 0 | M | done |
| R12 | Kills: shockwave ring + burst + camera shake (`Effects.shake`, applied in main.ts); first landing in home: ring + star fountain (`effects.home`, `celebrated` set in main.ts). Particles die before headless Edge shows them: not seen moving yet | S | done |
| R13 | `throwPlayed(view)` in main.ts finds the played card in the move log when the deck ran out (it flies in, then `clearPile` sinks the pile after `CARD_MS` + 700 ms); `ownThrown` + `Pile.take` pull your card back when autoplay played another; number keys pick a marble once a card is thrown, Enter moves it (`movable`, `pickMarble`, `chooseSpot` in controls.ts). Top pill vs turn bar: no overlap at 1280 px, left as is | M | done |
| R14 | Tested: 400 bot games (171,538 plays, all levels) kept rules, card count, log and hand privacy; largest view 48 KB late in a game (the log). Browser: the 7 flow driven step by step (A floats, A+B float, undo, one split sent), 90 s bot game with no page errors. Fix: a 7 always stops for marble B, even when only one can take the rest | M | done |
| R15 | Release 0.6.0: version bump, `docs/releases/v0.6.0.md`, README (features, controls, hero screenshot), roadmap (ideas list from round 4 added). Tag `v0.6.0`; push and deploy wait for the user | S | done |

## Feedback round 3 (2026-12-07): approved plan, built

User answers: sounds from more Kenney CC0 packs; kills = every simple sound mixed at random so each kill feels different; logo in flat comic colours; keep going without stopping.

| # | What | Size | Status |
| --- | --- | --- | --- |
| Q1 | Thinking fan: each fanned back a hair in front of the last (`FAN_STEP`), lower pivot, no clipping | S | done |
| Q2 | Update queue: card, then marbles, then the deal (one player at a time from the opener), then the turn; server waits `tableMs`; turn bar follows the table | M | done |
| Q3 | Throws: yours from your hand; others flip face up (4 random ways) then float in, quarter turn from the sides | M | done |
| Q4 | Hover a card to preview all its moves; click throws it at once; one click on a marble shows its path, a second moves it | M | done |
| Q5 | Unplayable cards grey (`Seats.playable`); `#burn-note` "No valid cards, pick one to burn" above your cards | S | done |
| Q6 | Kenney Interface + Impact packs, one sound per action, random kill mix; stings, chips, dice, laugh, crowd removed | M | done |
| Q7 | Slim brass scrollbar everywhere (style.css top) | S | done |
| Q8 | New logo, favicon, PNGs, og.png (`node tools/assets.mjs`) | M | done |
| Q9 | Docs | S | done |

## Current state

- **Round 7 so far (H1-H10, 2026-12-11):** red 10/Q hit only the very next seat (braindump 51). Menu view drifts back to centre over the menu; `#leave-room` in the room; `IDLE_MS` 30 s. Home arrows (`Board.arrows`, `board.you` set in `onSeat`). 7 split: second click on the second marble moves both (controls.ts). Customise (`#customise`, left, scrolls) shows on entry/bots/room only: big marble (`scene/preview.ts`, its own small WebGLRenderer, draws only while visible; `previewTrail` hook plays a trail for 3 s), colours, trails as buttons, looks rows from `LOOKS` in domain/lobby.ts (per-seat `looks` sent in `join`, checked by `cleanLooks`, `onLooks` hook; now `finish`: swirl/glossy/matte/glass/metal/pearl via `dressMarble` in board.ts), Board design with swatches + Marbles wait (`renderLook`: yours offline, host's online, locked for others; a new room takes the host's saved picks once, `sentLook`). Card design panel (`#card-design`, right): 8 face styles in cards.ts (`CARD_STYLES`: classic, minimal, bold, noir, vintage, majlis, neon, sand; `setCardStyle` redraws every cached face in place; `cardThumb` for buttons; saved in localStorage `cards`, never sent). Add new looks (kill, celebration, pose) by extending `LOOKS` + `LOOK_TITLES`/`LOOK_NAMES` in ui.ts.
- **Round 7 H11-H20:** kill animations in `scene/kills.ts` (`KillShow`, props made in code, start at the hit; `LOOKS.kill`, 'surprise' picks at random; main `onKill(m, killer)` uses the killer's owner's look). Home celebrations are `Effects.home(at, color, look)` variants (`LOOKS.home`). Victory poses: `poseOffset` in board.ts, `board.party` set on a win (`LOOKS.pose`). The preview shows kills, celebrations and poses (`showKill`, `showHome`, `showPose`; `preserveDrawingBuffer` on so screenshots catch it). Lobby: tap an empty seat twice to sit (`confirm` in renderSeats), host drag and drop (`move`), Ready (`setReady`, `lobby.ready`, start refuses until all seated are ready), `COUNTDOWN_MS` 3-2-1 (server adds it to the first deadline/bot time and sends `countdown`; client `holdUntil` in main), host `kick` (bans the id, closes their socket with `kicked`) and `locked` room setting. Stats: `swaps`, `blocks` (`countBlocks` in game.ts, called only for real plays: server and offline, never in bot lookahead), `ragebaits` (server, on `rage-` chat). End screen `#end` (ui.ts `showEnd`, badges MVP/Butcher/The Wall/Menace/Trickster/Arsonist/Marathon); Play again sends `again` (server `backToRoom`: started false, ready cleared; game views are only sent while `lobby.started`) and shows the room, offline the bots setup. One-card pills: `data-last`.
- **Round 7 H21-H26:** partner pings (`ping` message, server sends to the pinger's team only, 500 ms gap; main raycasts Alt/middle-click onto the board top; controls ignore those clicks; `Effects.ping`). Replay (`lastMove` in main, `Board.place` then `setPositions`; R or `#replay`). Watcher reactions (`REACTIONS` in taunts.ts, server `react` only from spectators, shares the taunt gap; `.reaction` floats). Bots: `evaluate(game, player, Weights)` in bot.ts with `WEIGHTS` from `tools/tune-bots.ts` (self-play, nudge and keep at 57%+ of 100 games); `STYLES` racer/helper/blocker/hunter via `styled()`, server picks one per bot seat (`match.styles`), offline in main; Adaptive uses `counterStyle(reads)`. Hard and Adaptive above 0.7 look one move ahead (`reply`: top 3 plays, 2 guessed hands from unseen cards, skipped past 30 plays); beat the plain bot 55% in 300 games; tuned WEIGHTS beat the hand-set ones 78% of 200 games, and set `partner` to 0 (helping comes from the Helper style). Cost measured with `npx tsx tools/bench-bots.ts`: about 1 ms a move, p99 7 ms, p99.9 15 ms (Node; the free Durable Object CPU limit was not hit in tests but watch the logs after deploy).
- **Round 7 not checked by hand:** pings and reactions with two browsers, replay in a real game, kill animations, celebrations and poses in a real game (headless Edge is too slow to catch them; their logic was checked), the 3-2-1 number on screen, Play again and Ready in a real 2-browser room, kick and lock with two browsers, blocks counts in real games, Leave room in a real 2-browser room, the 30 s room delete, the 7 split second click with a real mouse, Noir courts in Safari (no canvas filter: colour courts), the preview trail animation at real fps, glass finish over light holes.
- **After round 6 (0.8.0, 2026-12-09):** see the F1-F21 table above. Not checked by hand yet: the red J two-click swap and Burn all throw with a real mouse, how Adaptive bots feel over a whole game (numbers in `adaptiveStrength` in bot.ts are first guesses), mood bubbles in a real game, every one of the 20 colours on every board, the turn clock in a real online room. Known: settings can't change after the first start of a room; other players' Burn all throws one card, not the whole hand.
- **After round 5 (0.7.0, 2026-12-08):** card backs keep every corner above the board and table (`clearance()` in seats.ts); the player to move lifts a floating fan. A red 10 moves 10 or makes the next player burn (rule change, braindump 40-41). 7 split: after A's spot, all marbles that can take the rest float with paths. Deeper honey holes, deeper marble colours (yellow `#ffc21a`), dark halo rim. The game runs on a 250 ms timer while the tab is hidden (`frame(t, draw)` in main.ts). Your cards rise and drop on hover of the cards (`overHand`). Brass choice pills with number keys and hints. Pause menu holds sound, volume, graphics, How to play, Copy room link (`#settings-controls` is moved into `#pause-panel` in a match). `#customise` box beside the menu (trail works; marbles, cards, table locked). Right-click quick chat wheel; team lines go only to that team (server `tauntAll`). README screenshots refreshed (menu, room, table with the log, wheel).
- **Round 5 not checked by hand:** how the new throw sound feels, a real hidden tab, a real player's thinking fan near the board edge, the wheel and team chat in a real 2-browser room (routing was tested with 3 WebSocket clients on the dev server).
- **After round 3 (2026-12-07):** the logo is the user's own art (`public/logo.jpg` from `E:\Krita Projects\Jackaroo Arena\jackarooarena logo.jpg`; `public/logo-mark.jpg` = its mouth for card backs and icons; `node tools/assets.mjs` re-renders PNGs and og.png). Marbles use the 0.5.0 recordings again (user: they were better); kills = glass clack + knock/smash/thud + a realistic tail; hover = short card brush, marble pick = glass tap. A played card (anyone's) plays `card-throw-1..3.ogg`, cut from the user's Pixabay file in `E:\Abdullah Work\jackarooarena\sounds` (noise removed with noisereduce, trimmed; Pixabay Content License, the only non-CC0 sound). Path holes are filled in your colour, landing holes filled white; a picked marble floats up (`Board.raised`); a marble with several moves (Ace 1 or 11, a 7) shows them in turn every 900 ms (`CYCLE_MS` in controls.ts). A 5 can now move your own marble off your own start (braindump 44 updated, test added).
- **Round 3 not checked by hand yet:** how the new sounds feel together, the deal pace (`DEAL_GAP_MS` 110, `DEAL_SEAT_MS` 260), the hover preview with many marbles out, a 7 split with the new flow, a real online room with the update queue (a slow tab drops to the newest update after 3 waiting).

- **0.5.0 (the lively update, plan above) is pushed, tagged `v0.5.0` and deployed (2026-12-06).** Not tried by hand yet: drag and throw with a real mouse, the red Q peek in a real 2-browser room, a real red 10 burn, quit mid-match online, how the new sounds feel.
- **Released before:** 0.4.0 (the 2026-12-03 redesign, plan above, notes in `docs/releases/v0.4.0.md`, tag `v0.4.0`) is pushed and deployed at https://jackarooarena.abdullahkamran823.workers.dev (free workers.dev; a custom domain later = a `routes` entry in `wrangler.jsonc` plus updating `og:image` in `index.html` and the README link). Wrangler is logged in on the user's PC. `npm run deploy` only when the user says so.
- **Next:** the user tests on the live site and comes back with feedback round 4 (follow the workflow: play back the prompt, questions, milestone plan). Then a 0.6.0 release (notes in `docs/releases/v0.6.0.md`, README screenshots, version bump, tag), then music, last move log, Chaos mode (`docs/roadmap.md`).
- **How it plays now:** the menu is the centre window over the seated majlis view; the first game update moves the camera to the tilted top view for good and dims the room. Your cards are a row at the bottom left (`seats.ts`), the others' backs lie by their seat, gold-glowing name tags sit on the cushions, the player to move fans their cards, you click or drag/flick cards into the well, played cards swirl into the middle and land on the pile, marbles leave a trail picked per move, kills burst and play a random mocking sting. No heads, hands, phone or light pyramid any more (removed in N2-N5).
- **Rooms:** name, Make room, Copy link; the link opens Join room. Joining fills the next free seat, else you watch. The host taps a player then a seat (or Watch instead). Watchers get the game from seat 0 with no hand.
- **The board:** 19 holes per section (blank start ring + 1-18), 76 total, sharp corners on 5, 10, 15 and the ring, home entrance 17 on the arm's axis. Locked by the layout test in `layout.test.ts`. Never change it without the user (braindump item 45).
- **Not checked by hand yet:** a real 2-browser room (join by link, full room, host moves, a watcher, quit mid-match, the red Q peek), drag and throw with a real mouse, a dealt red Q pick and red 10 burn, real fps on Low/Medium/High with the new effects (headless Edge renders in software, so its fps means nothing), how the new sounds feel.
- **Known issues:** watchers always see the table from seat 0; client bundle about 640 kB (three.js imported whole); npm blocked esbuild's postinstall script (`npm approve-scripts`), builds work without it; card easing is per frame, so on a slow PC transitions take longer; sounds are Ogg only (old Safari falls back to the code-made sounds); views grow with the move log (about 48 KB late in a game; send only new log lines if rooms feel slow); the Customise box sits under the window below 1100 px wide; a stale drag start could be used if a dragged card opened choice pills and a different card was played next (minor).
- **GitHub releases:** `v0.1.0` to `v0.8.0` are published on GitHub (2026-12-09) from `docs/releases/`. `gh` is installed (`C:\Program Files\GitHub CLI\gh.exe`, logged in): after every push check CI with `gh run list`, and on each release run `gh release create vX.Y.Z --title "..." --notes-file docs/releases/vX.Y.Z.md` (user's go, 2026-12-09). Deploying still needs the user's go.
- **Rules confirmed after M2 still hold:** a K kills a marble on its home entrance and enters; a 5 sends own or partner marbles into home and opponents' past it (no choice); a 5's jump limits use the moved marble's colour. **Never write the word UNO anywhere** (legal).
- **Timing:** `domain/timing.ts`: the board animates with `HOP_MS` and `JUMP_MS`, the pile with `CARD_MS` (760 ms since 0.5.0). Autoplay: `TURN_MS` 19 s plays one turn, `MISSES_FOR_AUTO` 3 in a row keeps it on. The server's `advance` adds `animationMs` before bots play (plus `thinkMs`) and before the 15 s human clock starts.
- **Look:** full resolution, calm and zen. Low/Medium/High change pixel ratio cap, shadows, bloom and MSAA (`quality.ts`). Bloom threshold 2.5. HUD styles in `src/style.css` (walnut and brass tokens at the top, Rubik self-hosted). Logo and icons: `public/logo.svg` (ink comic teeth crushing a marble), `public/favicon.svg` (same art cropped); PNGs and `og.png` from `node tools/assets.mjs`. Yellow marbles are lemon `#ffea2e` with bold dark bands and a soft glow of their own (round 6); every marble has a dark halo.
- **Checking visuals cheaply:** headless Edge runs at about 1 fps. Set up states with `eval:` steps in `tools/shot.mjs` (`window.dev` exposes board, controls, players (the `Seats`), pile, ui, cardTexture, effects) or `?demo`. Keep screenshots few: they cost the most usage.
- **History:** the 0.1.0 to 0.3.0 rework and feedback round 1 are in [docs/rework.md](docs/rework.md) and `docs/releases/`.
