// Marble colours players pick from: 20 in 10 opposite pairs (each pair's two sit one above the
// other in the picker). Ready-made and chosen to show on every board. Seats 0-3 start as red,
// blue, yellow and green; a colour someone at the table already has is "in use".
export const MARBLE_COLORS = [
  { id: 'red', label: 'Red', hex: '#c81e1e' },
  { id: 'blue', label: 'Blue', hex: '#1d5fd6' },
  { id: 'yellow', label: 'Yellow', hex: '#ffea2e' },
  { id: 'purple', label: 'Purple', hex: '#7b3fd0' },
  { id: 'green', label: 'Green', hex: '#16924a' },
  { id: 'pink', label: 'Pink', hex: '#ff5fa8' },
  { id: 'orange', label: 'Orange', hex: '#ff7a1a' },
  { id: 'teal', label: 'Teal', hex: '#0fa3a0' },
  { id: 'white', label: 'White', hex: '#f4f2ec' },
  { id: 'black', label: 'Black', hex: '#1b1b22' },
  { id: 'lime', label: 'Lime', hex: '#9be22d' },
  { id: 'magenta', label: 'Magenta', hex: '#c2187f' },
  { id: 'sky', label: 'Sky', hex: '#5cc8ff' },
  { id: 'maroon', label: 'Maroon', hex: '#7a1630' },
  { id: 'gold', label: 'Gold', hex: '#f0b62a' },
  { id: 'navy', label: 'Navy', hex: '#1a2c6e' },
  { id: 'coral', label: 'Coral', hex: '#ff6f5e' },
  { id: 'mint', label: 'Mint', hex: '#7fe8c4' },
  { id: 'silver', label: 'Silver', hex: '#c4ccd4' },
  { id: 'olive', label: 'Olive', hex: '#5e7a1a' },
] as const;

export type ColorId = (typeof MARBLE_COLORS)[number]['id'];
export const COLOR_IDS: readonly ColorId[] = MARBLE_COLORS.map((c) => c.id);
export const isColor = (v: unknown): v is ColorId => COLOR_IDS.includes(v as ColorId);
export const DEFAULT_COLORS: readonly ColorId[] = ['red', 'blue', 'yellow', 'green'];
const byId = new Map(MARBLE_COLORS.map((c) => [c.id as ColorId, c]));
export const colorHex = (id: ColorId): string => byId.get(id)!.hex;
export const colorLabel = (id: ColorId): string => byId.get(id)!.label;

/**
 * Each seat's colour: a player's own pick if nobody before them took it, else the seat's usual
 * colour if free, else the first free one. Never two seats alike.
 */
export function resolveColors(picks: readonly (ColorId | null | undefined)[]): ColorId[] {
  const out: (ColorId | null)[] = [null, null, null, null];
  const used = new Set<ColorId>();
  picks.forEach((c, s) => {
    if (s < 4 && c && !used.has(c)) used.add((out[s] = c));
  });
  for (let s = 0; s < 4; s++) {
    if (out[s]) continue;
    const c = used.has(DEFAULT_COLORS[s]!) ? COLOR_IDS.find((id) => !used.has(id))! : DEFAULT_COLORS[s]!;
    used.add((out[s] = c));
  }
  return out as ColorId[];
}
