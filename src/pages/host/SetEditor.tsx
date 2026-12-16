import { get, ref } from 'firebase/database';
import { useEffect, useRef, useState } from 'react';
import { MediaPicker } from '../../components/MediaPicker';
import { db } from '../../firebase';
import { deleteImages } from '../../lib/media';
import { navigate } from '../../lib/router';
import {
  countFilled,
  emptyCategories,
  hasAnswer,
  hasQuestion,
  normalizeSet,
  questionTotal,
  roundsOf,
  saveSet,
  setsPath,
} from '../../lib/sets';
import { ROUND_VALUES, type Category, type QuestionSet } from '../../types';

/** Ids of uploaded photos used by the set. */
function photoIds(s: QuestionSet | null | undefined): Set<string> {
  const ids = new Set<string>();
  if (!s) return ids;
  roundsOf(s).flat().forEach((c) =>
    c.questions.forEach((q) => {
      if (q.qMedia?.id) ids.add(q.qMedia.id);
      if (q.aMedia?.id) ids.add(q.aMedia.id);
    }),
  );
  return ids;
}

export function SetEditor({ id }: { id: string }) {
  const [data, setData] = useState<QuestionSet | null | undefined>(undefined);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openCat, setOpenCat] = useState(0);
  const [round, setRound] = useState(0); // 0 = round 1, 1 = round 2
  // Drag & drop of questions inside a category: which row is dragged, and over which row.
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  // Photo bookkeeping, so removed or never-saved photos don't pile up in the database.
  const savedIds = useRef(new Set<string>()); // photos in the last saved version
  const uploadedIds = useRef(new Set<string>()); // photos uploaded while editing

  // Load once (not live) so typing is never overwritten.
  useEffect(() => {
    get(ref(db, `${setsPath()}/${id}`)).then((snap) => {
      const loaded = snap.exists() ? normalizeSet(snap.val()) : null;
      savedIds.current = photoIds(loaded);
      setData(loaded);
    });
  }, [id]);

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  if (data === undefined) return <p className="muted">Завантаження…</p>;
  if (data === null) return <div className="card">Набір не знайдено. <a href="#/host">Назад</a></div>;

  /** Categories of the round being edited. */
  const catsOf = (d: QuestionSet): Category[] => (round === 1 && d.round2 ? d.round2 : d.categories);

  /** Moves a question to another position in its category; it takes that position's value. */
  const moveQuestion = (ci: number, from: number, to: number) => {
    if (from === to || to < 0 || to > 4) return;
    edit((d) => {
      const qs = catsOf(d)[ci].questions;
      const [moved] = qs.splice(from, 1);
      qs.splice(to, 0, moved);
    });
  };

  // Functional update: safe even when called after a slow photo upload finishes.
  const edit = (fn: (d: QuestionSet) => void) => {
    setData((prev) => {
      const copy: QuestionSet = structuredClone(prev!);
      fn(copy);
      return copy;
    });
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveSet(id, data);
      const nowUsed = photoIds(data);
      const unused = [...savedIds.current, ...uploadedIds.current].filter((pid) => !nowUsed.has(pid));
      savedIds.current = nowUsed;
      uploadedIds.current = new Set();
      await deleteImages(id, unused).catch(() => {});
      setDirty(false);
    } catch (e) {
      alert(`Не вдалося зберегти: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const back = () => {
    if (dirty && !confirm('Є незбережені зміни. Вийти без збереження?')) return;
    const neverSaved = [...uploadedIds.current].filter((pid) => !savedIds.current.has(pid));
    if (neverSaved.length) deleteImages(id, neverSaved).catch(() => {});
    navigate('/host');
  };

  return (
    <div className="stack">
      <div className="row between wrap sticky-bar">
        <button className="btn" onClick={back}>← Назад</button>
        <span className="muted">{countFilled(data)} / {questionTotal(data)} питань заповнено</span>
        <button className="btn primary" disabled={!dirty || saving} onClick={save}>
          {saving ? 'Збереження…' : dirty ? 'Зберегти' : 'Збережено ✓'}
        </button>
      </div>

      <label className="field">
        <span>Назва набору</span>
        <input value={data.title} maxLength={60} onChange={(e) => edit((d) => { d.title = e.target.value; })} />
      </label>

      <div className="round-tabs">
        <button className={`round-tab ${round === 0 ? 'active' : ''}`} onClick={() => { setRound(0); setOpenCat(0); }}>
          Раунд 1 <span className="tab-count">200–1000</span>
        </button>
        {data.round2 ? (
          <>
            <button className={`round-tab ${round === 1 ? 'active' : ''}`} onClick={() => { setRound(1); setOpenCat(0); }}>
              Раунд 2 <span className="tab-count">400–2000</span>
            </button>
            {round === 1 && (
              <button
                className="btn small danger"
                onClick={() => {
                  if (!confirm('Видалити 2-й раунд з усіма його питаннями?')) return;
                  setRound(0);
                  setOpenCat(0);
                  edit((d) => { delete d.round2; });
                }}
              >
                Видалити 2-й раунд
              </button>
            )}
          </>
        ) : (
          <button
            className="btn small"
            onClick={() => {
              edit((d) => { d.round2 = emptyCategories(); });
              setRound(1);
              setOpenCat(0);
            }}
          >
            + Додати 2-й раунд
          </button>
        )}
      </div>

      <div className="tabs">
        {catsOf(data).map((c, ci) => (
          <button key={ci} className={`tab ${openCat === ci ? 'active' : ''}`} onClick={() => setOpenCat(ci)}>
            {c.name || `Категорія ${ci + 1}`}
            <span className="tab-count">
              {c.questions.filter((q) => hasQuestion(q) && hasAnswer(q)).length}/5
            </span>
          </button>
        ))}
      </div>

      {(() => {
        const ci = openCat;
        const c = catsOf(data)[ci];
        return (
          <div className="card stack">
            <label className="field">
              <span>Раунд {round + 1} · назва категорії {ci + 1}</span>
              <input
                value={c.name}
                maxLength={40}
                onChange={(e) => edit((d) => { catsOf(d)[ci].name = e.target.value; })}
              />
            </label>
            {c.questions.map((q, qi) => (
              <div
                key={qi}
                className={[
                  'q-row',
                  dragFrom === qi ? 'dragging' : '',
                  dragOver === qi && dragFrom !== null && dragFrom !== qi
                    ? dragFrom < qi ? 'drop-below' : 'drop-above'
                    : '',
                ].join(' ')}
                onDragOver={(e) => {
                  if (dragFrom === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOver !== qi) setDragOver(qi);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrom !== null) moveQuestion(ci, dragFrom, qi);
                  setDragFrom(null);
                  setDragOver(null);
                }}
              >
                <div className="q-side">
                  <div className="q-value">{ROUND_VALUES[round][qi]}</div>
                  <div className="q-move">
                    <span
                      className="drag-handle"
                      draggable
                      title="Перетягніть, щоб змінити вартість питання"
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', String(qi));
                        const rowEl = (e.currentTarget as HTMLElement).closest('.q-row');
                        if (rowEl) e.dataTransfer.setDragImage(rowEl, 20, 20);
                        setDragFrom(qi);
                      }}
                      onDragEnd={() => {
                        setDragFrom(null);
                        setDragOver(null);
                      }}
                    >
                      ⠿
                    </span>
                    <button
                      type="button"
                      className="icon-btn move-btn"
                      title="Вище (дешевше)"
                      disabled={qi === 0}
                      onClick={() => moveQuestion(ci, qi, qi - 1)}
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      className="icon-btn move-btn"
                      title="Нижче (дорожче)"
                      disabled={qi === c.questions.length - 1}
                      onClick={() => moveQuestion(ci, qi, qi + 1)}
                    >
                      ▼
                    </button>
                  </div>
                </div>
                <div className="field grow">
                  <label htmlFor={`q-${round}-${ci}-${qi}`}>Питання</label>
                  <textarea
                    id={`q-${round}-${ci}-${qi}`}
                    rows={2}
                    value={q.question}
                    onChange={(e) => edit((d) => { catsOf(d)[ci].questions[qi].question = e.target.value; })}
                  />
                  <MediaPicker
                    key={`qm-${round}-${ci}-${qi}`}
                    setId={id}
                    value={q.qMedia}
                    onUploaded={(pid) => uploadedIds.current.add(pid)}
                    onChange={(m) => edit((d) => {
                      const target = catsOf(d)[ci].questions[qi];
                      if (m) target.qMedia = m; else delete target.qMedia;
                    })}
                  />
                </div>
                <div className="field answer">
                  <label htmlFor={`a-${round}-${ci}-${qi}`}>Відповідь</label>
                  <textarea
                    id={`a-${round}-${ci}-${qi}`}
                    rows={2}
                    value={q.answer}
                    onChange={(e) => edit((d) => { catsOf(d)[ci].questions[qi].answer = e.target.value; })}
                  />
                  <MediaPicker
                    key={`am-${round}-${ci}-${qi}`}
                    setId={id}
                    value={q.aMedia}
                    onUploaded={(pid) => uploadedIds.current.add(pid)}
                    onChange={(m) => edit((d) => {
                      const target = catsOf(d)[ci].questions[qi];
                      if (m) target.aMedia = m; else delete target.aMedia;
                    })}
                  />
                </div>
              </div>
            ))}
          </div>
        );
      })()}
      <p className="muted small">
        Щоб змінити вартість питання, перетягніть його за ⠿ або натисніть ▲ ▼. Порожні питання просто не з'являться на табло. Фото зменшуються автоматично. Відео додавайте посиланням
        (YouTube, можна з часом початку, напр. <code>?t=45</code>, або пряме посилання на .mp4).
      </p>
    </div>
  );
}
