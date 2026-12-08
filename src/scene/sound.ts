// The game's sounds: real recordings for cards, marbles, the interface and kills (CC0 files in
// public/sounds, credited in THIRD-PARTY-NOTICES.md), each action with its own sound, and Web Audio made in code for chimes, taunts and the room.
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
const level = () => (muted || document.hidden ? 0 : 0.8 * volumes.master);
// A hidden tab goes quiet while the game carries on; it comes back at the same volume.
document.addEventListener('visibilitychange', () => {
  if (master && ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02);
});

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
  for (const [name, count] of Object.entries(BANK))
    for (let i = 1; i <= count; i++) {
      const file = count > 1 ? `${name}-${i}` : name;
      void fetch(`/sounds/${file}.ogg`)
        .then((res) => res.arrayBuffer())
        .then((data) => ctx!.decodeAudioData(data))
        .then((buffer) => samples.set(file, buffer))
        .catch((error: unknown) => console.warn(`Sound ${file} did not load`, error)); // that one stays silent
    }
}

/** Every recording in public/sounds, with how many takes it has (name-1.ogg, name-2.ogg ...). */
const BANK = {
  'card-place': 3, // a card dropping onto the pile
  'card-slide': 3, // a card dealt from the deck into a hand; short and high, a card under your finger
  'card-fan': 1,
  'card-shuffle': 1,
  flip: 2, // another player's card flipping face up
  click: 3, // a choice pill
  'your-turn': 1,
  'chip-lay': 3, // a marble tapping through a hole
  'die-throw': 2, // a marble rolling into its last hole, or away after a kill
  'chips-collide': 2, // glass on glass
  // A kill mixes one hit and one tail from these at random, so no two sound alike.
  knock: 3,
  smash: 3,
  thud: 2,
  wood: 3,
} as const;
type Sample = keyof typeof BANK;
const samples = new Map<string, AudioBuffer>();

/** Play a recording; `rate` above 1 plays it higher and faster. False if it has not loaded. */
function sample(
  name: Sample,
  {
    volume = 1,
    rate = 1,
    delay = 0,
    offset = 0,
    length,
    take,
    lowpass,
  }: {
    volume?: number;
    rate?: number;
    delay?: number;
    offset?: number;
    length?: number;
    take?: number;
    lowpass?: number;
  } = {},
): boolean {
  const takes = BANK[name];
  const buffer = samples.get(takes > 1 ? `${name}-${take ?? 1 + Math.floor(Math.random() * takes)}` : name);
  if (!ctx || !out || !buffer) return false;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(offset ? 0 : volume, t);
  if (offset) gain.gain.linearRampToValueAtTime(volume, t + 0.008); // no click when starting mid-clip
  if (length) gain.gain.setTargetAtTime(0, t + length * 0.8, length * 0.1); // fade out a slice
  let tail: AudioNode = gain;
  if (lowpass) {
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = lowpass;
    tail = gain.connect(soft);
  }
  src.connect(gain);
  tail.connect(out);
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
    if (!sample('chip-lay', { volume: 0.35, rate: vary(1.35, 0.1) }))
      tone(vary(1500), 0.03, 0.08, 'triangle', 0.7);
  },
  /** The marble settling into its final hole: it drops in and rolls a little. */
  drop() {
    tone(vary(240), 0.14, 0.18, 'sine', 0.85); // the board's wooden body
    if (!sample('die-throw', { volume: 0.55, rate: vary(1.25, 0.08), length: 0.45 }))
      tone(vary(1100), 0.07, 0.35, 'sine', 0.55);
  },
  /** A kill: the clack of glass on glass, one heavy hit and one tail picked at random. */
  kill() {
    sample('chips-collide', { volume: 0.9, rate: vary(1.5, 0.08) });
    const hit = pick(['knock', 'smash', 'thud'] as const);
    if (!sample(hit, { volume: 0.7, rate: vary(1, 0.12), delay: 0.03 }))
      tone(vary(95, 0.04), 0.35, 0.5, 'sine', 0.45);
    pick(KILL_TAILS)();
  },
  /** A card dealt from the deck into a hand. */
  deal(delay = 0) {
    if (!sample('card-slide', { volume: 0.55, rate: vary(1.05, 0.1), delay }))
      hiss(vary(4200), 1.2, 0.06, 0.3, 1500, delay);
  },
  /** The mouse moves onto one of your cards: a short brush of card. */
  hover() {
    sample('card-slide', { volume: 0.18, rate: vary(1.7, 0.06), length: 0.12 });
  },
  /** A card is played: a soft paper snap and a low wooden tap, nothing sharp (user, round 5). */
  toss() {
    if (!sample('flip', { volume: 0.45, rate: vary(0.95, 0.05), lowpass: 3800 }))
      sample('card-fan', { volume: 0.4, rate: vary(1.2, 0.06), length: 0.3, lowpass: 3800 });
    sample('wood', { volume: 0.18, rate: vary(0.75, 0.05), delay: 0.04, lowpass: 1400 });
  },
  /** Another player's card flips face up before it flies in. */
  flip(delay = 0) {
    sample('flip', { volume: 0.3, rate: vary(1.2, 0.08), delay });
  },
  /** A thrown card dropping onto the pile. */
  land(delay = 0) {
    if (!sample('card-place', { volume: 0.6, rate: vary(1, 0.06), delay }))
      hiss(vary(1400), 0.9, 0.09, 0.22, 500, delay);
  },
  /** Picking a marble to move: a light tap of glass. */
  select() {
    sample('chips-collide', { volume: 0.3, rate: vary(1.9, 0.05), length: 0.15 });
  },
  /** A choice pill (Move, Burn ...). */
  click() {
    sample('click', { volume: 0.45 });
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
  /** Your turn: a short, bright confirmation. */
  ping() {
    if (!sample('your-turn', { volume: 0.55 })) tone(660, 0.6, 0.035, 'sine', 1, 0.17);
  },
  /** One sound per taunt, on the taunts volume. */
  taunt(id: string) {
    if (!buses) return;
    out = buses.taunts;
    tauntSound(id);
    out = buses.effects;
  },
  /** A quick chat line: a soft wooden pop, on the taunts volume. */
  chat() {
    if (!buses) return;
    out = buses.taunts;
    tone(vary(620, 0.04), 0.12, 0.08, 'sine', 1.25);
    out = buses.effects;
  },
  /** The camera moving between views. */
  whoosh() {
    hiss(300, 0.8, 0.35, 0.12, 1400);
  },
};

/** The second half of a kill, picked at random: the marble rolling away, a whoosh, landing in base, or nothing. */
const KILL_TAILS: (() => void)[] = [
  () => sample('die-throw', { volume: 0.5, rate: vary(1.1, 0.1), delay: 0.15, length: 0.6 }), // rolling away
  () => hiss(500, 0.8, 0.35, 0.12, 2600, 0.1), // a whoosh back to base
  () => sample('wood', { volume: 0.5, rate: vary(1, 0.1), delay: 0.35 }), // knocking into its base slot
  () => sample('chip-lay', { volume: 0.4, rate: vary(1.1, 0.1), delay: 0.4 }), // dropping into its base slot
  () => undefined,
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
