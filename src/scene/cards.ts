// Playing card art drawn in code: real-deck faces at playing-card proportions, the back, and
// the material and size every card mesh uses.
import * as THREE from 'three';
import { type Card, cardName, isRed } from '../domain/cards';

const GOLD = '#b8862f';

/** Sadu weave bands: red, black, cream and orange rows with rows of little triangles. */
function sadu(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const rows = ['#9c1c1c', '#1b1410', '#e9dcc0', '#9c1c1c', '#d18a2c', '#1b1410', '#e9dcc0', '#9c1c1c'];
  const band = h / 16;
  for (let i = 0; i < 16; i++) {
    g.fillStyle = rows[i % rows.length]!;
    g.fillRect(x, y + i * band, w, band + 0.05);
    if (i % 4 === 1) {
      g.fillStyle = i % 8 === 1 ? '#e9dcc0' : '#9c1c1c';
      for (let tx = x; tx < x + w; tx += 4) {
        g.beginPath();
        g.moveTo(tx, y + i * band);
        g.lineTo(tx + 2, y + (i + 1) * band);
        g.lineTo(tx + 4, y + i * band);
        g.fill();
      }
    }
  }
}

/** Card art at real playing-card proportions (63 x 88 units), like the deck the table plays with:
 * a big rank in the corner with the suit under it, a thin framed box in the middle with the pips
 * (or a court picture), the corner repeated upside down. The back is a Sadu weave. */
const W = 63;
const H = 88;
const RES = 6; // canvas pixels per unit
const INK_RED = '#d8382c';
const INK_BLACK = '#17120e';
const PAPER = '#f7f3ea';
const cardTextures = new Map<Card | 'back', THREE.CanvasTexture>();

/** A suit symbol centred on (x, y), `s` units tall, upside down when `flip`. */
function suit(
  g: CanvasRenderingContext2D,
  which: string,
  x: number,
  y: number,
  s: number,
  flip = false,
  stroke = 0,
): void {
  g.save();
  g.translate(x, y);
  g.scale(s / 10, s / 10);
  if (flip) g.rotate(Math.PI);
  g.beginPath();
  if (which === '♥') {
    g.moveTo(0, 4.6);
    g.bezierCurveTo(-1.5, 3, -5, 0.6, -5, -2);
    g.bezierCurveTo(-5, -4.4, -2, -5.4, 0, -2.6);
    g.bezierCurveTo(2, -5.4, 5, -4.4, 5, -2);
    g.bezierCurveTo(5, 0.6, 1.5, 3, 0, 4.6);
  } else if (which === '♦') {
    g.moveTo(0, -5);
    g.quadraticCurveTo(1.8, -2, 3.8, 0);
    g.quadraticCurveTo(1.8, 2, 0, 5);
    g.quadraticCurveTo(-1.8, 2, -3.8, 0);
    g.quadraticCurveTo(-1.8, -2, 0, -5);
  } else if (which === '♠') {
    g.moveTo(0, -5);
    g.bezierCurveTo(-1.5, -3, -5, -1, -5, 1.4);
    g.bezierCurveTo(-5, 3.6, -2.2, 4.2, -0.6, 2.4);
    g.lineTo(-1.6, 5);
    g.lineTo(1.6, 5);
    g.lineTo(0.6, 2.4);
    g.bezierCurveTo(2.2, 4.2, 5, 3.6, 5, 1.4);
    g.bezierCurveTo(5, -1, 1.5, -3, 0, -5);
  } else {
    for (const [cx, cy] of [
      [0, -2.6],
      [-2.6, 1],
      [2.6, 1],
    ] as const) {
      g.moveTo(cx + 2.3, cy);
      g.arc(cx, cy, 2.3, 0, Math.PI * 2);
    }
    g.moveTo(0.7, 0); // drawn the same way round as the circles, so the overlap stays filled
    g.lineTo(1.7, 5);
    g.lineTo(-1.7, 5);
    g.lineTo(-0.7, 0);
  }
  // Stroke: an outline `stroke` units wide (in card units, whatever the size).
  if (stroke) {
    g.strokeStyle = g.fillStyle;
    g.lineWidth = (stroke * 10) / s;
    g.lineJoin = 'round';
    g.stroke();
  } else g.fill();
  g.restore();
}

/** Where the pips sit in the centre box for ranks 2-10, as fractions of the box (x, y). */
const L = 0.24;
const R = 0.76;
const C = 0.5;
const PIPS: Record<number, [number, number][]> = {
  2: [
    [C, 0.12],
    [C, 0.88],
  ],
  3: [
    [C, 0.12],
    [C, 0.5],
    [C, 0.88],
  ],
  4: [
    [L, 0.12],
    [R, 0.12],
    [L, 0.88],
    [R, 0.88],
  ],
  5: [
    [L, 0.12],
    [R, 0.12],
    [C, 0.5],
    [L, 0.88],
    [R, 0.88],
  ],
  6: [
    [L, 0.12],
    [R, 0.12],
    [L, 0.5],
    [R, 0.5],
    [L, 0.88],
    [R, 0.88],
  ],
  7: [
    [L, 0.12],
    [R, 0.12],
    [C, 0.31],
    [L, 0.5],
    [R, 0.5],
    [L, 0.88],
    [R, 0.88],
  ],
  8: [
    [L, 0.12],
    [R, 0.12],
    [C, 0.31],
    [L, 0.5],
    [R, 0.5],
    [C, 0.69],
    [L, 0.88],
    [R, 0.88],
  ],
  9: [
    [L, 0.12],
    [R, 0.12],
    [L, 0.37],
    [R, 0.37],
    [C, 0.5],
    [L, 0.63],
    [R, 0.63],
    [L, 0.88],
    [R, 0.88],
  ],
  10: [
    [L, 0.12],
    [R, 0.12],
    [C, 0.25],
    [L, 0.37],
    [R, 0.37],
    [L, 0.63],
    [R, 0.63],
    [C, 0.75],
    [L, 0.88],
    [R, 0.88],
  ],
};

/**
 * Half a court card in the box's top half; the bottom half is the same turned round. Each rank is its
 * own person, readable at a glance: the K old and bearded with a tall crown and a sword, the Q with
 * long dark hair, a tiara, pearls and a rose, the J young and clean-shaven with a plumed cap and a spear.
 */
function courtHalf(
  g: CanvasRenderingContext2D,
  rank: string,
  mark: string,
  ink: string,
  w: number,
  h: number,
  suitInk = ink,
): void {
  const cx = w / 2;
  const gold = '#e2b93b';
  const skin = '#f6dcc0';
  const line = (fill: string, draw: () => void) => {
    g.beginPath();
    draw();
    g.fillStyle = fill;
    g.fill();
    g.stroke();
  };
  const dot = (x: number, y: number, r: number, fill: string) =>
    line(fill, () => g.arc(x, y, r, 0, Math.PI * 2));
  g.lineWidth = 0.35;
  g.strokeStyle = INK_BLACK;
  const faceY = h * 0.45;

  // What each one holds, behind the shoulders: the K's sword, the Q's rose, the J's spear.
  if (rank === 'K') {
    line('#dfe3e8', () => g.rect(cx + 10, h * 0.06, 1.6, h * 0.8));
    line(gold, () => g.rect(cx + 7.8, h * 0.84, 6, 1.3));
    line(gold, () => g.rect(cx + 10.2, h * 0.88, 1.2, h * 0.12));
  } else if (rank === 'Q') {
    g.beginPath();
    g.moveTo(cx - 10, h);
    g.quadraticCurveTo(cx - 12, h * 0.6, cx - 9.5, h * 0.36);
    g.strokeStyle = '#3f7a3a';
    g.lineWidth = 0.7;
    g.stroke();
    g.lineWidth = 0.35;
    g.strokeStyle = INK_BLACK;
    line('#4f9a48', () => g.ellipse(cx - 12, h * 0.6, 2.2, 1, -0.6, 0, Math.PI * 2));
    dot(cx - 9.5, h * 0.33, 2.6, INK_RED);
    g.beginPath();
    g.arc(cx - 9.5, h * 0.33, 1.3, 0, Math.PI * 1.5);
    g.stroke();
  } else {
    line('#8a5a2b', () => g.rect(cx - 11.2, h * 0.14, 1.3, h * 0.86));
    line('#dfe3e8', () => {
      g.moveTo(cx - 10.55, h * 0.01);
      g.lineTo(cx - 12.6, h * 0.16);
      g.lineTo(cx - 8.5, h * 0.16);
      g.closePath();
    });
  }

  // Hair behind the face: the Q's falls past her shoulders.
  if (rank === 'Q')
    line('#3a2414', () => {
      g.moveTo(cx - 7.5, h * 0.36);
      g.quadraticCurveTo(cx - 9.5, h * 0.7, cx - 8, h * 0.8);
      g.lineTo(cx + 8, h * 0.8);
      g.quadraticCurveTo(cx + 9.5, h * 0.7, cx + 7.5, h * 0.36);
      g.closePath();
    });
  else line(rank === 'K' ? '#cfc6b8' : '#8a5a2b', () => g.ellipse(cx, faceY - 1, 7, 7.2, 0, 0, Math.PI * 2));

  // Robe from the shoulders down, in the suit colour with a gold panel.
  line(ink, () => {
    g.moveTo(cx - 11, h);
    g.lineTo(cx - 10, h * 0.7);
    g.quadraticCurveTo(cx, h * 0.6, cx + 10, h * 0.7);
    g.lineTo(cx + 11, h);
    g.closePath();
  });
  line(gold, () => {
    g.moveTo(cx - 4, h * 0.66);
    g.lineTo(cx, h);
    g.lineTo(cx + 4, h * 0.66);
  });
  if (rank === 'K') {
    // Ermine collar: white fur with black tails.
    line(PAPER, () => g.ellipse(cx, h * 0.67, 9.5, 2.6, 0, 0, Math.PI * 2));
    g.fillStyle = INK_BLACK;
    for (const x of [-6, -2, 2, 6]) g.fillRect(cx + x - 0.3, h * 0.66, 0.6, 1.2);
  } else if (rank === 'J') {
    // A ruff collar, zigzag.
    line(PAPER, () => {
      g.moveTo(cx - 6, h * 0.65);
      for (let i = 0; i <= 8; i++) g.lineTo(cx - 6 + i * 1.5, h * 0.65 + (i % 2 ? 2.2 : 0));
      g.lineTo(cx + 6, h * 0.62);
      g.lineTo(cx - 6, h * 0.62);
      g.closePath();
    });
  }

  // Face.
  line(skin, () => g.ellipse(cx, faceY, 5.2, 6.4, 0, 0, Math.PI * 2));
  g.fillStyle = INK_BLACK;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + side * 2, faceY - 0.8, 0.85, 0.55, 0, 0, Math.PI * 2);
    g.fill();
    if (rank === 'K')
      g.fillRect(cx + side * 2 - 1.4, faceY - 2.6, 2.8, 0.7); // heavy brows
    else if (rank === 'Q')
      for (const k of [-1, 0, 1]) g.fillRect(cx + side * 2 + k * 0.6 - 0.1, faceY - 1.8, 0.2, 0.6); // lashes
    else g.fillRect(cx + side * 2 - 1, faceY - 2.1, 2, 0.35);
  }
  g.beginPath();
  g.moveTo(cx, faceY - 0.4);
  g.lineTo(cx - 0.6, faceY + 1.4);
  g.lineTo(cx + 0.3, faceY + 1.4);
  g.stroke();
  if (rank === 'K') {
    // Full beard and a curled moustache.
    line('#cfc6b8', () => {
      g.moveTo(cx - 5, faceY + 0.5);
      g.quadraticCurveTo(cx - 5, faceY + 7, cx, faceY + 9.5);
      g.quadraticCurveTo(cx + 5, faceY + 7, cx + 5, faceY + 0.5);
      g.quadraticCurveTo(cx, faceY + 4.5, cx - 5, faceY + 0.5);
    });
    line('#cfc6b8', () => {
      g.moveTo(cx - 3.6, faceY + 3.2);
      g.quadraticCurveTo(cx, faceY + 1.4, cx + 3.6, faceY + 3.2);
      g.quadraticCurveTo(cx, faceY + 2.6, cx - 3.6, faceY + 3.2);
    });
  } else {
    if (rank === 'Q') {
      g.fillStyle = '#f2a6a0'; // rosy cheeks
      for (const side of [-1, 1]) {
        g.beginPath();
        g.arc(cx + side * 3, faceY + 1.6, 1, 0, Math.PI * 2);
        g.fill();
      }
    }
    line(rank === 'Q' ? INK_RED : skin, () => {
      g.moveTo(cx - 1.5, faceY + 3);
      g.quadraticCurveTo(cx, faceY + 4.2, cx + 1.5, faceY + 3);
      g.quadraticCurveTo(cx, faceY + 3.4, cx - 1.5, faceY + 3);
    });
  }
  if (rank === 'Q')
    for (let i = -3; i <= 3; i++) dot(cx + i * 1.4, h * 0.665 + Math.abs(i) * -0.35, 0.55, PAPER); // pearls

  // Headwear.
  const top = faceY - 5.2;
  if (rank === 'K') {
    // A tall crown: three spikes with jewels, on a jewelled band.
    line(gold, () => {
      g.moveTo(cx - 6.5, top);
      g.lineTo(cx - 6.5, top - 4);
      g.lineTo(cx - 4.5, top - 8);
      g.lineTo(cx - 2, top - 4);
      g.lineTo(cx, top - 9.5);
      g.lineTo(cx + 2, top - 4);
      g.lineTo(cx + 4.5, top - 8);
      g.lineTo(cx + 6.5, top - 4);
      g.lineTo(cx + 6.5, top);
      g.closePath();
    });
    line(ink, () => g.rect(cx - 6.5, top - 2, 13, 2));
    for (const x of [-4.5, 0, 4.5]) dot(cx + x, top - (x ? 8 : 9.5), 0.8, x ? '#2f4f86' : INK_RED);
  } else if (rank === 'Q') {
    // A low tiara: a gold arc with three pearls and a red jewel.
    line(gold, () => {
      g.moveTo(cx - 6, top + 0.5);
      g.quadraticCurveTo(cx, top - 6, cx + 6, top + 0.5);
      g.quadraticCurveTo(cx, top - 2, cx - 6, top + 0.5);
    });
    for (const x of [-3.5, 3.5]) dot(cx + x, top - 2.4, 0.6, PAPER);
    dot(cx, top - 3.4, 1.1, INK_RED);
  } else {
    // A soft cap tipped to one side with a long feather.
    g.beginPath();
    g.moveTo(cx + 2, top - 1);
    g.bezierCurveTo(cx + 6, top - 9, cx + 11, top - 9, cx + 12, top - 4);
    g.lineWidth = 1.4;
    g.strokeStyle = PAPER;
    g.stroke();
    g.lineWidth = 0.35;
    g.strokeStyle = INK_BLACK;
    g.stroke();
    line(ink, () => g.ellipse(cx + 0.5, top - 1, 7.5, 3, -0.12, Math.PI, Math.PI * 2));
    line(gold, () => g.rect(cx - 6.8, top - 0.6, 14.4, 1.4));
  }

  // The suit, small, in the box's corner.
  g.fillStyle = suitInk;
  suit(g, mark, 4.6, 5, 5);
}

/** Card face designs (the back never changes). Each player picks one on their own device. */
export const CARD_STYLES = [
  'classic',
  'minimal',
  'bold',
  'noir',
  'vintage',
  'majlis',
  'neon',
  'sand',
] as const;
export type CardStyle = (typeof CARD_STYLES)[number];
export const CARD_STYLE_NAMES: Record<CardStyle, string> = {
  classic: 'Classic',
  minimal: 'Minimal',
  bold: 'Big & Bold',
  noir: 'Noir',
  vintage: 'Vintage',
  majlis: 'Majlis Gold',
  neon: 'Neon Night',
  sand: 'Desert Sand',
};
export const isCardStyle = (v: unknown): v is CardStyle => CARD_STYLES.includes(v as CardStyle);
let faceStyle: CardStyle = 'classic';
const faces = new Map<Card, [CanvasRenderingContext2D, THREE.CanvasTexture]>();

/** Change every card face on the table at once: each face is drawn again into its own texture. */
export function setCardStyle(style: CardStyle): void {
  faceStyle = style;
  for (const [card, [g, tex]] of faces) {
    paintFace(g, card, style);
    tex.needsUpdate = true;
  }
}
// Web fonts load after the first cards are drawn: draw them again once they are in.
void document.fonts?.ready.then(() => setCardStyle(faceStyle));

/** A small picture of one card in a style, for the Card design buttons. */
export function cardThumb(card: Card, style: CardStyle): string {
  const canvas = document.createElement('canvas');
  canvas.width = W * 2;
  canvas.height = H * 2;
  const g = canvas.getContext('2d')!;
  g.scale(2, 2);
  paintFace(g, card, style);
  return canvas.toDataURL();
}

/** Blank card in `paper`, rounded corners cut away; drawing after it stays inside the card. */
function blank(g: CanvasRenderingContext2D, paper: string): void {
  g.clearRect(0, 0, W, H);
  g.beginPath();
  g.roundRect(0, 0, W, H, 3.5);
  g.fillStyle = paper;
  g.fill();
  g.clip();
}

function paintFace(g: CanvasRenderingContext2D, card: Card, style: CardStyle): void {
  g.save();
  ({ classic, minimal, bold, noir, vintage, majlis, neon, sand })[style](g, card);
  g.restore();
}

/** The first design: framed centre box, filled suits, drawn kings, queens and jacks. */
function classic(g: CanvasRenderingContext2D, card: Card): void {
  blank(g, PAPER);
  const name = cardName(card);
  const rank = name.slice(0, -1);
  const mark = name.slice(-1);
  const ink = isRed(card) ? INK_RED : INK_BLACK;
  // Corner index: the rank big, the suit under it; the same upside down in the opposite corner.
  for (const flip of [false, true]) {
    g.save();
    if (flip) {
      g.translate(W, H);
      g.rotate(Math.PI);
    }
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.font = `600 ${rank.length > 1 ? 15 : 17}px Bahnschrift, "Arial Narrow", "Roboto Condensed", sans-serif`;
    g.fillText(rank, 8.5, 18.5, 14);
    suit(g, mark, 8.5, 26.5, 10);
    g.restore();
  }
  // The centre box: a thin black frame.
  const [bx, by, bw, bh] = [17, 15, W - 34, H - 30];
  g.lineWidth = 0.55;
  g.strokeStyle = INK_BLACK;
  g.strokeRect(bx, by, bw, bh);
  g.fillStyle = ink;
  if (rank === 'A') suit(g, mark, bx + bw / 2, by + bh / 2, 7);
  else if ('JQK'.includes(rank)) {
    court(g, card, [bx, by, bw, bh], isRed(card) ? ink : '#2f4f86', ink); // black courts wear blue
    g.lineWidth = 0.55;
    g.strokeRect(bx, by, bw, bh);
  } else
    for (const [px, py] of PIPS[Number(rank)] ?? []) suit(g, mark, bx + px * bw, by + py * bh, 8.5, py > 0.5);
}

/** A king, queen or jack filling the box: the top half drawn, the bottom the same turned round. */
function court(
  g: CanvasRenderingContext2D,
  card: Card,
  [bx, by, bw, bh]: number[],
  robe: string,
  ink: string,
): void {
  const name = cardName(card);
  for (const flip of [false, true]) {
    g.save();
    g.beginPath();
    g.rect(bx!, by! + (flip ? bh! / 2 : 0), bw!, bh! / 2);
    g.clip();
    g.translate(flip ? bx! + bw! : bx!, flip ? by! + bh! : by!);
    if (flip) g.rotate(Math.PI);
    courtHalf(g, name.slice(0, -1), name.slice(-1), robe, bw!, bh! / 2, ink);
    g.restore();
  }
}

/**
 * A court drawn in one ink only, like a print: the colour court turned grey, then tinted (multiply)
 * so white stays paper-light and dark stays dark. Browsers without canvas filters keep the colours.
 */
function monoCourt(g: CanvasRenderingContext2D, card: Card, box: number[], tint: string): void {
  const [, , bw, bh] = box;
  const k = g.getTransform().a; // canvas pixels per card unit
  const make = () => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(bw! * k);
    c.height = Math.ceil(bh! * k);
    return [c, c.getContext('2d')!] as const;
  };
  const [art, a] = make();
  a.scale(k, k);
  court(a, card, [0, 0, bw!, bh!], '#555555', '#222222');
  const [mono, m] = make();
  m.filter = 'grayscale(1) brightness(1.3) contrast(1.25)';
  m.drawImage(art, 0, 0);
  m.filter = 'none';
  m.globalCompositeOperation = 'multiply';
  m.fillStyle = tint;
  m.fillRect(0, 0, mono.width, mono.height);
  m.globalCompositeOperation = 'destination-in'; // keep only where the court was drawn
  m.drawImage(art, 0, 0);
  g.drawImage(mono, box[0]!, box[1]!, bw!, bh!);
}

/** A repeatable random series for one card (the same specks every time it is drawn). */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** Noir: a light card in a dark frame, deep crimson and black, courts printed in one ink. */
function noir(g: CanvasRenderingContext2D, card: Card): void {
  blank(g, '#1c1a1a');
  g.beginPath();
  g.roundRect(2.2, 2.2, W - 4.4, H - 4.4, 2);
  g.fillStyle = '#ecebe7';
  g.fill();
  const name = cardName(card);
  const [rank, mark] = [name.slice(0, -1), name.slice(-1)];
  const ink = isRed(card) ? '#a3192b' : '#151515';
  corners(g, card, ink, '600 12px Bahnschrift, "Arial Narrow", sans-serif', [8, 14, 20.5, 6.5]);
  g.fillStyle = ink;
  if (rank === 'A') {
    suit(g, mark, W / 2, H / 2, 24);
    g.strokeStyle = ink;
    for (const [r, w] of [
      [19, 0.5],
      [21, 0.25],
    ]) {
      g.lineWidth = w!;
      g.beginPath();
      g.arc(W / 2, H / 2, r!, 0, Math.PI * 2);
      g.stroke();
    }
    return;
  }
  if ('JQK'.includes(rank))
    return monoCourt(g, card, [13, 12, W - 26, H - 24], isRed(card) ? '#c42a3c' : '#6b6b6b');
  const [bx, by, bw, bh] = [16, 15, W - 32, H - 30];
  for (const [px, py] of PIPS[Number(rank)] ?? []) suit(g, mark, bx + px * bw, by + py * bh, 8, py > 0.5);
}

/** Vintage: aged cream paper with specks, a brown double border, serif index, bright old courts. */
function vintage(g: CanvasRenderingContext2D, card: Card): void {
  blank(g, '#ecdfbd');
  const age = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, H * 0.62);
  age.addColorStop(0, 'rgba(255,248,225,0.5)');
  age.addColorStop(1, 'rgba(150,110,50,0.35)');
  g.fillStyle = age;
  g.fillRect(0, 0, W, H);
  const random = seeded(card * 97 + 13);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(110,80,40,${0.08 + random() * 0.15})`;
    g.beginPath();
    g.arc(random() * W, random() * H, 0.15 + random() * 0.4, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(90,60,30,0.7)';
  for (const [inset, w] of [
    [2.4, 0.5],
    [3.4, 0.25],
  ]) {
    g.lineWidth = w!;
    g.beginPath();
    g.roundRect(inset!, inset!, W - inset! * 2, H - inset! * 2, 2.5);
    g.stroke();
  }
  const name = cardName(card);
  const [rank, mark] = [name.slice(0, -1), name.slice(-1)];
  const ink = isRed(card) ? '#b0281f' : '#231d18';
  corners(
    g,
    card,
    ink,
    `700 ${rank.length > 1 ? 12 : 14}px Georgia, "Times New Roman", serif`,
    [8.5, 16, 23, 7.5],
  );
  g.fillStyle = ink;
  if (rank === 'A') {
    suit(g, mark, W / 2, H / 2, 28);
    g.strokeStyle = ink;
    g.lineWidth = 0.4;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(W / 2 + side * 6, H / 2 + 17);
      g.bezierCurveTo(
        W / 2 + side * 20,
        H / 2 + 16,
        W / 2 + side * 20,
        H / 2 - 16,
        W / 2 + side * 6,
        H / 2 - 19,
      );
      g.stroke();
    }
    return;
  }
  const box = [15, 13, W - 30, H - 26];
  if ('JQK'.includes(rank)) {
    g.fillStyle = 'rgba(232,186,72,0.45)';
    g.fillRect(box[0]!, box[1]!, box[2]!, box[3]!);
    court(g, card, box, isRed(card) ? '#c2412d' : '#2b4f9e', ink);
    g.strokeStyle = ink;
    g.lineWidth = 0.5;
    return g.strokeRect(box[0]!, box[1]!, box[2]!, box[3]!);
  }
  for (const [px, py] of PIPS[Number(rank)] ?? [])
    suit(g, mark, box[0]! + px * box[2]!, box[1]! + py * box[3]!, 9, py > 0.5);
}

/** An eight-pointed star (two squares, one turned 45 degrees), as a path. */
function star8(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    const d = i % 2 ? r * 0.76 : r;
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.closePath();
}

/** The centre of a court card in the newer designs: the letter big, with a small suit under it. */
function courtLetter(g: CanvasRenderingContext2D, card: Card, font: string, y = H / 2 + 1, stroke = 0): void {
  const name = cardName(card);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = font;
  if (stroke) {
    g.lineWidth = stroke;
    g.strokeStyle = g.fillStyle;
    g.strokeText(name.slice(0, -1), W / 2, y);
  } else g.fillText(name.slice(0, -1), W / 2, y);
}

/** Majlis Gold: cream card, a gold border set with small stars, deep red and teal, courts in a star. */
function majlis(g: CanvasRenderingContext2D, card: Card): void {
  blank(g, '#f6eedb');
  const gold = '#b8862f';
  g.strokeStyle = gold;
  for (const [inset, w] of [
    [2.3, 0.5],
    [4.7, 0.35],
  ]) {
    g.lineWidth = w!;
    g.beginPath();
    g.roundRect(inset!, inset!, W - inset! * 2, H - inset! * 2, 2.5);
    g.stroke();
  }
  g.fillStyle = gold;
  for (let x = 9; x < W - 6; x += 7.5)
    for (const y of [3.5, H - 3.5]) {
      star8(g, x, y, 0.8);
      g.fill();
    }
  for (let y = 10; y < H - 6; y += 7.5)
    for (const x of [3.5, W - 3.5]) {
      star8(g, x, y, 0.8);
      g.fill();
    }
  const name = cardName(card);
  const [rank, mark] = [name.slice(0, -1), name.slice(-1)];
  const ink = isRed(card) ? '#9e1b1b' : '#173c3a';
  corners(g, card, ink, `600 ${rank.length > 1 ? 11 : 13}px Rubik, Georgia, serif`, [10, 17, 23.5, 6.5]);
  if (rank === 'A' || 'JQK'.includes(rank)) {
    g.fillStyle = 'rgba(184,134,47,0.16)';
    star8(g, W / 2, H / 2, 21);
    g.fill();
    g.lineWidth = 0.7;
    g.strokeStyle = gold;
    g.stroke();
    g.fillStyle = ink;
    if (rank === 'A') return suit(g, mark, W / 2, H / 2, 16);
    courtLetter(g, card, '700 26px Georgia, "Times New Roman", serif', H / 2 - 2);
    return suit(g, mark, W / 2, H / 2 + 12, 6);
  }
  g.fillStyle = ink;
  const [bx, by, bw, bh] = [17, 16, W - 34, H - 32];
  for (const [px, py] of PIPS[Number(rank)] ?? []) suit(g, mark, bx + px * bw, by + py * bh, 8, py > 0.5);
}

/** Neon Night: a dark card with glowing outline suits, pink for red, cyan for black. */
function neon(g: CanvasRenderingContext2D, card: Card): void {
  blank(g, '#121022');
  const name = cardName(card);
  const [rank, mark] = [name.slice(0, -1), name.slice(-1)];
  const ink = isRed(card) ? '#ff3d7f' : '#3de0ff';
  g.shadowColor = ink;
  g.shadowBlur = 2.2 * g.getTransform().a; // blur is in canvas pixels, not card units
  g.strokeStyle = ink;
  g.lineWidth = 0.4;
  g.beginPath();
  g.roundRect(3, 3, W - 6, H - 6, 2.5);
  g.stroke();
  corners(g, card, ink, `600 ${rank.length > 1 ? 11 : 13}px Rubik, Arial, sans-serif`, [9, 15.5, 22, 6], 0.5);
  g.fillStyle = ink;
  if (rank === 'A') return suit(g, mark, W / 2, H / 2, 26, false, 0.8);
  if ('JQK'.includes(rank)) {
    courtLetter(g, card, '600 40px Rubik, Arial, sans-serif', H / 2 - 1, 0.8);
    return suit(g, mark, W / 2, H / 2 + 22, 7, false, 0.6);
  }
  const [bx, by, bw, bh] = [16, 15, W - 32, H - 30];
  for (const [px, py] of PIPS[Number(rank)] ?? [])
    suit(g, mark, bx + px * bw, by + py * bh, 8, py > 0.5, 0.6);
}

/** Desert Sand: warm sand paper, terracotta and dark brown suits painted twice like watercolour. */
function sand(g: CanvasRenderingContext2D, card: Card): void {
  blank(g, '#e9d3a6');
  const dune = g.createLinearGradient(0, 0, 0, H);
  dune.addColorStop(0, '#f2e1bd');
  dune.addColorStop(1, '#dcbd86');
  g.fillStyle = dune;
  g.fillRect(0, 0, W, H);
  const name = cardName(card);
  const [rank, mark] = [name.slice(0, -1), name.slice(-1)];
  const ink = isRed(card) ? '#c0502e' : '#4a3426';
  const painted = (x: number, y: number, size: number, flip = false) => {
    g.globalAlpha = 0.6;
    suit(g, mark, x, y, size, flip);
    g.globalAlpha = 0.35;
    suit(g, mark, x + size * 0.05, y + size * 0.04, size * 1.06, flip);
    g.globalAlpha = 1;
  };
  corners(g, card, ink, `500 ${rank.length > 1 ? 11 : 13}px Rubik, Georgia, serif`, [8, 15, 21.5, 6.5]);
  g.fillStyle = ink;
  if (rank === 'A' || 'JQK'.includes(rank)) {
    // A low sun over two dune lines.
    g.fillStyle = 'rgba(232,150,70,0.35)';
    g.beginPath();
    g.arc(W / 2, H / 2 - 3, 15, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(120,80,40,0.45)';
    g.lineWidth = 0.5;
    for (const y of [H / 2 + 14, H / 2 + 18]) {
      g.beginPath();
      g.moveTo(12, y);
      g.bezierCurveTo(W / 3, y - 5, (W * 2) / 3, y + 4, W - 12, y - 2);
      g.stroke();
    }
    g.fillStyle = ink;
    if (rank === 'A') return painted(W / 2, H / 2 - 3, 18);
    return courtLetter(g, card, 'italic 600 28px Georgia, "Times New Roman", serif', H / 2 - 3);
  }
  const [bx, by, bw, bh] = [16, 15, W - 32, H - 30];
  for (const [px, py] of PIPS[Number(rank)] ?? []) painted(bx + px * bw, by + py * bh, 8.5, py > 0.5);
}

/** The rank and suit in two opposite corners (the second turned round). */
function corners(
  g: CanvasRenderingContext2D,
  card: Card,
  ink: string,
  font: string,
  [x, rankY, suitY, suitSize]: [number, number, number, number],
  stroke = 0,
): void {
  const name = cardName(card);
  for (const flip of [false, true]) {
    g.save();
    if (flip) {
      g.translate(W, H);
      g.rotate(Math.PI);
    }
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.font = font;
    g.fillText(name.slice(0, -1), x, rankY, 14);
    suit(g, name.slice(-1), x, suitY, suitSize, false, stroke);
    g.restore();
  }
}

/** Minimal: white card, hairline outline suits, a big thin letter on the kings, queens and jacks. */
function minimal(g: CanvasRenderingContext2D, card: Card): void {
  blank(g, '#fbfaf7');
  const name = cardName(card);
  const [rank, mark] = [name.slice(0, -1), name.slice(-1)];
  const ink = isRed(card) ? '#e0322a' : '#141414';
  const thin = '300 13px "Segoe UI Light", "Helvetica Neue", Helvetica, Arial, sans-serif';
  corners(g, card, ink, thin, [7, 14, 20.5, 5.5], 0.45);
  g.fillStyle = ink;
  if (rank === 'A') return suit(g, mark, W / 2, H / 2, 24, false, 0.9);
  if ('JQK'.includes(rank)) {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '200 44px "Segoe UI Light", "Helvetica Neue", Helvetica, Arial, sans-serif';
    g.fillText(rank, W / 2, H / 2 + 2);
    suit(g, mark, W - 15, 17, 8, false, 0.55);
    return suit(g, mark, 15, H - 17, 8, true, 0.55);
  }
  const [bx, by, bw, bh] = [16, 15, W - 32, H - 30];
  for (const [px, py] of PIPS[Number(rank)] ?? [])
    suit(g, mark, bx + px * bw, by + py * bh, 8, py > 0.5, 0.55);
}

/** Big & Bold: the rank huge in the middle with a big suit under it, readable from across the room. */
function bold(g: CanvasRenderingContext2D, card: Card): void {
  blank(g, '#fffdf8');
  const name = cardName(card);
  const [rank, mark] = [name.slice(0, -1), name.slice(-1)];
  const ink = isRed(card) ? '#d62828' : '#111111';
  const heavy = (px: number) => `800 ${px}px Rubik, "Arial Black", Arial, sans-serif`;
  corners(g, card, ink, heavy(12), [7.5, 14, 21, 7]);
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = heavy(rank.length > 1 ? 36 : 44);
  g.fillText(rank, W / 2, H * 0.6, W - 18);
  suit(g, mark, W / 2, H * 0.77, 17);
}

/** Card art, drawn once per card and cached. */
export function cardTexture(card: Card | 'back'): THREE.CanvasTexture {
  const cached = cardTextures.get(card);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = W * RES;
  canvas.height = H * RES;
  const g = canvas.getContext('2d')!;
  g.scale(RES, RES);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  cardTextures.set(card, tex);
  if (card !== 'back') {
    faces.set(card, [g, tex]);
    paintFace(g, card, faceStyle);
    return tex;
  }
  blank(g, PAPER);
  sadu(g, 3.5, 3.5, W - 7, H - 7);
  g.lineWidth = 0.6;
  g.strokeStyle = GOLD;
  g.strokeRect(3.5, 3.5, W - 7, H - 7);
  // The game's mark (the teeth crushing a marble) in a gold-rimmed medallion, drawn once it loads.
  const r = 15;
  g.fillStyle = PAPER;
  g.beginPath();
  g.arc(W / 2, H / 2, r, 0, Math.PI * 2);
  g.fill();
  const mark = new Image();
  mark.onload = () => {
    g.save();
    g.beginPath();
    g.arc(W / 2, H / 2, r, 0, Math.PI * 2);
    g.clip();
    g.drawImage(mark, W / 2 - r, H / 2 - r, r * 2, r * 2);
    g.restore();
    g.lineWidth = 1.2;
    g.strokeStyle = GOLD;
    g.beginPath();
    g.arc(W / 2, H / 2, r, 0, Math.PI * 2);
    g.stroke();
    tex.needsUpdate = true;
  };
  mark.src = '/logo-mark.jpg';
  return tex;
}

/** A card's size in metres: real playing-card proportions. */
export const CARD_GEOMETRY = new THREE.PlaneGeometry(0.063, 0.088);

/** A card's material: the art with its rounded corners cut out. */
export const cardMaterial = (card: Card | 'back', doubleSided = true): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({
    map: cardTexture(card),
    alphaTest: 0.5,
    roughness: 1,
    envMapIntensity: 0, // matte paper: no room reflections or glare from above
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
