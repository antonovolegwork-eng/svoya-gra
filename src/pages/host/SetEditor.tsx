import { get, ref } from 'firebase/database';
import { useEffect, useRef, useState } from 'react';
import { MediaPicker } from '../../components/MediaPicker';
import { db } from '../../firebase';
import { useT } from '../../lib/i18n';
import { deleteImages } from '../../lib/media';
import { navigate } from '../../lib/router';
import {
  countFilled,
  emptyCategories,
  emptyFinal,
  finalReady,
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
  const questions = roundsOf(s).flatMap((r) => r.flatMap((c) => c.questions));
  if (s.final) questions.push(s.final);
  questions.forEach((q) => {
    if (q.qMedia?.id) ids.add(q.qMedia.id);
    if (q.aMedia?.id) ids.add(q.aMedia.id);
  });
  return ids;
}

/** The editor tab of the final round (board rounds are 0, 1, 2). */
const FINAL_TAB = 3;
const ROUND_KEYS = ['categories', 'round2', 'round3'] as const;

export function SetEditor({ id }: { id: string }) {
  const t = useT();
  const [data, setData] = useState<QuestionSet | null | undefined>(undefined);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openCat, setOpenCat] = useState(0);
  const [round, setRound] = useState(0); // 0–2 = rounds 1–3, FINAL_TAB = final
  // Drag & drop of questions inside a category: which row is dragged, and over which row.
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  // Drag & drop of category tabs inside a round.
  const [catFrom, setCatFrom] = useState<number | null>(null);
  const [catOver, setCatOver] = useState<number | null>(null);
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

  if (data === undefined) return <p className="muted">{t.common.loading}</p>;
  if (data === null) return <div className="card">{t.editor.notFound} <a href="#/host">{t.editor.backLink}</a></div>;

  /** Categories of the round being edited. */
  const catsOf = (d: QuestionSet): Category[] => (round < FINAL_TAB && d[ROUND_KEYS[round]]) || d.categories;
  const roundCount = roundsOf(data).length;
  const goTo = (r: number) => {
    setRound(r);
    setOpenCat(0);
  };
  const addRound = () => {
    const r = roundCount; // index of the new round
    edit((d) => { d[ROUND_KEYS[r]] = emptyCategories(); });
    goTo(r);
  };
  const deleteLastRound = () => {
    const r = roundCount - 1;
    if (r < 1 || !confirm(r === 2 ? t.editor.deleteRound3Confirm : t.editor.deleteRound2Confirm)) return;
    goTo(r - 1);
    edit((d) => { delete d[ROUND_KEYS[r]]; });
  };
  const final = data.final;

  /** Moves a question to another position in its category; it takes that position's value. */
  const moveQuestion = (ci: number, from: number, to: number) => {
    if (from === to || to < 0 || to > 4) return;
    edit((d) => {
      const qs = catsOf(d)[ci].questions;
      const [moved] = qs.splice(from, 1);
      qs.splice(to, 0, moved);
    });
  };

  /** Moves a category (with all its questions) to another position in the round; the open tab follows it. */
  const moveCategory = (from: number, to: number) => {
    const count = catsOf(data).length;
    if (from === to || to < 0 || to >= count) return;
    edit((d) => {
      const cats = catsOf(d);
      const [moved] = cats.splice(from, 1);
      cats.splice(to, 0, moved);
    });
    setOpenCat((open) => {
      if (open === from) return to;
      if (from < open && to >= open) return open - 1;
      if (from > open && to <= open) return open + 1;
      return open;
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
      alert(t.editor.saveFailed((e as Error).message));
    } finally {
      setSaving(false);
    }
  };

  const back = () => {
    if (dirty && !confirm(t.editor.leaveConfirm)) return;
    const neverSaved = [...uploadedIds.current].filter((pid) => !savedIds.current.has(pid));
    if (neverSaved.length) deleteImages(id, neverSaved).catch(() => {});
    navigate('/host');
  };

  return (
    <div className="stack">
      <div className="row between wrap sticky-bar">
        <button className="btn" onClick={back}>{t.editor.back}</button>
        <span className="muted">{t.editor.filledCount(countFilled(data), questionTotal(data))}</span>
        <button className="btn primary" disabled={!dirty || saving} onClick={save}>
          {saving ? t.editor.saving : dirty ? t.editor.save : t.editor.saved}
        </button>
      </div>

      <label className="field">
        <span>{t.editor.setTitle}</span>
        <input value={data.title} maxLength={60} onChange={(e) => edit((d) => { d.title = e.target.value; })} />
      </label>

      <div className="round-tabs">
        {roundsOf(data).map((_, r) => (
          <button key={r} className={`round-tab ${round === r ? 'active' : ''}`} onClick={() => goTo(r)}>
            {t.common.round(r + 1)}{' '}
            <span className="tab-count">{ROUND_VALUES[r][0]}–{ROUND_VALUES[r][ROUND_VALUES[r].length - 1]}</span>
          </button>
        ))}
        {final && (
          <button className={`round-tab ${round === FINAL_TAB ? 'active' : ''}`} onClick={() => goTo(FINAL_TAB)}>
            {t.common.final} <span className="tab-count">{finalReady(data) ? '1/1' : '0/1'}</span>
          </button>
        )}
        {round > 0 && round === roundCount - 1 && (
          <button className="btn small danger" onClick={deleteLastRound}>
            {round === 2 ? t.editor.deleteRound3 : t.editor.deleteRound2}
          </button>
        )}
        {round === FINAL_TAB && (
          <button
            className="btn small danger"
            onClick={() => {
              if (!confirm(t.editor.deleteFinalConfirm)) return;
              goTo(0);
              edit((d) => { delete d.final; });
            }}
          >
            {t.editor.deleteFinal}
          </button>
        )}
        {roundCount < ROUND_KEYS.length && (
          <button className="btn small" onClick={addRound}>
            {roundCount === 1 ? t.editor.addRound2 : t.editor.addRound3}
          </button>
        )}
        {!final && (
          <button
            className="btn small"
            onClick={() => {
              edit((d) => { d.final = emptyFinal(); });
              goTo(FINAL_TAB);
            }}
          >
            {t.editor.addFinal}
          </button>
        )}
      </div>

      {round === FINAL_TAB && final ? (
        <div className="card stack">
          <label className="field">
            <span>{t.editor.finalCategory}</span>
            <input
              value={final.category}
              maxLength={60}
              onChange={(e) => edit((d) => { d.final!.category = e.target.value; })}
            />
          </label>
          <div className="q-row final-row">
            <div className="field grow">
              <label htmlFor="q-final">{t.editor.question}</label>
              <textarea
                id="q-final"
                rows={3}
                value={final.question}
                onChange={(e) => edit((d) => { d.final!.question = e.target.value; })}
              />
              <MediaPicker
                key="qm-final"
                setId={id}
                value={final.qMedia}
                onUploaded={(pid) => uploadedIds.current.add(pid)}
                onChange={(m) => edit((d) => {
                  if (m) d.final!.qMedia = m; else delete d.final!.qMedia;
                })}
              />
            </div>
            <div className="field answer">
              <label htmlFor="a-final">{t.editor.answer}</label>
              <textarea
                id="a-final"
                rows={3}
                value={final.answer}
                onChange={(e) => edit((d) => { d.final!.answer = e.target.value; })}
              />
              <MediaPicker
                key="am-final"
                setId={id}
                value={final.aMedia}
                onUploaded={(pid) => uploadedIds.current.add(pid)}
                onChange={(m) => edit((d) => {
                  if (m) d.final!.aMedia = m; else delete d.final!.aMedia;
                })}
              />
            </div>
          </div>
          <p className="muted small">{t.editor.finalHelp}</p>
        </div>
      ) : (<>
      <div className="tabs">
        {catsOf(data).map((c, ci) => (
          <button
            key={ci}
            draggable
            title={t.editor.dragCategoryTitle}
            className={[
              'tab',
              openCat === ci ? 'active' : '',
              catFrom === ci ? 'dragging' : '',
              catOver === ci && catFrom !== null && catFrom !== ci
                ? catFrom < ci ? 'drop-after' : 'drop-before'
                : '',
            ].join(' ')}
            onClick={() => setOpenCat(ci)}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', String(ci));
              setCatFrom(ci);
            }}
            onDragEnd={() => {
              setCatFrom(null);
              setCatOver(null);
            }}
            onDragOver={(e) => {
              if (catFrom === null) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (catOver !== ci) setCatOver(ci);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (catFrom !== null) moveCategory(catFrom, ci);
              setCatFrom(null);
              setCatOver(null);
            }}
          >
            <span className="tab-grip" aria-hidden="true">⠿</span>
            {c.name || t.sets.categoryN(ci + 1)}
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
            <div className="row cat-name-row">
              <label className="field grow">
                <span>{t.editor.categoryName(round + 1, ci + 1)}</span>
                <input
                  value={c.name}
                  maxLength={40}
                  onChange={(e) => edit((d) => { catsOf(d)[ci].name = e.target.value; })}
                />
              </label>
              <div className="cat-move">
                <button
                  type="button"
                  className="btn small"
                  title={t.editor.moveCategoryLeft}
                  aria-label={t.editor.moveCategoryLeft}
                  disabled={ci === 0}
                  onClick={() => moveCategory(ci, ci - 1)}
                >
                  ◀
                </button>
                <button
                  type="button"
                  className="btn small"
                  title={t.editor.moveCategoryRight}
                  aria-label={t.editor.moveCategoryRight}
                  disabled={ci === catsOf(data).length - 1}
                  onClick={() => moveCategory(ci, ci + 1)}
                >
                  ▶
                </button>
              </div>
            </div>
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
                      title={t.editor.dragTitle}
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
                      title={t.editor.moveUp}
                      aria-label={t.editor.moveUp}
                      disabled={qi === 0}
                      onClick={() => moveQuestion(ci, qi, qi - 1)}
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      className="icon-btn move-btn"
                      title={t.editor.moveDown}
                      aria-label={t.editor.moveDown}
                      disabled={qi === c.questions.length - 1}
                      onClick={() => moveQuestion(ci, qi, qi + 1)}
                    >
                      ▼
                    </button>
                  </div>
                </div>
                <div className="field grow">
                  <label htmlFor={`q-${round}-${ci}-${qi}`}>{t.editor.question}</label>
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
                  <label htmlFor={`a-${round}-${ci}-${qi}`}>{t.editor.answer}</label>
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
      </>)}
      <p className="muted small">{t.editor.help}</p>
    </div>
  );
}
