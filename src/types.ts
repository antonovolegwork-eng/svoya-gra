/** Point values per round: round 2 is worth double, round 3 triple. */
export const ROUND_VALUES: number[][] = [
  [200, 400, 600, 800, 1000],
  [400, 800, 1200, 1600, 2000],
  [600, 1200, 1800, 2400, 3000],
];
export const MAX_ROUNDS = ROUND_VALUES.length;
/** Seconds players get to type their answer in the final round. */
export const FINAL_SECONDS = 45;
export const VALUES = ROUND_VALUES[0];
export const CATEGORY_COUNT = 6;

/**
 * A photo or video attached to a question or an answer.
 * - uploaded photo: { kind: 'image', id }  → the picture lives at media/{owner}/{setId}/{id}
 * - link:           { kind: 'image' | 'video', url }
 */
export interface Media {
  kind: 'image' | 'video';
  id?: string;
  url?: string;
}

/** Media ready to display: `src` is a web address or an embedded picture (data: URL). */
export interface ShownMedia {
  kind: 'image' | 'video';
  src: string;
}

export interface Question {
  question: string;
  answer: string;
  qMedia?: Media; // shown with the question
  aMedia?: Media; // shown when the answer is revealed
}

export interface Category {
  name: string;
  questions: Question[]; // always 5, matching VALUES
}

/** The final round: one question; every player bets part of their points and types an answer. */
export interface FinalQuestion extends Question {
  category: string; // announced before the bets, the question itself stays hidden
}

export interface QuestionSet {
  title: string;
  categories: Category[]; // round 1: always 6
  round2?: Category[]; // optional round 2: 6 more categories, double points
  round3?: Category[]; // optional round 3 (only with round 2): triple points
  final?: FinalQuestion; // optional final round with bets
  updatedAt: number;
}

export interface Player {
  name: string;
  score: number;
  joinedAt?: number;
  online?: boolean;
  avatar?: string; // id of the animal avatar chosen when joining (see components/Avatar.tsx)
}

export type Phase =
  | 'lobby' // waiting for players
  | 'board' // host picks a question
  | 'question' // question shown, buzzers still locked
  | 'buzzing' // buzzers open, buzz timer running
  | 'answering' // a player buzzed, answer timer running
  | 'reveal' // correct answer shown to everyone
  | 'finalBets' // final round: category shown, players place hidden bets
  | 'finalQuestion' // final round: question shown, players type answers against the clock
  | 'finalReveal' // final round: host shows each player's answer and bet, and judges it
  | 'finished';

/** One player's final answer and bet, made public by the host when it is revealed. */
export interface FinalShown {
  answer: string;
  bet: number;
  correct?: boolean; // set once the host has judged it
}

export interface RoomState {
  phase: Phase;
  cat?: number;
  q?: number;
  text?: string;
  media?: ShownMedia; // question photo/video
  value?: number;
  answer?: string; // only filled in during "reveal"
  answerMedia?: ShownMedia; // only filled in during "reveal"
  deadline?: number; // server time (ms) when the current timer ends
  timerPending?: boolean; // buzzers are open while the host reads; countdown not started yet
  answeringUid?: string;
  lockedOut?: Record<string, boolean>; // players who already answered wrong
  resultUid?: string; // who answered correctly (for the reveal screen)
  timeUp?: boolean;
  // Final round
  category?: string; // the final's category
  finalOrder?: string[]; // players in reveal order (lowest score first)
  finalShown?: Record<string, FinalShown>; // revealed answers so far
}

export interface BoardCategory {
  name: string;
  available: boolean[]; // false = no question written for that cell
}

export interface Room {
  hostUid: string;
  createdAt: number;
  title: string;
  settings: { buzzSeconds: number; answerSeconds: number };
  board: BoardCategory[]; // the current round's board
  boards?: BoardCategory[][]; // every round's board
  round?: number; // current round: 0 = first, 1 = second, 2 = third
  roundCount?: number; // 1, 2 or 3
  hasFinal?: boolean; // the game ends with a final round with bets
  values?: number[]; // point values of the current round
  used?: Record<string, boolean>; // key: `${cat}_${q}`
  state: RoomState;
  players?: Record<string, Player>;
  buzz?: { uid: string; at: number };
}

/** Private copy of the questions + answers; readable only by the host. */
export interface RoomSecrets {
  hostUid: string;
  setId?: string; // where uploaded photos live: media/{hostUid}/{setId}
  pairCode?: string; // secret in the phone-remote link; lets the host's phone open the control panel
  categories: Category[]; // round 1
  round2?: Category[];
  round3?: Category[];
  final?: FinalQuestion;
}

/**
 * A player's final-round entry at finalEntries/{code}/{uid}. Only that player and the
 * host can read it, so nobody sees the others' bets or answers before the reveal.
 */
export interface FinalEntry {
  bet?: number;
  answer?: string;
}
