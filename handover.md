# JackarooArena: handover

For the next Claude session. The user starts it with **"continue read the handover"** (or "read handover md and continue S11"): read
this file, check `git status` and `git log --oneline -5`, say in 2 or 3 lines where things
stand, then carry on with the next milestone. The plan below is already approved.

**The user may change the game themselves after 0.2.0** (tag `v0.2.0`). At the start of the
next session, run `git log --oneline v0.2.0..HEAD` and `git diff --stat v0.2.0` (plus `git status` for uncommitted work), read what they changed,
and update this file to match before building on it. Never undo their changes.

After every milestone: commit, update this file, then stop and report what's done, the next
milestone and its size, and ask the user's usage % (see "Usage log" below to estimate).

## What it is

Online 4-player Jackaroo (2v2, "upgraded Levant" house rules) in a 3D majlis with a soft retro CRT filter. The
server (one Cloudflare Durable Object per room) holds all hidden state so nobody can cheat.
Every rule and design decision is in [docs/braindump.md](docs/braindump.md): read it before
M2-M3 (rules) and M8-M16 (look and feel).

| What | Where |
| --- | --- |
| Folder | `E:\Github Repos\jackarooarena`, branch `main` |
| Remote | https://github.com/4bdulllahh/jackarooarena |
| Live site | https://jackarooarena.abdullahkamran823.workers.dev (0.3.0 deployed; 0.4.0 not yet) |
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
| `src/scene/layout.ts` | Where every hole sits on the X-shaped board (track, home lanes, base slots, seat angles), pure maths shared by the 3D board and the debug page; tested |
| `src/domain/move.ts` | `moveMarble` (normal and backward moves), `kingMove`, `exitMarble`, `fiveEntersHome`. Each returns new positions or `null` when illegal |
| `src/domain/cards.ts` | Cards as ids 0..51 (`rankOf`, `suitOf`, `isRed`, `cardName`), shuffling |
| `src/domain/bot.ts` | `botPlay(game, player, random, level)`: tries every legal play, keeps the one that leaves its team furthest ahead, saves A/K/5/7 on ties. Levels `easy` (60% random), `medium` (noisy), `hard` (also keeps marbles out of opponents' reach; the default, used online) |
| `src/domain/game.ts` | Whole game: `newGame`, `legalPlays(game, player)`, `applyPlay(game, player, play, random)` (null = illegal), `viewFor` (what one player may see). Plays: exit, move, king, split, swap, burnNext (red 10), pickNext (red Q), burn, burnAll, pickBurn |
| `debug.html`, `src/debug/main.ts` | Dev-only rules debug board at http://localhost:5173/debug.html: 2D canvas board, your legal plays as buttons, 3 bots, play log. Not in the production build (Vite only builds `index.html`) |
| `src/main.ts` | Client entry: renderer, scene, camera rig turned to your seat. Poses: `seat` (menu, the majlis from your seat) and `top` (set by the first game update, tilted toward you, kept until reload); `majlis.update(t, dim)` dims the room lights in a match. `startOffline(level)` runs a game against bots on this device (the menu's Play with bots; waits for `board.moving` and `thinkMs`). `throwPlayed` sends played cards to the pile. Dev URLs: `?cam=overview`, `?cam=top`, `?demo`, `?demo=auto` |
| `src/scene/board.ts` | 3D board: dark rosewood veneer, light holes, engraved numbers (upright per section), start rings, home lanes and curved base slots painted on one canvas texture plus height map; light wood edge; recessed card well (`WELL`) in the middle; 16 marbles. `setPositions(marbles)` animates hole-by-hole hops (kills fly back to base after the killer lands); `onLand(marble)` hook for sounds; `route` tested |
| `src/scene/majlis.ts` | The room: walls with arch niches and star frieze, wood ceiling and beams, carpet, Sadu wall seating, floor cushions, low round table (`TABLE_HEIGHT` 0.34), brass chandelier, 4 lanterns. `props()`: lit mashrabiya lattice in each centre niche, brass vases in the side niches, a dallah coffee set and an incense burner in the front corners |
| `src/scene/seats.ts` | `Seats`: your cards in a straight row in camera space at the bottom left (`ROW_HEIGHT` share of the screen, half hidden at `ownUp` 0, fully up at 1, chosen/hovered card pops), the others' face-down backs on the table rim by their seat (`BACKS_R`); `raised` lifts a red Q victim's backs (`victimCards`, `hoveredVictim`); `reach(seat)`, `seatPoint(seat)` |
| Name pills (main.ts) | `.seat` pills in style.css, one per seat, placed each frame by projecting `seatPoint` pushed out past the table rim; `data-turn` rings the player to move; taunt bubbles sit over the speaker's pill (`pillAt`). Hidden in the menu |
| `src/scene/cards.ts` | Card art in code: `cardTexture`, `cardMaterial`, `CARD_GEOMETRY` (63 x 88 real deck proportions) |
| `src/domain/timing.ts` | Move animation lengths (`HOP_MS`, `JUMP_MS`, `CARD_MS`), `animationMs(before, after)` and bot `thinkMs`: used by the board, the server (bots and the turn clock wait for the table) and offline play |
| `src/scene/pile.ts` | Played cards fly from the player's hand to float big in the middle (light pyramid showcase), then drop onto a real stack in the card well; the stack squares up and sinks on reshuffle. `main.ts` `throwPlayed` picks the thrower from hand sizes |
| `src/scene/controls.ts` | Playing in 3D: hover a card to pop it, click it (one-option cards play at once), a card with different kinds of play shows pills (Move / Burn ...) in `#choices`, choosing a move goes top-down, movable marbles glow, click a marble, glowing discs mark destinations (a 7 then asks for the second marble). Nothing works while `board.moving`. `landing`, `optionGroups` are tested |
| `src/scene/sound.ts` | Web Audio sounds made in code: `tick`, `drop`, `clack`, `flick`, `land` (card on the pile), `ping`, `win`, `lose`, `whoosh`, taunts; room ambience (quiet air hum and incense crackle on the effects bus). Master, effects and taunts volumes, `muted` |
| `src/domain/taunts.ts` | The 6 preset taunts (`TAUNTS`, `isTaunt`, `tauntLabel`) and `killed(before, after)` used for bot gloating |
| `tools/shot.mjs` | Browser check: `node tools/shot.mjs <url> <out-dir> wait:<ms> key:<Key> click:<x>,<y> move:<x>,<y> shot:<name> text:<selector>` (x and y are fractions of the 1280x720 window) drives the installed Edge (playwright-core) and reports page errors |
| `src/scene/textures.ts` | Procedural canvas textures (plaster, wood, carpet, Sadu weave, frieze, brass), small and nearest-filtered |
| `src/scene/retro.ts` | Render pipeline (three's EffectComposer): full-res render with MSAA, ACES tone mapping, gentle bloom on Medium/High (threshold 2.5: only flames and lamps). The CRT pass was removed in R2 |
| `src/scene/quality.ts` | Graphics presets Low/Medium/High (`PRESETS`: pixel ratio cap, shadow map size, bloom, MSAA). `getQuality()` reads localStorage `graphics`; `?q=low` overrides for testing |
| `server/index.ts` | Worker: `/api/health`, `POST /api/rooms` (claims a free code in its Durable Object), `GET /api/rooms/:code` (exists/full/started), `/api/rooms/:code/ws` (WebSocket). `Room` Durable Object: hibernating WebSockets, lobby saved in storage under `lobby`, empty rooms deleted by an alarm after 1 hour |
| `src/domain/lobby.ts` | Lobby rules: `join` (name 1-14 letters; first free seat, else watch; after the start always watch), `move` (host only, before the start: from a seat 0-3 or watcher 4+i to a seat, swapping, or -1 to watch), `leave` (seats free up only before the start; watchers always; host passes to the next seated player, then a watcher), `start` (host only), `lobbyView` (no private ids; `spectators` names, `isHost`, `you` = -1 while watching) |
| `src/lobby/rules.ts` | The 8 How to play pages (tested: short enough, no long dashes) |
| `src/lobby/ui.ts` | Menu and lobby as the centre window (`#lobby`, styled in style.css; main.ts `setMenu` shows/hides it, Esc in a game toggles it as a pause menu) (screens `home`, `entry`, `bots`, `settings`, `rules`, `room`; rows marked `data-row`), networking (join, create, seats, start, auto-reconnect), turn bar states (`#game[data-state]`: mine, other, won, lost) and rematch. `local(view)` feeds offline games through the same path |
| `src/debug/board2d.ts` | 2D board drawing and `describePlay`, shared by the debug page and the temporary online table |
| `wrangler.jsonc` | Worker config: static assets, SPA fallback for room links, `ROOMS` Durable Object binding |
| `docs/reference/` | Board layout, groove look, logo meme references |
| `public/` | `logo.svg` (square meme logo: the screaming shemagh player holds up the killed marble, the calm bearded one smirks with his cards), `favicon.svg` (mouth + marble), PNGs and `og.png` share image made by `node tools/assets.mjs` (renders the SVGs in Edge) |

## Data and storage

No database. A room's state lives in its Durable Object storage (`lobby` key; the game from M7).
In the browser, localStorage keeps `name` and `id:<CODE>` (the private player id for that room,
used to rejoin). Settings will go there too (M15).

WebSocket messages, client to server: `{t:'join', name, id?}`, `{t:'move', from, to}` (host), `{t:'start'}`. Watchers get the game from seat 0 with an empty hand and no plays.
Also `{t:'auto', on}` (autoplay on or off for your seat), `{t:'play', play}` (a play copied from the server's `plays` list), `{t:'rematch'}` (host, after a win) and
`{t:'taunt', id}` (preset id only, one per player per 2 s; broadcast as `{t:'taunt', seat, id}`; bots taunt after half their kills).
Server to client: `{t:'welcome', id}`, `{t:'lobby', seats, hostSeat, you, started}`, `{t:'error', message}`,
`{t:'game', ...viewFor(game, seat), bots, deadline, plays, auto}` (`auto`: seats on autoplay) (only your own hand; `plays` = your legal plays now).

Storage keys in the Room: `lobby` and `match` (`{game, bots, deadline, auto}`). One alarm runs bots
and autoplay seats, the 15 s human timeout (`TURN_MS` in `domain/timing.ts`: autoplay turns on
for that seat until they turn it off) and the 1-hour empty-room delete.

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

## Redesign 2026-12-03 (towards 0.4.0): the plan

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

## Current state

- **0.4.0 released 2026-12-03** (the redesign above, notes in `docs/releases/v0.4.0.md`, tag `v0.4.0`), pushed. **Not deployed yet:** the live site still runs 0.3.0 until the user says `npm run deploy`. Deploying swaps the board to 76 holes: a match running on the old 72-hole board would break, but rooms are deleted after an hour.
- **Not checked by hand after the redesign:** a real 2-browser room (join by link, full room, host moves, a spectator watching), a dealt red Q pick and red 10 burn, the How to play and pause screens, real fps.
- **Next:** the user decides (feedback round 2 on 0.4.0, music, last move log, Chaos mode).

- **Released:** 0.3.0 is live at https://jackarooarena.abdullahkamran823.workers.dev (free workers.dev; a custom domain later = a `routes` entry in `wrangler.jsonc` plus updating `og:image` in `index.html` and the README link). Release notes in `docs/releases/`. Wrangler is logged in on the user's PC. `npm run deploy` only when the user says so.
- **The big rework:** started 2026-11-29. 0.1.0 was a template; every part was redone section by section. The wish list, every decision and the milestone table are in [docs/rework.md](docs/rework.md): read it first. **Never write the word UNO anywhere** (legal).
- **Note:** the long paragraph below is history up to 0.3.0; heads, hands, the phone, the pyramid, `autoTop` and the `victim` pose are gone since the 2026-12-03 redesign (see the plan above).
- **Was next before the redesign:** feedback round 1 (2026-12-01) is the plan: milestones S1-S15 in [docs/rework.md](docs/rework.md), decisions at the top of that section. S1-S13 done; S14 done (bots: `score` adds half the lagging teammate's progress, so a bot helps a partner who is behind, for example with a 5). S15 done: every HUD pill is walnut with a brass edge (tokens `--panel`, `--panel-strong`, `--edge`, `--sheen` in style.css are gradients now; no glass blur), the stats get a brass rule with a diamond, bubbles are card paper with a brass hairline, name tags match. **Feedback round 1 is finished.** After it: Sound, Taunt and Autoplay sit in a row at the top middle (`#tools`), the turn bar under them, the taunt list opens as a row under that; taunt labels have no emoji; README rewritten with new screenshots (`docs/screenshots/`, taken with `shot:<name>.jpg` in tools/shot.mjs, which saves JPEGs); Impeccable updated to v4.12.1. **0.3.0 released and deployed 2026-12-01** (notes in `docs/releases/v0.3.0.md`, tag `v0.3.0`). Playtest after the release: Claude in Chrome was not connected, so `src/domain/playtest.test.ts` plays 40 full bot games (all finish, stats sane; 200 games: median 382 turns, max 647) and headless Edge played the live site through Play with bots (no page errors). The only fix: the autoplay note moved to the bottom edge (it covered your own corner in the top view); committed and pushed, **not deployed yet**. Next: the user decides (feedback round 2, music, last move log, Chaos mode). Match end (S13): `domain/stats.ts` counts kills (opponents only), burned cards (own burns, Burn all, and red 10 / red Q burns credited to the attacker; `mustBurn` now has `by`), marbles home and longest move per player in `game.stats` (optional, missing in old saves); `mvpScore` = kills x3 + home x2 + burned x1; `leader` breaks ties toward the winning team. The server keeps `startedAt` / `endedAt` on the match and sends `matchMs`. The winner pill (`#stats` in `#game`) sits right of centre; 2.5 s after a win the phone rises with Rematch (host only) and Back to start menu (a fresh page at `/`). Heads (S12): names come from the lobby through the `onNames` hook (`nameOf` in ui.ts, bots are "Bot (colour)"); `board.onKill(victim, killer)` makes the victim's owner shocked and the killer's owner happy; taunts set a mood (facepalm sad, the rest happy); the winners grin and the losers frown for 8 s. Kills (S11): the killer's step onto each victim takes `KILL_MS` with a higher arc (a K slows every kill on the way), the victim is knocked off right then with `sounds.kill()` and a white emissive flash (`flashes` in board.ts, `FLASH_MS`); `animationMs` adds `KILL_MS - HOP_MS` per kill. Pile (`pile.ts`): thrown cards fly to `SHOW_AT`, float `SHOW_MS` facing each client's camera inside an additive light pyramid, then drop onto a stack of thin box cards (face, back, edges); `clear()` squares the stack up and sinks it. Your hand: `HELD` (camera space, down/up) and `REST` (seat, top view) in players.ts, `placeOwn` glides between them; main.ts `handUp` (bottom left raises, moving off lowers, your turn raises) drives `players.ownUp`. Your right hand is hidden; cards are matte (`envMapIntensity: 0`). Hands: `hand(skin, left, pose)` takes a `HandPose` (`GRIP` for holding cards); `cardHand(skin)` is the card-holding left hand (back of the hand to you, fist to the right, thumb across the faces) with an `anchor` where the pivot fan (`fan()`) sits. `?cam=hand` is a dev close-up of your card hand. Cards: `cardTexture` / `cardMaterial` in players.ts draw real-deck faces (63 x 88 units, drawn suits, pips table, court halves) with rounded corners cut by `alphaTest`; `CARD_GEOMETRY` is real card size; the pile draws cards at 1.6x. Burning: `burnAll` play in game.ts (full fresh hand, nothing playable); `burnView` in main.ts raises the victim's hand (`players.raised`, `raisedFor`) and turns the burner's camera to them (`victim` pose); a red Q pick is a click on their raised cards (`victimCards`). Path preview: `showPath` in controls.ts (`afterPlay`, `killedBy`). In dev, `window.dev` exposes board, controls, players, phone and pile for `eval:` screenshot setups. Controls (`src/scene/controls.ts`): card, then pills (`optionGroups`) in `#choices` bottom centre, then `onChoosing(true)` turns the camera top-down (`autoTop` in main.ts) until the play is sent and the marbles stop. `tools/shot.mjs` has an `eval:<js>` step for forcing UI states in screenshots. The user's card and hand reference photos and video are in `E:\Abdullah Work\jackarooarena\Refrences\Cards` (S7-S9). Still open after that: music, Chaos mode.
- **The look (since 0.2.0):** full resolution, no CRT filter, calm and zen. Low/Medium/High change pixel ratio cap, shadows, bloom and MSAA (`quality.ts`). Bloom threshold 2.5: only flames, lantern glass and the incense coal glow. Lights: hemisphere fill 0.9, chandelier lamp 3, table spot 4 (the only shadow caster), exposure 1.05. Players have goofy round heads with faces since S12 (taunts, kills and the match end change their mood).
- **How the pieces fit (details in the file table above):**
  - The board layout is pure maths in `layout.ts`. The domain still has 72 tiles; only `startOf` maps players to sections so marbles go clockwise and turns go right.
  - Timing lives in `domain/timing.ts`: the board animates with `HOP_MS` and `JUMP_MS`, the pile with `CARD_MS`. The server's `advance` adds `animationMs` before bots play (plus `thinkMs`) and before the 15 s human clock starts (`botAt` is in memory only).
  - Menu: the centre window (`#lobby`) built in `ui.ts`, shown/hidden by `setMenu` in main.ts. Esc in a game raises it as a pause menu.
  - HUD styles are in `src/style.css` (design tokens at the top, Rubik self-hosted in `public/fonts/`). The impeccable skill has no PRODUCT.md for this project yet; it was used as a refinement (D and S15).
  - Logo and icons: `public/logo.svg`, `public/favicon.svg`; PNGs and `og.png` come from `node tools/assets.mjs`.
- **Waiting on the user's feedback:** everything in 0.2.0, especially marble speed, the free look feel, the sounds (none were listened to), real fps on Low/Medium/High (headless Edge renders in software, so its fps means nothing), and taunt wording.
- **To do whenever:** create the GitHub releases for `v0.1.0` and `v0.2.0` by hand (no `gh` on this PC): paste the notes from `docs/releases/`.
- **Open questions:** none. Rules confirmed after M2 still hold: a K kills a marble on its home entrance and enters; a 5 sends own or partner marbles into home and opponents' past it (no choice); a 5's jump limits use the moved marble's colour.
- **Open after S1-S11 (tell the user, fix when asked):** the card hand still looks a bit like a wooden mannequin up close (box palm); the white sleeve cuff shows at the far left when the hand is raised; marbles can only be picked with the mouse (number keys pick cards, Esc cancels); the real red 10, A, 7 and Burn all flows were checked only with set-up states (`window.dev` + `eval:`), not dealt in a game; the reshuffle sink animation and the resized light pyramid were not seen on screen; the kill sound was not listened to and the slow kill step was not watched moving (only the flash was shot).
- **Checking visuals cheaply:** headless Edge runs at about 1 fps, so time-based animations finish between frames. Freeze a state with `eval:` (for example `dev.pile.flights[0].dropAt = 1e12`) or set it up with `dev.ui.local(view)`, then shoot. Keep screenshots few: they cost the most usage.
- **Known issues:** client bundle about 660 kB (three.js imported whole), fine for now. npm blocked esbuild's postinstall script (`npm approve-scripts`); builds work without it. The last card before a reshuffle doesn't fly to the pile (the pile clears at the same moment).
