export const VALUES = [200, 400, 600, 800, 1000] as const;
export const CATEGORY_COUNT = 6;

export interface Question {
  question: string;
  answer: string;
}

export interface Category {
  name: string;
  questions: Question[]; // always 5, matching VALUES
}

export interface QuestionSet {
  title: string;
  categories: Category[]; // always 6
  updatedAt: number;
}

export interface Player {
  name: string;
  score: number;
  joinedAt?: number;
  online?: boolean;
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
  value?: number;
  answer?: string; // only filled in during "reveal"
  deadline?: number; // server time (ms) when the current timer ends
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
  board: BoardCategory[];
  used?: Record<string, boolean>; // key: `${cat}_${q}`
  state: RoomState;
  players?: Record<string, Player>;
  buzz?: { uid: string; at: number };
}

/** Private copy of the questions + answers; readable only by the host. */
export interface RoomSecrets {
  hostUid: string;
  categories: Category[];
}
