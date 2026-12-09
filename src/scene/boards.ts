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
};
