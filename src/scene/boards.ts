// Board looks: the grain or stone of the face, the hole colour, the engraved lines and numbers, and
// the edge. The layout never changes (scene/layout.ts). The host picks one for the room.
import type { BoardId } from '../domain/lobby';

export interface BoardStyle {
  label: string;
  kind: 'wood' | 'stone';
  face: string; // the face's base colour
  streaks: string[]; // 'r,g,b' broad streaks (wood) or soft clouds (stone)
  fibre: string; // 'r,g,b' grain fibres (wood) or veins (stone)
  hole: [centre: string, rim: string, wall: string]; // a drilled hole, lit from one side
  line: string; // engraved rim line, rings and numbers
  edge: string; // solid wood of the edge and the card well
  roughness: number;
  suits?: string; // card suits engraved by each base, in this colour
  seed: number;
}

export const BOARD_STYLES: Record<BoardId, BoardStyle> = {
  rosewood: {
    label: 'Rosewood',
    kind: 'wood',
    face: '#2e1a10',
    streaks: ['90,40,22', '20,10,6'],
    fibre: '120,60,30',
    hole: ['#b98c58', '#8e6238', '#4b2f17'],
    line: '#d8b07a',
    edge: '#c49a68',
    roughness: 0.8,
    seed: 11,
  },
  // White marble with warm wood holes and bronze-gold lines (user's reference 1).
  marble: {
    label: 'White marble',
    kind: 'stone',
    face: '#e8e3da',
    streaks: ['200,196,190', '255,255,255', '214,206,196'],
    fibre: '120,118,122',
    hole: ['#c89a62', '#9b6e3e', '#4e341b'],
    line: '#9a7334',
    edge: '#c49a68',
    roughness: 0.35,
    seed: 23,
  },
  // Ebony, cream holes, white lines and a card suit by every base (user's reference 4).
  ebony: {
    label: 'Ebony',
    kind: 'wood',
    face: '#171211',
    streaks: ['44,34,30', '8,6,6'],
    fibre: '70,55,48',
    hole: ['#efe3c8', '#cbb894', '#5d4d38'],
    line: '#ece3d2',
    edge: '#3a2a22',
    roughness: 0.6,
    suits: '#ece3d2',
    seed: 37,
  },
  // Light oak with dark holes and dark engraving (user's reference 5).
  oak: {
    label: 'Light oak',
    kind: 'wood',
    face: '#c99c63',
    streaks: ['150,105,60', '220,180,130'],
    fibre: '120,80,40',
    hole: ['#94673d', '#6b4626', '#2e1d0e'], // mid brown: dark marbles still show
    line: '#4a2d16',
    edge: '#8a5a32',
    roughness: 0.75,
    seed: 41,
  },
  // Walnut with brass inlay lines and honey holes.
  walnut: {
    label: 'Walnut',
    kind: 'wood',
    face: '#4a2f1d',
    streaks: ['110,70,40', '30,18,10'],
    fibre: '140,95,55',
    hole: ['#d2a66a', '#a87b45', '#563a1e'],
    line: '#e0b356',
    edge: '#6b4428',
    roughness: 0.7,
    seed: 53,
  },
  // Polished green jade with gold lines and pale holes, so green marbles still stand out.
  jade: {
    label: 'Green jade',
    kind: 'stone',
    face: '#2c654d',
    streaks: ['80,150,115', '18,62,44', '140,190,150'],
    fibre: '170,212,182',
    hole: ['#e4dab4', '#b9aa7e', '#4b4630'],
    line: '#e6c466',
    edge: '#c49a68',
    roughness: 0.55, // polished, but no glare under the spotlight
    seed: 67,
  },
};
