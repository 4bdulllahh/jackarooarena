// Graphics settings: Low keeps weak PCs at 60 fps, Medium and High add shadows, glow and smoother edges,
// Ultra renders at twice the screen's resolution or more (supersampling) for the smoothest edges.
export type Quality = 'low' | 'medium' | 'high' | 'ultra';

export interface Preset {
  pixelRatio: number; // the most screen pixels per CSS pixel we render (hi-DPI screens)
  minRatio: number; // the fewest: above 1 renders sharper than the screen and scales down (supersampling)
  shadows: number; // shadow map size, 0 = blob shadows only
  bloom: boolean;
  samples: number; // MSAA samples
  smaa: boolean; // an edge-smoothing pass after the render, for edges MSAA misses (textures, highlights)
  effects: number; // how many particles each effect makes
}

export const PRESETS: Record<Quality, Preset> = {
  low: { pixelRatio: 1, minRatio: 1, shadows: 0, bloom: false, samples: 0, smaa: false, effects: 0.35 },
  medium: { pixelRatio: 1.5, minRatio: 1, shadows: 1024, bloom: true, samples: 4, smaa: false, effects: 0.7 },
  high: { pixelRatio: 2, minRatio: 1, shadows: 2048, bloom: true, samples: 4, smaa: true, effects: 1 },
  ultra: { pixelRatio: 2.5, minRatio: 2, shadows: 4096, bloom: true, samples: 8, smaa: true, effects: 1 },
};

export const QUALITIES: Quality[] = ['low', 'medium', 'high', 'ultra'];
const isQuality = (q: unknown): q is Quality => QUALITIES.includes(q as Quality);

/** The saved setting; `?q=low` in the URL overrides it for testing. */
export function getQuality(): Quality {
  const url = new URLSearchParams(location.search).get('q');
  if (isQuality(url)) return url;
  const saved = localStorage.getItem('graphics');
  return isQuality(saved) ? saved : 'medium';
}

export function setQuality(quality: Quality): void {
  localStorage.setItem('graphics', quality);
}
