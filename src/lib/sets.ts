import { get, push, ref, remove, set } from 'firebase/database';
import { auth, db } from '../firebase';
import {
  CATEGORY_COUNT,
  VALUES,
  type Category,
  type FinalQuestion,
  type Media,
  type Question,
  type QuestionSet,
} from '../types';

/** The set's board rounds: [round 1], [round 1, round 2] or [round 1, round 2, round 3]. */
export function roundsOf(s: QuestionSet): Category[][] {
  if (!s.round2) return [s.categories];
  return s.round3 ? [s.categories, s.round2, s.round3] : [s.categories, s.round2];
}
import { getLang, msg } from './i18n';
import { deleteAllSetMedia, uploadImage } from './media';

/** In exported .json files an uploaded photo travels inside the file as `data`. */
type PortableMedia = Media & { data?: string };

function normalizeMedia(raw: unknown): PortableMedia | undefined {
  const m = raw as Partial<PortableMedia> | null | undefined;
  if (!m || (m.kind !== 'image' && m.kind !== 'video')) return undefined;
  if (typeof m.url === 'string' && /^https?:\/\//i.test(m.url)) return { kind: m.kind, url: m.url };
  if (typeof m.id === 'string' && /^[\w-]+$/.test(m.id)) return { kind: 'image', id: m.id };
  if (typeof m.data === 'string' && m.data.startsWith('data:image/')) return { kind: 'image', data: m.data };
  return undefined;
}

/** Calls fn for every attached photo/video slot in the set. */
function eachMedia(s: QuestionSet, fn: (q: Question, key: 'qMedia' | 'aMedia') => void) {
  const questions = roundsOf(s).flatMap((c) => c.flatMap((cat) => cat.questions));
  if (s.final) questions.push(s.final);
  for (const q of questions) {
    if (q.qMedia) fn(q, 'qMedia');
    if (q.aMedia) fn(q, 'aMedia');
  }
}

export function emptyFinal(): FinalQuestion {
  return { category: '', question: '', answer: '' };
}

export function emptyCategories(): Category[] {
  return Array.from({ length: CATEGORY_COUNT }, (_, i) => ({
    name: msg().sets.categoryN(i + 1),
    questions: VALUES.map(() => ({ question: '', answer: '' })),
  }));
}

export function emptySet(): QuestionSet {
  return { title: msg().sets.newSetTitle, updatedAt: Date.now(), categories: emptyCategories() };
}

/** Makes sure any loaded/imported data has 6 categories × 5 questions per round, with string fields. */
export function normalizeSet(raw: unknown): QuestionSet {
  const data = (raw ?? {}) as Partial<QuestionSet>;
  const out: QuestionSet = {
    title: typeof data.title === 'string' && data.title.trim() ? data.title : msg().sets.newSetTitle,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
    categories: normalizeCategories(data.categories),
  };
  if (data.round2) {
    out.round2 = normalizeCategories(data.round2);
    if (data.round3) out.round3 = normalizeCategories(data.round3);
  }
  if (data.final) out.final = normalizeFinal(data.final);
  return out;
}

function normalizeQuestion(raw: Partial<Question> | undefined): Question {
  const q: Question = { question: String(raw?.question ?? ''), answer: String(raw?.answer ?? '') };
  const qMedia = normalizeMedia(raw?.qMedia);
  const aMedia = normalizeMedia(raw?.aMedia);
  if (qMedia) q.qMedia = qMedia;
  if (aMedia) q.aMedia = aMedia;
  return q;
}

function normalizeFinal(raw: unknown): FinalQuestion {
  const f = (raw ?? {}) as Partial<FinalQuestion>;
  return { category: String(f.category ?? ''), ...normalizeQuestion(f) };
}

function normalizeCategories(raw: unknown): Category[] {
  const cats = (Array.isArray(raw) ? raw : Object.values(raw ?? {})) as Partial<Category>[];
  return emptyCategories().map((emptyCat, ci) => {
    const c = cats[ci] ?? {};
    const qs = (Array.isArray(c.questions) ? c.questions : Object.values(c.questions ?? {})) as Partial<Question>[];
    return {
      name: typeof c.name === 'string' ? c.name : emptyCat.name,
      questions: emptyCat.questions.map((_, qi) => normalizeQuestion(qs[qi])),
    };
  });
}

function uid(): string {
  const u = auth.currentUser?.uid;
  if (!u) throw new Error('Not signed in');
  return u;
}

export function setsPath(): string {
  return `sets/${uid()}`;
}

export async function saveSet(id: string, data: QuestionSet): Promise<void> {
  await set(ref(db, `${setsPath()}/${id}`), { ...normalizeSet(data), updatedAt: Date.now() });
}

/** Creates a new set. Photos embedded in an imported file are uploaded into the new set. */
export async function createSet(data: QuestionSet): Promise<string> {
  const newRef = push(ref(db, setsPath()));
  const setId = newRef.key!;
  const clean = normalizeSet(data);
  const uploads: Promise<void>[] = [];
  eachMedia(clean, (q, key) => {
    const m = q[key] as PortableMedia;
    if (m.data) {
      const dataUrl = m.data;
      uploads.push(uploadImage(setId, dataUrl).then((id) => { q[key] = { kind: 'image', id }; }));
    } else if (m.id) {
      delete q[key]; // a photo id from another set/account can't be found here
    }
  });
  await Promise.all(uploads);
  await set(newRef, { ...clean, updatedAt: Date.now() });
  return setId;
}

export async function deleteSet(id: string): Promise<void> {
  await remove(ref(db, `${setsPath()}/${id}`));
  await deleteAllSetMedia(id);
}

export const hasQuestion = (q: Question) => Boolean(q.question.trim() || q.qMedia);
export const hasAnswer = (q: Question) => Boolean(q.answer.trim() || q.aMedia);

/** The final can be played once it has a question and an answer. */
export const finalReady = (s: QuestionSet) => Boolean(s.final && hasQuestion(s.final) && hasAnswer(s.final));

export function countFilled(s: QuestionSet): number {
  return roundsOf(s)
    .flat()
    .reduce((n, c) => n + c.questions.filter((q) => hasQuestion(q) && hasAnswer(q)).length, finalReady(s) ? 1 : 0);
}

/** 30 questions per round, plus 1 for the final. */
export const questionTotal = (s: QuestionSet) =>
  roundsOf(s).length * CATEGORY_COUNT * VALUES.length + (s.final ? 1 : 0);

/** Downloads the set as a .json file, with uploaded photos packed inside it. */
export async function downloadSet(id: string, s: QuestionSet) {
  const copy = normalizeSet(s);
  const reads: Promise<void>[] = [];
  eachMedia(copy, (q, key) => {
    const m = q[key]!;
    if (m.id) {
      reads.push(
        get(ref(db, `media/${uid()}/${id}/${m.id}`)).then((snap) => {
          if (snap.exists()) q[key] = { kind: 'image', data: snap.val() } as PortableMedia;
          else delete q[key];
        }),
      );
    }
  });
  await Promise.all(reads);
  const blob = new Blob([JSON.stringify(copy, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${s.title.replace(/[^\p{L}\p{N}]+/gu, '_') || 'svoya-gra'}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** The demo set, written in the current interface language. Once added, it's ordinary content. */
export function demoSet(): QuestionSet {
  const c = (name: string, qa: [string, string][]): Category => ({
    name,
    questions: qa.map(([question, answer]) => ({ question, answer })),
  });
  if (getLang() === 'en') {
    return {
      title: 'Demo game',
      updatedAt: Date.now(),
      categories: [
        c('Geography', [
          ['The capital of Ukraine', 'Kyiv'],
          ['The longest river that flows only through Ukraine', 'Southern Bug'],
          ['The highest mountain in Ukraine', 'Hoverla'],
          ['The largest ocean by area', 'Pacific'],
          ['The country that spans the most time zones', 'France (with its overseas territories)'],
        ]),
        c('Science', [
          ['The chemical formula of water', 'H₂O'],
          ['The planet closest to the Sun', 'Mercury'],
          ['How many bones does an adult human have (roughly)?', '206'],
          ['The chemical symbol for gold', 'Au'],
          ['The scientist who stated the three laws of motion', 'Isaac Newton'],
        ]),
        c('History', [
          ['The year Ukraine declared independence', '1991'],
          ['The first person in space', 'Yuri Gagarin'],
          ['In what year did the Second World War begin?', '1939'],
          ['The prince who baptised Kyivan Rus', 'Volodymyr the Great'],
          ['The town where Pylyp Orlyk’s Constitution was signed', 'Bender'],
        ]),
        c('Literature', [
          ['The author of “Kobzar”', 'Taras Shevchenko'],
          ['Who wrote “The Forest Song”?', 'Lesya Ukrainka'],
          ['The author of “Eneida”, the first work of modern Ukrainian literature', 'Ivan Kotliarevsky'],
          ['Who wrote “Shadows of Forgotten Ancestors”?', 'Mykhailo Kotsiubynsky'],
          ['Lesya Ukrainka’s real surname', 'Kosach'],
        ]),
        c('Sport', [
          ['How many players from one team are on the pitch in football?', '11'],
          ['The sport that made Serhiy Bubka famous', 'Pole vault'],
          ['How many rings are on the Olympic flag?', '5'],
          ['The city that hosted the first modern Olympic Games (1896)', 'Athens'],
          ['The length of a marathon, in km', '42.195'],
        ]),
        c('Language', [
          ['How many letters are in the Ukrainian alphabet?', '33'],
          ['The last letter of the Ukrainian alphabet', 'Я'],
          ['What do you call a word with the opposite meaning?', 'An antonym'],
          ['How many vowel sounds does Ukrainian have?', '6'],
          ['The branch of linguistics that studies speech sounds', 'Phonetics'],
        ]),
      ],
    };
  }
  return {
    title: 'Демо-гра',
    updatedAt: Date.now(),
    categories: [
      c('Географія', [
        ['Столиця України', 'Київ'],
        ['Найдовша річка, що тече лише територією України', 'Південний Буг'],
        ['Найвища гора України', 'Говерла'],
        ['Найбільший за площею океан', 'Тихий'],
        ['Країна, через яку проходить найбільше часових поясів', 'Франція (з заморськими територіями)'],
      ]),
      c('Наука', [
        ['Хімічна формула води', 'H₂O'],
        ['Планета, найближча до Сонця', 'Меркурій'],
        ['Скільки кісток у дорослої людини (приблизно)?', '206'],
        ['Хімічний символ золота', 'Au'],
        ['Учений, що сформулював три закони руху', 'Ісаак Ньютон'],
      ]),
      c('Історія', [
        ['Рік проголошення незалежності України', '1991'],
        ['Перша людина в космосі', 'Юрій Гагарін'],
        ['У якому році почалася Друга світова війна?', '1939'],
        ['Князь, що хрестив Русь', 'Володимир Великий'],
        ['Місто, де було підписано Конституцію Пилипа Орлика', 'Бендери'],
      ]),
      c('Література', [
        ['Автор «Кобзаря»', 'Тарас Шевченко'],
        ['Хто написав «Лісову пісню»?', 'Леся Українка'],
        ['Автор «Енеїди», першого твору нової української літератури', 'Іван Котляревський'],
        ['Хто написав «Тіні забутих предків»?', 'Михайло Коцюбинський'],
        ['Справжнє прізвище Лесі Українки', 'Косач'],
      ]),
      c('Спорт', [
        ['Скільки гравців однієї команди на полі у футболі?', '11'],
        ['Вид спорту, у якому прославився Сергій Бубка', 'Стрибки з жердиною'],
        ['Скільки кілець на олімпійському прапорі?', '5'],
        ['Місто, де пройшли перші сучасні Олімпійські ігри (1896)', 'Афіни'],
        ['Довжина марафонської дистанції, км', '42,195'],
      ]),
      c('Мова', [
        ['Скільки літер в українській абетці?', '33'],
        ['Остання літера української абетки', 'Я'],
        ['Як називається слово, протилежне за значенням?', 'Антонім'],
        ['Скільки голосних звуків в українській мові?', '6'],
        ['Розділ мовознавства, що вивчає звуки мови', 'Фонетика'],
      ]),
    ],
  };
}
