<p align="center"><img src="public/icon-512.png" alt="JackarooArena icon: a bearded grimace crushing a red marble in its teeth" width="110" /></p>

<h1 align="center">JackarooArena</h1>

<p align="center"><b>Online Jackaroo with your friends, in a warm majlis.</b></p>

A loud, chill 4-player Jackaroo party game in the browser. Make a room, send the link, and
sabotage your friends' marbles around the board, 2 against 2. No account and no
download: bots fill empty seats, and the server keeps every hand hidden so nobody can cheat.

**Live:** https://jackarooarena.abdullahkamran823.workers.dev · **Version:** 0.5.0 · **Plays in:** any modern desktop browser

[![Check](https://github.com/4bdulllahh/jackarooarena/actions/workflows/ci.yml/badge.svg)](https://github.com/4bdulllahh/jackarooarena/actions/workflows/ci.yml)
![Version 0.5.0](https://img.shields.io/badge/version-0.5.0-d9a441.svg)
![Platform: web](https://img.shields.io/badge/platform-web-5d8fe6.svg)

<p align="center"><img src="docs/screenshots/table.jpg" alt="The board from above in the 3D majlis, gold name tag on the player to move, a fanned hand and your cards at the bottom left" width="860" /></p>

> The players in the screenshots are bots, and the names are made up.

## Features

### Play

- **Rooms with a link.** Type your name, make a room and copy the link. The host moves players between seats and teams; extra friends watch.
- **Bots fill empty seats.** Play with friends or alone. Bots play as a team and help a partner who falls behind.
- **Gentle autoplay.** Miss your 15 seconds and a bot plays that one turn. Miss three in a row and it stays on until you click. Or turn it on yourself.
- **Quit any time.** Leave from the pause menu and a bot takes your seat.
- **No cheating.** Dealing, hands and every move are handled on the server.
- **Upgraded Levant house rules.** 7 splits, the 5 that moves any marble, the K that kills its whole path, and the red cards:
  - **Red J** swaps any two marbles on the track, they float over each other.
  - **Red 10** makes the next player burn a card of their choice.
  - **Red Q** lets you pick one of the next player's face-down cards to burn.
  - **Burn all** when a fresh hand has nothing playable.

### At the table

- **A 3D majlis.** Low table, Sadu cushions, lanterns, a brass chandelier, a dallah coffee set and incense. The menu floats over it.
- **A view from above.** The match plays on a top view tilted toward you, with the room dimmed around the board.
- **A board like the real one.** A blank start ring, then 1 to 18, turning on 5, 10 and 15, with the home entrance on 17.
- **Cards you can throw.** Grab a card and drag or flick it into the well, or just click it. Cards are dealt one player at a time, and other players' cards flip face up before they fly to the middle.
- **Your cards in a row.** They peek from the bottom left and rise when you reach for them. Everyone else's lie face down at their seat, and the player to move picks theirs up and thinks.
- **See where you'll land.** Hover a card to see every move it allows: the path filled in your colour, where you'd land and a red X on every marble you'd kill. An Ace shows its 1 and 11 in turn. Cards you can't play turn grey.
- **Kills you feel.** The killing step lands slow and heavy, bursts into sparks and clacks with a sound mixed at random, so no two kills sound alike.
- **Marbles with personality.** Each move leaves its own trail: dust, a glowing whoosh or sparkles.
- **Red cards up close.** A red Q's victim watches the attacker's hand hover their cards; a red 10 brings your cards to the middle to burn one.
- **Name tags** on every cushion, glowing gold on whoever's turn it is.
- **Real sounds.** Cards thrown on the table, marbles on wood, a sound for every action, all recorded.
- **Match stats.** The end screen names the MVP, most kills, most burned, longest move and how long the match took.
- **Taunts.** Six quick taunts with sounds and speech bubbles (T).
- **Settings.** Master, game sound and taunt volume, and Low, Medium or High graphics.

| The menu | Your room |
| --- | --- |
| ![The menu window over the majlis](docs/screenshots/menu.jpg) | ![The room: copy link and four seats round a table](docs/screenshots/room.jpg) |

## Controls

| Key or action | What it does |
| --- | --- |
| Click a card, then a marble | Play it (options like Move or Burn show as pills) |
| 1 to 5 | Pick a card |
| T | Taunts |
| Esc | Cancel a choice, or open the menu |

## What's next

- **Feedback round 3:** what our friends find playing 0.5.0.
- **Music:** a calm background track to go with the room.
- **Last move log:** a short feed of who did what, so you know who to blame.
- **Chaos mode:** power-up cards and jokers in a dark, stormy room.
- **More player counts and boards:** 1v1, 3v3 and 4v4, and other board shapes.
- **Steam version:** a desktop app with achievements.

The full list is in the [roadmap](docs/roadmap.md).

## Privacy

No accounts and no tracking. Your name, sound and graphics settings stay in your browser.
A game lives on the server only while its room is in use, and empty rooms are deleted after an hour.

## For developers

```
npm install
npm run dev        # game + Worker + rooms on http://localhost:5173
npm run check      # lint, format check, typecheck, tests, build
npm run deploy     # build and deploy to Cloudflare
```

Vite + three.js + TypeScript, with a Cloudflare Worker and one Durable Object per room.
Every model and texture is made in code; the logo is hand-drawn and the sounds are free recordings (see THIRD-PARTY-NOTICES.md). See [handover.md](handover.md) for the full picture.

© Abdullah. All rights reserved. Made by [Abdullah](https://abdullahexe.online).
