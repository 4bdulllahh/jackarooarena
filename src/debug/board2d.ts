// shortcut: flat 2D board used by the debug page and the temporary online view; the 3D table replaces it in M9-M11.
import { PLAYERS, SECTION, TRACK, ownerOf, startOf } from '../domain/board';
import { cardName } from '../domain/cards';
import type { Play } from '../domain/game';
import { STEP, baseHole, holeAt, homeHole, trackDir, trackHole } from '../scene/layout';

export const COLORS = ['#e04040', '#3a7be0', '#e0b020', '#30a050'];
const COLOR_NAMES = ['red', 'blue', 'yellow', 'green'];

const C = 320;
const R = 310;
const px = ([x, z]: readonly [number, number]) => [C + x * R, C + z * R] as const;
const HOLE = STEP * R * 0.32;

/** Draw the board and marbles on a 640x640 canvas, seat 0 at the bottom. */
export function drawBoard(ctx: CanvasRenderingContext2D, marbles: readonly number[]): void {
  const dot = ([x, y]: readonly [number, number], r: number, fill: string, stroke = '#00000088') => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };
  ctx.clearRect(0, 0, 640, 640);
  dot([C, C], R, '#3b2415', '#c99a64');
  dot([C, C], R * 0.36, '#c99a64', '#00000000'); // recessed card well
  ctx.font = `${Math.round(HOLE * 1.1)}px system-ui`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let t = 0; t < TRACK; t++) {
    const start = PLAYERS.find((p) => startOf(p) === t);
    const [x, z] = trackHole(t);
    dot(px([x, z]), HOLE, '#e0b47a', start === undefined ? '#00000088' : COLORS[start]!);
    if (start !== undefined) dot(px([x, z]), HOLE * 1.45, '#00000000', '#e0b47a');
    const [dx, dz] = trackDir(t);
    ctx.fillStyle = '#e0b47a';
    if (t % SECTION) ctx.fillText(String(t % SECTION), ...px([x + dz * STEP * 0.62, z - dx * STEP * 0.62]));
  }
  for (const p of PLAYERS) {
    for (let h = 0; h < 4; h++) dot(px(homeHole(p, h)), HOLE, COLORS[p]! + '88');
    for (let b = 0; b < 4; b++) dot(px(baseHole(p, b)), HOLE, '#00000055');
  }
  marbles.forEach((pos, m) => {
    const p = px(holeAt(pos, m));
    dot(p, HOLE * 0.85, COLORS[ownerOf(m)]!, '#fff');
    ctx.fillStyle = '#fff';
    ctx.fillText(String((m % 4) + 1), ...p);
  });
}

const marbleName = (m: number) => `${COLOR_NAMES[ownerOf(m)]} ${(m % 4) + 1}`;

/** A play in words, for buttons and logs. */
export function describePlay(play: Play): string {
  const card = 'card' in play ? cardName(play.card) + ' ' : '';
  switch (play.kind) {
    case 'exit':
      return card + 'bring a marble out';
    case 'move':
      return `${card}${marbleName(play.marble)} ${play.steps > 0 ? '+' : ''}${play.steps}`;
    case 'king':
      return `${card}${marbleName(play.marble)} +13, kill path`;
    case 'split':
      return `${card}${marbleName(play.a.marble)} +${play.a.steps}, ${marbleName(play.b.marble)} +${play.b.steps}`;
    case 'swap':
      return `${card}swap ${marbleName(play.marble)} with ${marbleName(play.target)}`;
    case 'burnNext':
      return card + 'next player burns a card';
    case 'pickNext':
      return card + "burn one of the next player's cards";
    case 'burn':
      return card + 'burn';
    case 'burnAll':
      return 'burn the whole hand';
    case 'pickBurn':
      return `pick their card #${play.index + 1}`;
  }
}
