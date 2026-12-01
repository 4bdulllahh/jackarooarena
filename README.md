<p align="center"><img src="public/icon-512.png" alt="JackarooArena icon: a screaming mouth and a red marble" width="110" /></p>

<h1 align="center">JackarooArena</h1>

<p align="center"><b>Online Jackaroo with your friends, in a warm majlis.</b></p>

A loud, chill 4-player Jackaroo party game in the browser. Make a room, share the 4-letter
code, and sabotage your friends' marbles around the board, 2 against 2. No account and no
download: bots fill empty seats, and the server keeps every hand hidden so nobody can cheat.

**Live:** https://jackarooarena.abdullahkamran823.workers.dev · **Version:** 0.2.0 live, 0.3.0 in the works · **Plays in:** any modern desktop browser

[![Check](https://github.com/4bdulllahh/jackarooarena/actions/workflows/ci.yml/badge.svg)](https://github.com/4bdulllahh/jackarooarena/actions/workflows/ci.yml)
![Version 0.2.0](https://img.shields.io/badge/version-0.2.0-d9a441.svg)
![Platform: web](https://img.shields.io/badge/platform-web-5d8fe6.svg)

<p align="center"><img src="docs/screenshots/table.jpg" alt="The board on a low table in the 3D majlis, three round-headed players around it and your cards at the bottom" width="860" /></p>

> The players in the screenshots are bots, and the end screen uses made-up stats.

## Features

### Play

- **Rooms with a code.** Create a room, share the 4-letter code or link, pick your seat and team.
- **Bots fill empty seats.** Play with friends or alone. Bots play as a team and help a partner who falls behind.
- **Autoplay.** Miss your 15 seconds and a bot plays for you until you take over again, or turn it on yourself.
- **No cheating.** Dealing, hands and every move are handled on the server.
- **Upgraded Levant house rules.** 7 splits, the 5 that moves any marble, the K that kills its whole path, and the red cards:
  - **Red J** swaps any two marbles on the track, they float over each other.
  - **Red 10** makes the next player burn a card of their choice.
  - **Red Q** lets you pick one of the next player's face-down cards to burn.
  - **Burn all** when a fresh hand has nothing playable.

### At the table

- **A 3D majlis.** Low table, Sadu cushions, lanterns, a brass chandelier, a dallah coffee set and incense.
- **Real cards in your hand.** Your cards peek from the bottom left and rise when you reach for them. Played cards float in the middle for everyone, then land on a real pile.
- **See where you'll land.** Pick a card and the camera looks down on the board, showing the path in your colour and a red X on every marble you'd kill.
- **Kills you feel.** The killing step lands slow and heavy, with its own sound and a white flash on the victim.
- **Goofy players.** Round heads in each player's colour that blink, grin at a kill, gasp when hit and sulk when they lose. Name tags over every player.
- **Your phone is the menu.** Play, How to play and Settings on a phone in your hand. Esc brings it back in a game.
- **Match stats.** The end screen names the MVP, most kills, most burned, longest move and how long the match took.
- **Taunts.** Six quick taunts with sounds, speech bubbles and hand gestures (T).
- **Settings.** Master, game sound and taunt volume, and Low, Medium or High graphics.

| The phone menu | Looking down on the board | The end screen |
| --- | --- | --- |
| ![The phone menu held in your hand, tea in the other](docs/screenshots/menu.jpg) | ![The board from above during a game](docs/screenshots/top.jpg) | ![The winner pill with match stats beside the phone](docs/screenshots/end.jpg) |

## Controls

| Key or action | What it does |
| --- | --- |
| Click a card, then a marble | Play it (options like Move or Burn show as pills) |
| 1 to 5 | Pick a card |
| V | Switch between your seat and looking down on the board |
| T | Taunts |
| Esc | Cancel a choice, or raise the phone menu |
| Screen edges | Turn your head |

## What's next

- **Release 0.3.0:** everything above that's new since 0.2.0 (feedback round 1 from our playtests) goes live.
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
Every model, texture and sound is made in code. See [handover.md](handover.md) for the full picture.

© Abdullah. All rights reserved. Made by [Abdullah](https://abdullahexe.online).
