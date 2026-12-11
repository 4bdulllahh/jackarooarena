// Preset reactions players can throw at each other. Ids are what goes over the network.
import { HOME, type Player, ownerOf, sameTeam } from './board';
import type { Game, Play } from './game';
export const TAUNTS = [
  { id: 'laugh', label: 'Hahaha' },
  { id: 'yalla', label: 'Yalla!' },
  { id: 'facepalm', label: 'Facepalm' },
  { id: 'khalas', label: 'Khalas!' },
  { id: 'clap', label: 'Clap clap' },
  { id: 'fire', label: 'Too easy' },
] as const;

export type TauntId = (typeof TAUNTS)[number]['id'];

export const isTaunt = (id: unknown): id is TauntId => TAUNTS.some((t) => t.id === id);
export const tauntLabel = (id: TauntId): string => TAUNTS.find((t) => t.id === id)!.label;

/**
 * Quick chat, in the right-click wheel: the taunts plus four groups of set lines. Team lines go only to
 * your partner and never talk about cards (house rule: no telling your partner what to play).
 */
export const CHAT = [
  { id: 'taunts', label: 'Taunts', team: false, lines: TAUNTS },
  {
    id: 'team',
    label: 'Team',
    team: true,
    lines: [
      { id: 'team-help', label: 'Help me!' },
      { id: 'team-free', label: "I'll get you out" },
      { id: 'team-kill', label: 'Go for the kill' },
      { id: 'team-watch', label: 'Watch your back' },
      { id: 'team-open', label: 'Open up for me' },
      { id: 'team-wait', label: 'Wait for me' },
      { id: 'team-mine', label: "I've got this" },
      { id: 'team-save', label: 'Nice save' },
    ],
  },
  {
    id: 'messages',
    label: 'Messages',
    team: false,
    lines: [
      { id: 'msg-thanks', label: 'Thanks!' },
      { id: 'msg-alright', label: 'Alright' },
      { id: 'msg-please', label: 'Please' },
      { id: 'msg-sorry', label: 'My bad' },
      { id: 'msg-nice', label: 'Nice one' },
      { id: 'msg-hurry', label: 'Hurry up' },
      { id: 'msg-sec', label: 'One sec' },
      { id: 'msg-gg', label: 'Good game' },
    ],
  },
  {
    id: 'compliments',
    label: 'Compliments',
    team: false,
    lines: [
      { id: 'nice-move', label: 'What a move!' },
      { id: 'nice-brain', label: 'Big brain' },
      { id: 'nice-kill', label: 'Clean kill' },
      { id: 'nice-respect', label: 'Respect' },
      { id: 'nice-good', label: 'Too good' },
      { id: 'nice-lucky', label: 'Lucky you' },
    ],
  },
  {
    id: 'moods',
    label: 'Moods',
    team: false,
    lines: [
      { id: 'mood-seriously', label: 'Seriously?' },
      { id: 'mood-why', label: 'Why me?' },
      { id: 'mood-no', label: 'Noooo' },
      { id: 'mood-cry', label: '*sobs*' },
      { id: 'mood-yes', label: 'Yes!' },
      { id: 'mood-revenge', label: 'Revenge time' },
    ],
  },
  {
    id: 'ragebait',
    label: 'Ragebait',
    team: false,
    lines: [
      { id: 'rage-easy', label: 'Easy' },
      { id: 'rage-slow', label: 'Too slow' },
      { id: 'rage-all', label: 'Is that all?' },
      { id: 'rage-bye', label: 'Bye bye marble' },
      { id: 'rage-cry', label: 'Cry about it' },
      { id: 'rage-calc', label: 'Calculated' },
    ],
  },
] as const;

export type ChatId = (typeof CHAT)[number]['lines'][number]['id'];
const LINES: readonly { id: string; label: string; team: boolean }[] = CHAT.flatMap((g) =>
  g.lines.map((l) => ({ id: l.id, label: l.label, team: g.team })),
);
export const isChat = (id: unknown): id is ChatId => LINES.some((l) => l.id === id);
export const chatLabel = (id: ChatId): string => LINES.find((l) => l.id === id)!.label;
/** A team line: only you and your partner see it. */
export const isTeamChat = (id: ChatId): boolean => LINES.some((l) => l.id === id && l.team);

/** True if a play knocked any marble back to base (bots like to gloat about that). */
export const killed = (before: readonly number[], after: readonly number[]): boolean =>
  after.some((pos, m) => pos < 0 && before[m]! >= 0);

const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)]!;

/**
 * Bots with feelings: who says what after a play. A bot whose marble another player pushes on (a
 * 5 shoving it back past its home, a red J swap) gets cross; one that loses a marble or a card to
 * someone sulks; a killer gloats; a bot that brings a marble home cheers. Not every time.
 */
export function botMoods(
  before: Game,
  after: Game,
  by: Player,
  play: Play,
  bots: readonly boolean[],
  random: () => number,
): { seat: Player; id: ChatId }[] {
  const out = new Map<Player, ChatId>();
  const say = (seat: Player, chance: number, lines: readonly ChatId[]) => {
    if (bots[seat] && seat !== by && !out.has(seat) && random() < chance) out.set(seat, pick(lines, random));
  };
  const cross: ChatId[] = ['mood-seriously', 'mood-why', 'msg-please', 'msg-alright', 'mood-no'];
  // Someone else moved this bot's marble: a 5 push or a swap.
  const pushed =
    play.kind === 'move' || play.kind === 'swap' ? (play.kind === 'swap' ? play.target : play.marble) : -1;
  if (pushed >= 0 && !sameTeam(ownerOf(pushed), by)) say(ownerOf(pushed), 0.7, cross);
  // Lost a marble.
  after.marbles.forEach((pos, m) => {
    if (pos < 0 && before.marbles[m]! >= 0)
      say(ownerOf(m), 0.5, ['mood-cry', 'mood-no', 'mood-revenge', 'mood-why']);
  });
  // Lost a card to a red 10 or red Q.
  if (play.kind === 'burnNext' || play.kind === 'pickNext') {
    const victim =
      after.pending?.kind === 'pick'
        ? after.pending.victim
        : after.pending?.kind === 'mustBurn'
          ? after.turn
          : null;
    if (victim !== null && !sameTeam(victim, by))
      say(victim as Player, 0.5, ['mood-seriously', 'msg-please', 'mood-cry']);
  }
  // The player who moved: a bot killer gloats, a bot bringing a marble home cheers.
  if (bots[by]) {
    if (killed(before.marbles, after.marbles) && random() < 0.5)
      out.set(by, random() < 0.5 ? 'laugh' : 'fire');
    else if (after.marbles.filter((p) => p >= HOME).length > before.marbles.filter((p) => p >= HOME).length)
      if (random() < 0.3) out.set(by, 'mood-yes');
  }
  return [...out].map(([seat, id]) => ({ seat, id }));
}

/** Reactions for people watching a match: everyone at the table sees them float up. */
export const REACTIONS = [
  { id: 'react-wow', label: 'Wow!' },
  { id: 'react-ouch', label: 'Ouch' },
  { id: 'react-haha', label: 'Haha' },
  { id: 'react-clap', label: 'Clap clap' },
  { id: 'react-gg', label: 'GG' },
  { id: 'react-fire', label: 'On fire' },
] as const;
export type ReactionId = (typeof REACTIONS)[number]['id'];
export const reactionLabel = (id: unknown): string | null =>
  REACTIONS.find((r) => r.id === id)?.label ?? null;
