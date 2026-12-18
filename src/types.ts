/** Point values per round: round 2 is worth double. */
export const ROUND_VALUES: number[][] = [
  [200, 400, 600, 800, 1000],
  [400, 800, 1200, 1600, 2000],
];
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

export interface QuestionSet {
  title: string;
  categories: Category[]; // round 1: always 6
  round2?: Category[]; // optional round 2: 6 more categories, double points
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
  | 'finished';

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
  round?: number; // current round: 0 = first, 1 = second
  roundCount?: number; // 1 or 2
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
}
