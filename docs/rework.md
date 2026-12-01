# JackarooArena: the big rework

Started 2026-11-29, after 0.1.0. The 0.1.0 game is a template: every part gets redone from the
ground up, one section at a time. Order: board, cards, environment, then everything else, then
how things move (marbles, cards, hands). Edit this file freely: it is the wish list.

## Rules for the whole rework

- **Never use the word "UNO"** anywhere in the game, code, docs or store pages (legal). The
  card feel is inspired by a popular card game on Steam; call it "the card-game reference" if
  it has to be named.
- **Make it unique.** The goal is a game that feels like nothing else, not a board-game clone.
- **Calm, zen vibe.** The CRT filter goes. Reference for the mood: the user's own
  https://github.com/4bdulllahh/typencut.
- **Natural feel everywhere:** smooth motion, nothing instant, nothing robotic.
- House rules stay exactly as in [braindump.md](braindump.md).

## Rework milestones

| # | What it does | Size | Status |
| --- | --- | --- | --- |
| R1 | Marbles clockwise, turns to the right; X-shaped track layout (`src/scene/layout.ts`), shown on the 2D debug board and the 3D board | S | done |
| R2 | 3D board look: dark wood, light edge, drilled holes, engraved numbers, start rings, curved base slots, card well; CRT filter out, bloom down | M | done |
| R3 | Cards in play: fan higher, hover pops a card out with a glow, click plays it (one-option cards at once), played cards fly into the well and pile up (`src/scene/pile.ts`) | M | done |
| R5 | Fixes: no plays while marbles move (`src/domain/timing.ts`), your hands stay on the table when seated | S | done |
| E | Play with bots (Easy, Medium, Hard) on the phone menu, bots think 0.9 to 2.5 s after the table settles, online too | M | done |
| C4 | Hands: sculpted palm, three-bone fingers, nails, wrist, white sleeve; right hand reaches out on every throw | M | done |
| F | Heads: one sculpted faceless head (skull, cheekbones, brow, soft nose, chin), ears, neck, collar, soft-edged hair, beards and shemagh | M | done |
| D | HUD: Rubik font, warm glass panels, brass "your turn" state, winner card, sliding choices and taunts, speech bubbles with tails | M | done (phone menu is K, still to do) |
| J | Free look: side edges of the screen turn your head, the top edge looks up, the middle stays still; cards rest low and lift when the mouse is in the bottom quarter | S | done |
| K | Phone: logo on the home screen, warm wallpaper with a brass star, pill buttons and fields, Rubik font, home indicator | S | done |
| G | Room detail: lit mashrabiya lattice in every centre niche, brass vases in the side niches, a dallah coffee set and a wooden incense burner with a glowing coal in the front corners | S | done (more props welcome) |
| L | Sound: a papery slap when a thrown card lands on the pile, a rising chime when your team wins, two soft falling notes when it loses | S | done (no music yet) |
| M | Taunts acted out by the hands: laugh shakes, yalla waves, facepalm to the face, khalas sweeps apart, clap claps, fire fist-pumps. Room ambience: quiet warm air and the incense coal crackling | S | done |
| R4 | Card faces: cream paper, gold Arabic frame, serif corner index, gold star medallion with the suit or face letter. Backs: Sadu weave with a star medallion | M | done |

## Feedback round 1 (2026-12-01, from playtests with friends)

Decisions: red 10 = the victim picks which of their own cards to burn (camera on their raised
hand); red Q = the camera turns to the victim, they raise their face-down cards and you pick
one (hover pops the card). Pills: brass on walnut, Arabic shape (pointed ends with dots).
Heads: simple circles in a muted version of the player's marble colour. Path preview is in
the moving player's colour. Cards are held in the LEFT hand only for now; played cards float
to the middle. Match stats: MVP, most kills, most burned, longest move, match time.

| # | What it does | Size | Status |
| --- | --- | --- | --- |
| S1 | Board numbering exact: start (1), 1-5, 45°, 6-10, 45°, 11-15, 90°, 16, 17 (entrance, on the arm axis), 18 | S | done |
| S2 | Red J: always works, marbles float and switch places | S | done |
| S3 | Autoplay: AFK after 15 s works, manual toggle, grey cards, "Autoplay is on" + turn off | M | done (online already worked; Play with bots had no clock) |
| S4 | Choosing: no list at the bottom right; card-level pills bottom centre (Move / Burn); auto top-down after a card, back to seat view when the turn ends; a tip that V toggles the view | M | done |
| S5 | Path preview in the player's colour, white landing ring, red X with white outline on a kill (K: every kill on the way) | M | done |
| S6 | Burning: Burn all at round start when nothing is playable; red Q and red 10 camera flow on the victim's raised hand | M | done |
| S7 | Card faces like the real deck (big corner rank, suit under it, framed centre with pips or face), natural sizes, bigger sharper pile cards | M | done |
| S8 | Left hand rebuilt from the photos (joints, knuckles, wrinkles), holding the fan | M | done |
| S9 | Hand behaviour: peeks bottom left (top half of cards), rises on mouse down or turn start, drops when the mouse leaves; no right hand; V leaves the hands at the seat; card reflections in top-down fixed | M | done |
| S10 | Throw showcase: card floats big in the middle facing each player (hologram), then drops; the top pile card readable; pile looks real and leaves on reshuffle | M | done |
| S11 | Kills: slower dominant last step, its own sound, white flash on the victim | S | done |
| S12 | Name tags above players, goofy circle heads with expressive eyes and mouth, random blinks | M | done |
| S13 | Match end: stats in a big pill, Back to start menu on the phone | M | done |
| S14 | Bots play as a team: sometimes help the partner | S | done |
| S15 | impeccable polish pass over every pill (natural, not AI-looking) | S | done |

## Decided so far

| # | What | Decision |
| --- | --- | --- |
| 1 | Direction | Marbles travel **clockwise**; turns pass **anticlockwise** (to the right). Check what the code does now before changing it |
| 2 | Board track | Rebuild like the real boards (references below), not a circle of holes |
| 3 | Bots mode | A real "Play with bots" mode in the menu, Easy / Medium / Hard. Needed for testing |
| 4 | Bot thinking | Bots and autoplay wait a **random** human-like time (about 1 s, varied) before playing |
| 5 | Marble motion | Smooth and natural, with easing; no fast linear hops |
| 6 | Card hover | Hovering a card makes it pop out of the hand and glow; clicking plays it |
| 7 | Card play | The played card flies to the middle of the board onto a pile, like the card-game reference |

## A. Board

**Now:** round dark-wood disc, 72 holes in a perfect circle, numbers 1-18 per player, coloured
start rings, home lanes pointing to the centre, see-through base holes, 8-point star in the middle.

**Wanted:** looks and feels like a real, natural board. Take the layout from these references:

| Reference | What to take from it |
| --- | --- |
| [board-x-wood.png](reference/rework/board-x-wood.png) | Dark wood veneer, light wood edge, X-shaped track, light-wood holes, engraved light numbers, circled start hole, curved slot at the rim for each base (4 marbles in a row), round recessed card area in the centre |
| [board-x-closeup.png](reference/rework/board-x-closeup.png) | Close up: hole depth, engraved numbers next to each hole, ring around the start hole, marbles sitting in holes, recessed centre |
| [board-x-black.png](reference/rework/board-x-black.png) | Black board, same X track; base as a 4-marble cluster near each start |
| [board-x-black-cards.png](reference/rework/board-x-black-cards.png) | Cards played onto the centre pile, deck beside it |

Chosen (2026-11-29): **dark wood** finish with a light edge and light holes, each base is a
**curved slot at the rim** holding 4 marbles in a row, and the centre is a **recessed card well**
where played cards land, with the deck beside it.

Track shape (from the photos): each player's 18 holes run in straight lines, not a circle. The
lines turn by 90 and 45 degrees, giving the X (cross) shape with arms pointing at the corners.
Exact hole counts per straight line, home lane position and base position get drawn as a 2D
preview for approval before the 3D board is built.

## B. Marbles

**Now:** 16 glass marbles with a swirl, hole-by-hole hops (0.11 s each), bigger jump for exits,
kills and swaps, killed marble flies home, pulsing glow on movable marbles, gold discs on
destinations, blob shadows on Low.

**Wanted:** smooth, natural movement (item 5). Look: to decide.

## C. Cards

**Now:** plain text faces, red back with gold dots, fan held at the bottom of the screen, others
face down, click or 1-9 to pick, active player lifts their cards, side panel of buttons.

**Wanted:**
- **C1-C2 Faces and backs:** Arabic-ornate faces and Sadu weave backs (R4).
- **C3 Hand position:** the fan a little higher.
- **C4 Hands:** full rework, natural and higher poly, because hands will animate (for example
  the other hand throwing a card into the middle).
- **C5 Picking:** clicking (keep number keys only as a backup).
- **C6 Active player lift:** keep.
- **Hover and play:** items 6 and 7.

## D. Turn flow and UI

**Now:** card, then marble, then destination; 7 splits and burns in a button panel; turn text
line, 15 s timer, last card text, winner text, host-only Rematch.

**Wanted:** the whole UI redone. Professional, every option there, smooth animations. Looks
low effort now.

## E. Bots

**Now:** one level, bots fill empty seats, bots taunt after kills, offline play only through dev
links (`?demo`).

**Wanted:** yes to a bots mode with Easy to Hard (items 3 and 4).

## F. Characters

**Now:** faceless heads (skull, jaw, ears), 4 skin tones, beards, shemagh or hair, floating
hands, idle bob.

**Wanted:** heads much higher poly and a lot more detailed. Hands: see C4.

## G. Majlis

**Now:** plaster walls with arch niches, star frieze, wood ceiling and beams, rug, Sadu wall
seating, floor cushions, low table, brass chandelier, 4 lanterns, snack trays.

**Wanted:** the room layout is fine; it needs more detail. Reflections bloom far too strongly.

## H. Lighting

**Now:** warm hemisphere fill, flickering chandelier light, table spotlight (the only shadow),
4 lantern lights (off on Low), room reflections.

**Wanted:** a little softer.

## I. Effects and graphics

**Now:** CRT filter (scanlines, dither, grain, fringing, vignette), bloom, ACES tone mapping,
Low / Medium / High presets.

**Wanted:** the CRT filter goes. Calmer, zen look (see typencut). Bloom toned down (see G).

## J. Camera

**Now:** first person from your seat with a slight sway, V for top-down, no free look.

**Wanted:**
- **Free look** with the mouse.
- **Cards on demand:** moving the mouse to the bottom of the screen makes the hands lift the
  cards up to choose from.

## K. Phone menu

**Now:** low-poly phone in the left hand, tea in the right, clock and battery, screens for
home, play, room, settings, how to play, Esc as pause.

**Wanted:** a real phone menu with the logo, rounder buttons.

## L. Sound

**Now:** marble tick, drop and clack, card flick, turn chime, camera whoosh, taunt sounds, three
volume channels and mute. No music or ambience.

**Wanted:** fix whatever needs fixing.

## M. Taunts

**Now:** 6 preset taunts (T key), a bubble over the head for 2.5 s, one every 2 s, no chat.

**Wanted:** later, hand animations for taunts.

## N. Online and O. Branding

**Now:** 4-letter rooms and links, seat picking, reconnect, empty rooms deleted after 1 hour;
meme logo, favicon, share image.

**Wanted:** no changes asked yet.
