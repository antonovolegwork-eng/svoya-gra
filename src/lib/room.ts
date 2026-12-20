import {
  get,
  increment,
  onDisconnect,
  onValue,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import { auth, db } from '../firebase';
import { serverNow } from '../hooks/useDb';
import {
  FINAL_SECONDS,
  ROUND_VALUES,
  type Category,
  type FinalEntry,
  type QuestionSet,
  type Room,
  type RoomSecrets,
  type RoomState,
  type ShownMedia,
} from '../types';
import { msg } from './i18n';
import { resolveMedia } from './media';
import { finalReady, hasQuestion, roundsOf } from './sets';

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I / O to avoid confusion with 1 / 0

function randomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) code += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
  return code;
}

function myUid(): string {
  const u = auth.currentUser?.uid;
  if (!u) throw new Error('Not signed in');
  return u;
}

export const cellKey = (cat: number, q: number) => `${cat}_${q}`;

/** The questions of a round (0 = first, 1 = second, 2 = third). */
export function secretCategories(secrets: RoomSecrets, round = 0): Category[] {
  return [secrets.categories, secrets.round2, secrets.round3][round] ?? [];
}

/** Long random secret for the phone-remote link (impossible to guess). */
export function newPairCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(15));
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('');
}

// ───────────────────────── Host ─────────────────────────

export async function createRoom(
  qs: QuestionSet,
  setId: string,
  settings: Room['settings'],
  roundCount = 1,
  withFinal = false,
): Promise<string> {
  const hostUid = myUid();
  const rounds = roundsOf(qs).slice(0, Math.max(1, roundCount));
  const boards = rounds.map((cats) =>
    cats.map((c) => ({ name: c.name, available: c.questions.map(hasQuestion) })),
  );
  const final = withFinal && finalReady(qs) ? qs.final : undefined;
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = randomCode();
    if ((await get(ref(db, `rooms/${code}/hostUid`))).exists()) continue;
    const room: Omit<Room, 'createdAt'> & { createdAt: object } = {
      hostUid,
      createdAt: serverTimestamp(),
      title: qs.title,
      settings,
      board: boards[0],
      boards,
      round: 0,
      roundCount: boards.length,
      values: ROUND_VALUES[0],
      state: { phase: 'lobby' },
    };
    if (final) room.hasFinal = true;
    const secrets: RoomSecrets = { hostUid, setId, pairCode: newPairCode(), categories: rounds[0] };
    if (rounds[1]) secrets.round2 = rounds[1];
    if (rounds[2]) secrets.round3 = rounds[2];
    if (final) secrets.final = final;
    await set(ref(db, `rooms/${code}`), room);
    await set(ref(db, `roomSecrets/${code}`), secrets);
    await remove(ref(db, `finalEntries/${code}`)).catch(() => {}); // leftovers from an old room with this code
    localStorage.setItem('svoya-gra:hostRoom', code);
    return code;
  }
  throw new Error(msg().host.noFreeCode);
}

export function hostSetState(code: string, state: RoomState) {
  return set(ref(db, `rooms/${code}/state`), state);
}

/** The question's photo/video, made readable for the players (uploaded photos are copied in). */
function secretMedia(
  secrets: RoomSecrets,
  round: number,
  cat: number,
  q: number,
  which: 'qMedia' | 'aMedia',
): Promise<ShownMedia | null> {
  const m = secretCategories(secrets, round)[cat]?.questions[q]?.[which];
  return resolveMedia(m, secrets.hostUid, secrets.setId).catch(() => null);
}

export async function hostOpenQuestion(
  code: string,
  room: Room,
  secrets: RoomSecrets,
  cat: number,
  q: number,
  value: number,
) {
  const round = room.round ?? 0;
  const question = secretCategories(secrets, round)[cat].questions[q];
  const media = await secretMedia(secrets, round, cat, q, 'qMedia');
  // Buzzers open right away, so a quick player can buzz while the host is still reading.
  // The countdown only starts when the host presses "Start timer"; until then the
  // deadline is far away (the database rules still need one to accept a buzz).
  const state: RoomState = {
    phase: 'buzzing',
    cat,
    q,
    value,
    text: question.question,
    deadline: serverNow() + READING_TIME_MS,
    timerPending: true,
  };
  if (media) state.media = media;
  await update(ref(db, `rooms/${code}`), { buzz: null, state });
}

/** How long buzzers stay open while the host reads, before the countdown is started. */
const READING_TIME_MS = 6 * 60 * 60 * 1000;

/** Starts the buzz countdown (buzzers are already open). Also opens buzzers in rooms from older versions. */
export function hostStartTimer(code: string, room: Room) {
  return update(ref(db, `rooms/${code}/state`), {
    phase: 'buzzing',
    timerPending: null,
    deadline: serverNow() + room.settings.buzzSeconds * 1000,
  });
}

/** Called by the host's browser when a buzz arrives during "buzzing". */
export function hostAcceptBuzz(code: string, room: Room, uid: string) {
  return update(ref(db, `rooms/${code}/state`), {
    phase: 'answering',
    answeringUid: uid,
    timerPending: null,
    deadline: serverNow() + room.settings.answerSeconds * 1000,
  });
}

/** Removes null/undefined fields so objects are safe to write with set(). */
function clean<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined)) as T;
}

async function revealUpdates(room: Room, secrets: RoomSecrets, extra: Partial<RoomState> = {}) {
  const { cat, q } = room.state;
  if (cat === undefined || q === undefined) return {};
  const round = room.round ?? 0;
  const answerMedia = await secretMedia(secrets, round, cat, q, 'aMedia');
  const state: RoomState = clean({
    ...room.state,
    phase: 'reveal',
    answer: secretCategories(secrets, round)[cat]?.questions[q]?.answer || (answerMedia ? '' : '—'),
    answerMedia: answerMedia ?? undefined,
    deadline: undefined,
    timerPending: undefined,
    answeringUid: undefined,
    ...extra,
  });
  return { buzz: null, [`used/${cellKey(cat, q)}`]: true, state };
}

/** Shows the answer to everyone and marks the cell as used (time up / nobody knew / skip). */
export async function hostReveal(code: string, room: Room, secrets: RoomSecrets, extra: Partial<RoomState> = {}) {
  return update(ref(db, `rooms/${code}`), await revealUpdates(room, secrets, extra));
}

export async function hostMarkCorrect(code: string, room: Room, secrets: RoomSecrets) {
  const uid = room.state.answeringUid;
  if (!uid) return;
  return update(ref(db, `rooms/${code}`), {
    [`players/${uid}/score`]: increment(room.state.value ?? 0),
    ...(await revealUpdates(room, secrets, { resultUid: uid })),
  });
}

export async function hostMarkWrong(code: string, room: Room, secrets: RoomSecrets) {
  const uid = room.state.answeringUid;
  if (!uid) return;
  const lockedOut = { ...(room.state.lockedOut ?? {}), [uid]: true };
  const scoreUpdate = { [`players/${uid}/score`]: increment(-(room.state.value ?? 0)) };
  // Anyone left who can still buzz?
  const stillCanBuzz = Object.entries(room.players ?? {}).some(
    ([pid, p]) => p.online !== false && !lockedOut[pid],
  );
  if (!stillCanBuzz) {
    return update(ref(db, `rooms/${code}`), {
      ...scoreUpdate,
      ...(await revealUpdates({ ...room, state: { ...room.state, lockedOut } }, secrets)),
    });
  }
  // Re-open the buzzers for the others with a fresh buzz timer.
  return update(ref(db, `rooms/${code}`), {
    ...scoreUpdate,
    buzz: null,
    'state/phase': 'buzzing',
    'state/answeringUid': null,
    'state/timerPending': null,
    'state/lockedOut': lockedOut,
    'state/deadline': serverNow() + room.settings.buzzSeconds * 1000,
  });
}

/** Moves the game to the next round: new board, higher values, scores stay. */
export function hostStartNextRound(code: string, room: Room) {
  const next = (room.round ?? 0) + 1;
  const board = room.boards?.[next];
  if (!board) return Promise.resolve();
  return update(ref(db, `rooms/${code}`), {
    round: next,
    board,
    values: ROUND_VALUES[next],
    used: null,
    buzz: null,
    state: { phase: 'board' },
  });
}

// ─────────────── Final round ───────────────
// finalBets → finalQuestion → finalReveal → finished.
// Bets and answers are written by each player to finalEntries/{code}/{uid}, which only
// that player and the host can read. The host copies each one into the public room
// state when revealing it.

/** Announces the final's category; players can now place bets. */
export async function hostStartFinal(code: string, secrets: RoomSecrets) {
  if (!secrets.final) return;
  await remove(ref(db, `finalEntries/${code}`));
  await update(ref(db, `rooms/${code}`), {
    buzz: null,
    state: { phase: 'finalBets', category: secrets.final.category },
  });
}

/**
 * Closes the bets and shows the question. Players can start typing right away, but the
 * FINAL_SECONDS countdown only starts when the host presses "Start timer" (hostStartFinalTimer).
 * Until then the deadline is far away, so the database rules keep accepting answers.
 */
export async function hostShowFinalQuestion(code: string, room: Room, secrets: RoomSecrets) {
  const f = secrets.final;
  if (!f) return;
  const media = await resolveMedia(f.qMedia, secrets.hostUid, secrets.setId).catch(() => null);
  const state: RoomState = {
    phase: 'finalQuestion',
    category: room.state.category ?? f.category,
    text: f.question,
    deadline: serverNow() + READING_TIME_MS,
    timerPending: true,
  };
  if (media) state.media = media;
  await hostSetState(code, state);
}

/** Starts the final's countdown: players have FINAL_SECONDS from now. */
export function hostStartFinalTimer(code: string) {
  return update(ref(db, `rooms/${code}/state`), {
    timerPending: null,
    deadline: serverNow() + FINAL_SECONDS * 1000,
  });
}

/** The bet as it counts: never more than the player had when the bets closed, never below 0. */
export function finalBetOf(entry: FinalEntry | undefined): number {
  const bet = Math.round(Number(entry?.bet ?? 0));
  return Number.isFinite(bet) && bet > 0 ? bet : 0;
}

/** Answers are in: reveal them one by one, lowest score first. */
export function hostStartFinalReveal(code: string, room: Room) {
  const order = Object.entries(room.players ?? {})
    .sort((a, b) => a[1].score - b[1].score || (a[1].joinedAt ?? 0) - (b[1].joinedAt ?? 0))
    .map(([uid]) => uid);
  return update(ref(db, `rooms/${code}/state`), {
    phase: 'finalReveal',
    deadline: null,
    timerPending: null,
    finalOrder: order,
    finalShown: null,
  });
}

/** Shows one player's answer and bet to everyone. */
export function hostShowFinalAnswer(code: string, uid: string, entry: FinalEntry | undefined) {
  return set(ref(db, `rooms/${code}/state/finalShown/${uid}`), {
    answer: String(entry?.answer ?? '').slice(0, 200),
    bet: finalBetOf(entry),
  });
}

/** Judges a revealed answer: the bet is added to or taken from the player's score. */
export function hostJudgeFinal(code: string, room: Room, uid: string, correct: boolean) {
  const shown = room.state.finalShown?.[uid];
  if (!shown || shown.correct !== undefined) return Promise.resolve();
  return update(ref(db, `rooms/${code}`), {
    [`players/${uid}/score`]: increment(correct ? shown.bet : -shown.bet),
    [`state/finalShown/${uid}/correct`]: correct,
  });
}

/** Shows the final's correct answer to everyone. */
export async function hostShowFinalCorrect(code: string, secrets: RoomSecrets) {
  const f = secrets.final;
  if (!f) return;
  const answerMedia = await resolveMedia(f.aMedia, secrets.hostUid, secrets.setId).catch(() => null);
  await update(ref(db, `rooms/${code}/state`), {
    answer: f.answer || (answerMedia ? '' : '—'),
    answerMedia: answerMedia ?? null,
  });
}

export function hostClearBuzz(code: string) {
  return remove(ref(db, `rooms/${code}/buzz`));
}

export function hostSetScore(code: string, uid: string, score: number) {
  return set(ref(db, `rooms/${code}/players/${uid}/score`), score);
}

export function hostKick(code: string, uid: string) {
  return remove(ref(db, `rooms/${code}/players/${uid}`));
}

/** Makes sure an older room has a pairing secret, and returns it. */
export async function ensurePairCode(code: string, secrets: RoomSecrets): Promise<string> {
  if (secrets.pairCode) return secrets.pairCode;
  const pairCode = newPairCode();
  await update(ref(db, `roomSecrets/${code}`), { pairCode });
  return pairCode;
}

/** Called on the host's phone: proves it holds the pairing secret from the QR code. */
export function claimRemote(code: string, pairKey: string) {
  return set(ref(db, `roomControllers/${code}/${myUid()}`), pairKey);
}

export async function hostDeleteRoom(code: string) {
  await remove(ref(db, `finalEntries/${code}`)).catch(() => {});
  await remove(ref(db, `roomSecrets/${code}`));
  await remove(ref(db, `rooms/${code}`));
  await remove(ref(db, `roomControllers/${code}`)).catch(() => {});
  localStorage.removeItem('svoya-gra:hostRoom');
}

// ───────────────────────── Player ─────────────────────────

/** A reason the player can't join; the join screen shows it in the current interface language. */
export class JoinError extends Error {
  constructor(public reason: 'roomNotFound' | 'ownRoom') {
    super(reason);
  }
}

export async function joinRoom(code: string, name: string, avatar?: string): Promise<void> {
  const uid = myUid();
  const roomSnap = await get(ref(db, `rooms/${code}/hostUid`));
  if (!roomSnap.exists()) throw new JoinError('roomNotFound');
  if (roomSnap.val() === uid) throw new JoinError('ownRoom');
  const playerRef = ref(db, `rooms/${code}/players/${uid}`);
  const existing = await get(playerRef);
  const write = (withAvatar: boolean) => {
    const extra = withAvatar && avatar ? { avatar } : {};
    return existing.exists()
      ? update(playerRef, { name, online: true, ...extra })
      : set(playerRef, { name, score: 0, joinedAt: serverTimestamp(), online: true, ...extra });
  };
  try {
    await write(true);
  } catch (e) {
    // Database rules from before avatars reject the new field: join without it
    // (everyone then gets a stand-in avatar) until the latest rules are published.
    if (!avatar || !/permission/i.test(String((e as Error)?.message ?? e))) throw e;
    console.warn('Avatar not saved: publish the latest database.rules.json in Firebase to store avatars.');
    await write(false);
  }
  localStorage.setItem('svoya-gra:player', JSON.stringify({ code, name, avatar }));
}

/** Keeps players/{uid}/online true while this tab is connected, false when it disconnects. */
export function trackPresence(code: string): () => void {
  const uid = myUid();
  const onlineRef = ref(db, `rooms/${code}/players/${uid}/online`);
  return onValue(ref(db, '.info/connected'), async (snap) => {
    if (snap.val() !== true) return;
    // Only touch the flag if we're still in the room (we may have been removed by the host).
    if (!(await get(ref(db, `rooms/${code}/players/${uid}/name`))).exists()) return;
    await onDisconnect(onlineRef).set(false);
    await set(onlineRef, true);
  });
}

/** Tries to buzz. Resolves true if we were first; the database rules reject everyone else. */
export async function buzz(code: string): Promise<boolean> {
  try {
    await set(ref(db, `rooms/${code}/buzz`), { uid: myUid(), at: serverTimestamp() });
    return true;
  } catch {
    return false;
  }
}

/** Places (or changes) this player's final bet. Allowed only while bets are open. */
export function placeFinalBet(code: string, bet: number) {
  return set(ref(db, `finalEntries/${code}/${myUid()}/bet`), Math.max(0, Math.round(bet)));
}

/** Saves this player's typed final answer. Allowed only while the final timer runs. */
export function saveFinalAnswer(code: string, answer: string) {
  return set(ref(db, `finalEntries/${code}/${myUid()}/answer`), answer.slice(0, 200));
}
