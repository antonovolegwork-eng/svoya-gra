import { get, push, ref, remove, set } from 'firebase/database';
import { auth, db } from '../firebase';
import { CATEGORY_COUNT, VALUES, type Category, type Media, type Question, type QuestionSet } from '../types';

/** The set's rounds: [round 1] or [round 1, round 2]. */
export function roundsOf(s: QuestionSet): Category[][] {
  return s.round2 ? [s.categories, s.round2] : [s.categories];
}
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
  for (const c of roundsOf(s).flat())
    for (const q of c.questions) {
      if (q.qMedia) fn(q, 'qMedia');
      if (q.aMedia) fn(q, 'aMedia');
    }
}

export function emptyCategories(): Category[] {
  return Array.from({ length: CATEGORY_COUNT }, (_, i) => ({
    name: `Категорія ${i + 1}`,
    questions: VALUES.map(() => ({ question: '', answer: '' })),
  }));
}

export function emptySet(): QuestionSet {
  return { title: 'Новий набір', updatedAt: Date.now(), categories: emptyCategories() };
}

/** Makes sure any loaded/imported data has 6 categories × 5 questions per round, with string fields. */
export function normalizeSet(raw: unknown): QuestionSet {
  const data = (raw ?? {}) as Partial<QuestionSet>;
  const out: QuestionSet = {
    title: typeof data.title === 'string' && data.title.trim() ? data.title : 'Новий набір',
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
    categories: normalizeCategories(data.categories),
  };
  if (data.round2) out.round2 = normalizeCategories(data.round2);
  return out;
}

function normalizeCategories(raw: unknown): Category[] {
  const cats = (Array.isArray(raw) ? raw : Object.values(raw ?? {})) as Partial<Category>[];
  return emptyCategories().map((emptyCat, ci) => {
    const c = cats[ci] ?? {};
    const qs = (Array.isArray(c.questions) ? c.questions : Object.values(c.questions ?? {})) as Partial<Question>[];
    return {
      name: typeof c.name === 'string' ? c.name : emptyCat.name,
      questions: emptyCat.questions.map((_, qi) => {
        const q: Question = {
          question: String(qs[qi]?.question ?? ''),
          answer: String(qs[qi]?.answer ?? ''),
        };
        const qMedia = normalizeMedia(qs[qi]?.qMedia);
        const aMedia = normalizeMedia(qs[qi]?.aMedia);
        if (qMedia) q.qMedia = qMedia;
        if (aMedia) q.aMedia = aMedia;
        return q;
      }),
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

export function countFilled(s: QuestionSet): number {
  return roundsOf(s)
    .flat()
    .reduce((n, c) => n + c.questions.filter((q) => hasQuestion(q) && hasAnswer(q)).length, 0);
}

/** 30 questions per round. */
export const questionTotal = (s: QuestionSet) => roundsOf(s).length * CATEGORY_COUNT * VALUES.length;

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

export function demoSet(): QuestionSet {
  const c = (name: string, qa: [string, string][]): Category => ({
    name,
    questions: qa.map(([question, answer]) => ({ question, answer })),
  });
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
