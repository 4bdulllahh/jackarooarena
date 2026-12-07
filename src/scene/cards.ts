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
  g.fill();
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

/** Half a court card (J, Q or K) in the box's top half; the bottom half is the same turned round. */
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
  const line = (fill: string, draw: () => void) => {
    g.beginPath();
    draw();
    g.fillStyle = fill;
    g.fill();
    g.stroke();
  };
  g.lineWidth = 0.35;
  g.strokeStyle = INK_BLACK;
  // Robe: red and gold panels with black trim, from the shoulders down to the middle line.
  line(ink, () => g.rect(cx - 11, h * 0.62, 22, h * 0.38));
  line(gold, () => {
    g.moveTo(cx - 11, h * 0.62);
    g.lineTo(cx, h);
    g.lineTo(cx + 11, h * 0.62);
  });
  line(INK_BLACK, () => g.rect(cx - 1.2, h * 0.62, 2.4, h * 0.38));
  for (let i = 0; i < 5; i++) line(PAPER, () => g.arc(cx, h * 0.66 + i * 3.4, 0.6, 0, Math.PI * 2));
  // Collar.
  line(gold, () => g.ellipse(cx, h * 0.6, 8, 2.4, 0, 0, Math.PI * 2));
  // Hair falling to the shoulders.
  line(gold, () => g.ellipse(cx, h * 0.44, 8.2, 8.5, 0, 0, Math.PI * 2));
  // Face.
  line('#f6dcc0', () => g.ellipse(cx, h * 0.44, 5.6, 6.8, 0, 0, Math.PI * 2));
  g.fillStyle = INK_BLACK;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + side * 2.1, h * 0.41, 0.9, 0.55, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(cx + side * 2.1 - 1.2, h * 0.37, 2.4, 0.4); // brows
  }
  g.beginPath();
  g.moveTo(cx, h * 0.42);
  g.lineTo(cx - 0.7, h * 0.48);
  g.lineTo(cx + 0.3, h * 0.48);
  g.stroke();
  if (rank === 'K') {
    line(PAPER, () => {
      g.moveTo(cx - 3, h * 0.52);
      g.quadraticCurveTo(cx, h * 0.5, cx + 3, h * 0.52);
      g.quadraticCurveTo(cx, h * 0.55, cx - 3, h * 0.52);
    });
  } else {
    g.beginPath();
    g.moveTo(cx - 1.4, h * 0.52);
    g.quadraticCurveTo(cx, h * 0.535, cx + 1.4, h * 0.52);
    g.strokeStyle = INK_RED;
    g.stroke();
    g.strokeStyle = INK_BLACK;
  }
  // Headwear: a pointed crown for the K, a rounded one for the Q, a flat cap for the J.
  const top = h * 0.3;
  line(rank === 'J' ? ink : gold, () => {
    if (rank === 'K') {
      g.moveTo(cx - 7, top);
      for (let i = 0; i <= 4; i++) g.lineTo(cx - 7 + i * 3.5, i % 2 ? top - 7 : top - 3);
      g.lineTo(cx + 7, top);
    } else if (rank === 'Q') {
      g.moveTo(cx - 7, top);
      g.quadraticCurveTo(cx - 7, top - 7, cx, top - 6);
      g.quadraticCurveTo(cx + 7, top - 7, cx + 7, top);
    } else g.rect(cx - 7, top - 4.5, 14, 4.5);
  });
  line(rank === 'J' ? gold : ink, () => g.rect(cx - 7, top - 1.6, 14, 1.6));
  // The suit, small, in the box's corner.
  g.fillStyle = suitInk;
  suit(g, mark, 4.6, 5, 5);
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
  // Rounded corners: outside them stays transparent (the material cuts it away).
  g.beginPath();
  g.roundRect(0, 0, W, H, 3.5);
  g.fillStyle = PAPER;
  g.fill();
  g.clip();
  if (card === 'back') {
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
  } else {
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
      for (const flip of [false, true]) {
        g.save();
        g.beginPath();
        g.rect(bx, by + (flip ? bh / 2 : 0), bw, bh / 2);
        g.clip();
        g.translate(flip ? bx + bw : bx, flip ? by + bh : by);
        if (flip) g.rotate(Math.PI);
        courtHalf(g, rank, mark, isRed(card) ? ink : '#2f4f86', bw, bh / 2, ink); // black courts wear blue
        g.restore();
      }
      g.lineWidth = 0.55;
      g.strokeRect(bx, by, bw, bh);
    } else
      for (const [px, py] of PIPS[Number(rank)] ?? [])
        suit(g, mark, bx + px * bw, by + py * bh, 8.5, py > 0.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  cardTextures.set(card, tex);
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
