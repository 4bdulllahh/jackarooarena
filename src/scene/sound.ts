// The game's sounds: real recordings for cards, marbles and kills (CC0 files in public/sounds,
// credited in THIRD-PARTY-NOTICES.md), and Web Audio made in code for chimes, taunts and the room.
// Browsers only allow audio after a click or key press, so the context starts on the first one.

export type Channel = 'master' | 'effects' | 'taunts';

/** Saved volume 0..1 for a channel (localStorage `volume:<channel>`), 1 when missing or broken. */
function load(channel: Channel): number {
  const v = Number(localStorage.getItem(`volume:${channel}`) ?? '1');
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
}
const volumes: Record<Channel, number> = {
  master: load('master'),
  effects: load('effects'),
  taunts: load('taunts'),
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let buses: Record<'effects' | 'taunts', GainNode> | null = null;
let out: GainNode | null = null; // where the next sound plays: the effects or the taunts bus
let noise: AudioBuffer | null = null;
let muted = localStorage.getItem('muted') === '1';
const level = () => (muted ? 0 : 0.8 * volumes.master);

function start(): void {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = level();
  master.connect(ctx.destination);
  buses = { effects: ctx.createGain(), taunts: ctx.createGain() };
  for (const name of ['effects', 'taunts'] as const) {
    buses[name].gain.value = volumes[name];
    buses[name].connect(master);
  }
  out = buses.effects;
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  ambience();
  for (const name of SAMPLES)
    void fetch(`/sounds/${name}.ogg`)
      .then((res) => res.arrayBuffer())
      .then((data) => ctx!.decodeAudioData(data))
      .then((buffer) => samples.set(name, buffer))
      .catch((error: unknown) => console.warn(`Sound ${name} did not load`, error)); // that sound stays silent
}

const SAMPLES = [
  'card-place-1',
  'card-place-2',
  'card-place-3',
  'card-slide-1',
  'card-slide-2',
  'card-slide-3',
  'card-fan-1',
  'card-shuffle',
  'chip-lay-1',
  'chip-lay-2',
  'chip-lay-3',
  'chips-collide-1',
  'chips-collide-2',
  'die-throw-1',
  'die-throw-2',
  'laugh',
  'crowd',
] as const;
type Sample = (typeof SAMPLES)[number];
const samples = new Map<Sample, AudioBuffer>();

/** Play a recording; `rate` above 1 plays it higher and faster. False if it has not loaded. */
function sample(
  name: Sample,
  {
    volume = 1,
    rate = 1,
    delay = 0,
    offset = 0,
    length,
  }: { volume?: number; rate?: number; delay?: number; offset?: number; length?: number } = {},
): boolean {
  const buffer = samples.get(name);
  if (!ctx || !out || !buffer) return false;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, t);
  if (length) gain.gain.setTargetAtTime(0, t + length * 0.8, length * 0.1); // fade out a slice
  src.connect(gain).connect(out);
  src.start(t, offset, length);
  return true;
}
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

/** The room: a very quiet warm air hum, and the incense coal crackling now and then. */
function ambience(): void {
  if (!ctx || !buses || !noise) return;
  const air = ctx.createBufferSource();
  air.buffer = noise;
  air.loop = true;
  const warm = ctx.createBiquadFilter();
  warm.type = 'lowpass';
  warm.frequency.value = 320;
  const gain = ctx.createGain();
  gain.gain.value = 0.05;
  air.connect(warm).connect(gain).connect(buses.effects);
  air.start();
  const crackle = () => {
    for (let i = 0, n = 1 + Math.floor(Math.random() * 3); i < n; i++)
      hiss(vary(2600, 0.3), 5, 0.012, 0.025, 2600, i * (0.03 + Math.random() * 0.08));
    setTimeout(crackle, 1500 + Math.random() * 4000);
  };
  setTimeout(crackle, 2000);
}
addEventListener('pointerdown', start, { once: true });
addEventListener('keydown', start, { once: true });

export const isMuted = () => muted;

export function setMuted(value: boolean): void {
  muted = value;
  localStorage.setItem('muted', value ? '1' : '0');
  if (master && ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02);
}

export const getVolume = (channel: Channel) => volumes[channel];

export function setVolume(channel: Channel, value: number): void {
  volumes[channel] = Math.min(1, Math.max(0, value));
  localStorage.setItem(`volume:${channel}`, String(volumes[channel]));
  if (!ctx || !master || !buses) return;
  const node = channel === 'master' ? master : buses[channel];
  node.gain.setTargetAtTime(channel === 'master' ? level() : volumes[channel], ctx.currentTime, 0.02);
}

/** A pitched blip with a fast decay; `drop` bends the pitch down like a struck object. */
function tone(
  freq: number,
  length: number,
  volume: number,
  type: OscillatorType = 'sine',
  drop = 0.6,
  delay = 0,
) {
  if (!ctx || !out) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * drop, t + length);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

/** A burst of filtered noise: the texture of wood, paper and air. */
function hiss(freq: number, q: number, length: number, volume: number, sweepTo = freq, delay = 0) {
  if (!ctx || !out || !noise) return;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(freq, t);
  filter.frequency.exponentialRampToValueAtTime(sweepTo, t + length);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(filter).connect(gain).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + length + 0.02);
}

const vary = (x: number, amount = 0.08) => x * (1 + (Math.random() * 2 - 1) * amount);

export const sounds = {
  /** A marble tapping into each hole on its way. */
  tick() {
    if (
      !sample(pick(['chip-lay-1', 'chip-lay-2', 'chip-lay-3'] as const), {
        volume: 0.35,
        rate: vary(1.35, 0.1),
      })
    )
      tone(vary(1500), 0.03, 0.08, 'triangle', 0.7);
  },
  /** The marble settling into its final hole: it drops in and rolls a little. */
  drop() {
    tone(vary(240), 0.14, 0.18, 'sine', 0.85); // the board's wooden body
    if (
      !sample(pick(['die-throw-1', 'die-throw-2'] as const), {
        volume: 0.55,
        rate: vary(1.25, 0.08),
        length: 0.45,
      })
    )
      tone(vary(1100), 0.07, 0.35, 'sine', 0.55);
  },
  /** Glass on glass: a marble knocked off the board. */
  clack() {
    if (
      !sample(pick(['chips-collide-1', 'chips-collide-2'] as const), { volume: 0.9, rate: vary(1.5, 0.08) })
    )
      tone(vary(2600), 0.06, 0.35, 'triangle', 0.8);
  },
  /** A kill: a heavy thud, the clack of the hit, then a random mocking sting for the victim. */
  kill() {
    tone(vary(95, 0.04), 0.35, 0.5, 'sine', 0.45);
    this.clack();
    hiss(600, 0.7, 0.45, 0.14, 2400, 0.08);
    pick(STINGS)();
  },
  /** A card snapped down or dealt. */
  flick(delay = 0) {
    if (
      !sample(pick(['card-slide-1', 'card-slide-2', 'card-slide-3'] as const), {
        volume: 0.6,
        rate: vary(1, 0.1),
        delay,
      })
    )
      hiss(vary(4200), 1.2, 0.06, 0.3, 1500, delay);
  },
  /** A thrown card slapping down on the pile. */
  land(delay = 0) {
    if (
      !sample(pick(['card-place-1', 'card-place-2', 'card-place-3'] as const), {
        volume: 0.9,
        rate: vary(1, 0.06),
        delay,
      })
    )
      hiss(vary(1400), 0.9, 0.09, 0.22, 500, delay);
  },
  /** The deck gets shuffled for a new round. */
  shuffle() {
    sample('card-shuffle', { volume: 0.7 });
  },
  /** Your team won: a warm rising four-note chime. */
  win() {
    [587, 740, 880, 1175].forEach((f, i) => tone(f, 0.9 - i * 0.1, 0.12, 'sine', 1, i * 0.14));
  },
  /** Your team lost: two soft notes going down. */
  lose() {
    tone(440, 0.6, 0.1, 'sine', 1);
    tone(330, 0.9, 0.1, 'sine', 1, 0.22);
  },
  /** Your turn: your cards fan up, with a low, soft chime. */
  ping() {
    sample('card-fan-1', { volume: 0.8 });
    tone(440, 0.7, 0.05, 'sine', 1, 0.05);
    tone(660, 0.6, 0.035, 'sine', 1, 0.17);
  },
  /** One sound per taunt, on the taunts volume. */
  taunt(id: string) {
    if (!buses) return;
    out = buses.taunts;
    tauntSound(id);
    out = buses.effects;
  },
  /** The camera moving between views. */
  whoosh() {
    hiss(300, 0.8, 0.35, 0.12, 1400);
  },
};

/** A sad trombone: four sliding notes down, the last one wobbling. Made in code. */
function trombone(): void {
  if (!ctx || !out) return;
  [392, 370, 349, 330].forEach((f, i) => {
    const t = ctx!.currentTime + 0.35 + i * 0.32;
    const last = i === 3;
    const osc = ctx!.createOscillator();
    const lfo = ctx!.createOscillator();
    const depth = ctx!.createGain();
    const filter = ctx!.createBiquadFilter();
    const gain = ctx!.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f * 1.02, t);
    osc.frequency.linearRampToValueAtTime(f, t + 0.08);
    lfo.frequency.value = 6;
    depth.gain.value = last ? 9 : 0;
    lfo.connect(depth).connect(osc.frequency);
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const len = last ? 1.1 : 0.3;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.12, t + 0.04);
    gain.gain.setTargetAtTime(0, t + len - 0.12, 0.06);
    osc.connect(filter).connect(gain).connect(out!);
    for (const o of [osc, lfo]) {
      o.start(t);
      o.stop(t + len + 0.3);
    }
  });
}

/** The mocking stings a kill picks from at random, so the victim never knows which one is coming. */
const STINGS: (() => void)[] = [
  () => sample('laugh', { volume: 0.9, delay: 0.3, offset: Math.random() * 2, length: 2.2 }) || trombone(),
  trombone,
  () =>
    sample('crowd', { volume: 0.8, delay: 0.25, offset: 1 + Math.random() * 6, length: 1.8 }) || trombone(),
  () => {
    // A buzzer: wrong answer, buddy.
    tone(150, 0.5, 0.12, 'square', 0.98, 0.3);
    tone(156, 0.5, 0.1, 'sawtooth', 0.98, 0.3);
  },
];

function tauntSound(id: string) {
  if (id === 'laugh')
    for (let i = 0; i < 4; i++) tone(vary(520 - i * 40), 0.09, 0.18, 'triangle', 0.8, i * 0.11);
  else if (id === 'yalla') {
    tone(392, 0.12, 0.2, 'square', 1);
    tone(587, 0.2, 0.2, 'square', 1.05, 0.13);
  } else if (id === 'facepalm') {
    tone(140, 0.2, 0.4, 'sine', 0.5);
    hiss(900, 1, 0.08, 0.25);
  } else if (id === 'khalas') {
    tone(660, 0.12, 0.18, 'square', 1);
    tone(440, 0.3, 0.18, 'square', 0.9, 0.14);
  } else if (id === 'clap') for (let i = 0; i < 3; i++) hiss(vary(1500), 1.5, 0.05, 0.4, 1200, i * 0.16);
  else if (id === 'fire') hiss(400, 1, 0.5, 0.25, 3000);
}
