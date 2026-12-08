// Preset reactions players can throw at each other. Ids are what goes over the network.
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
