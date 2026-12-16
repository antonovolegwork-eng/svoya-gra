import { get, ref } from 'firebase/database';
import { useEffect, useRef, useState } from 'react';
import { MediaPicker } from '../../components/MediaPicker';
import { db } from '../../firebase';
import { deleteImages } from '../../lib/media';
import { navigate } from '../../lib/router';
import { countFilled, hasAnswer, hasQuestion, normalizeSet, saveSet, setsPath } from '../../lib/sets';
import { VALUES, type QuestionSet } from '../../types';

/** Ids of uploaded photos used by the set. */
function photoIds(s: QuestionSet | null | undefined): Set<string> {
  const ids = new Set<string>();
  s?.categories.forEach((c) =>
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
        <span className="muted">{countFilled(data)} / 30 питань заповнено</span>
        <button className="btn primary" disabled={!dirty || saving} onClick={save}>
          {saving ? 'Збереження…' : dirty ? 'Зберегти' : 'Збережено ✓'}
        </button>
      </div>

      <label className="field">
        <span>Назва набору</span>
        <input value={data.title} maxLength={60} onChange={(e) => edit((d) => { d.title = e.target.value; })} />
      </label>

      <div className="tabs">
        {data.categories.map((c, ci) => (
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
        const c = data.categories[ci];
        return (
          <div className="card stack">
            <label className="field">
              <span>Назва категорії {ci + 1}</span>
              <input
                value={c.name}
                maxLength={40}
                onChange={(e) => edit((d) => { d.categories[ci].name = e.target.value; })}
              />
            </label>
            {c.questions.map((q, qi) => (
              <div key={qi} className="q-row">
                <div className="q-value">{VALUES[qi]}</div>
                <div className="field grow">
                  <label htmlFor={`q-${ci}-${qi}`}>Питання</label>
                  <textarea
                    id={`q-${ci}-${qi}`}
                    rows={2}
                    value={q.question}
                    onChange={(e) => edit((d) => { d.categories[ci].questions[qi].question = e.target.value; })}
                  />
                  <MediaPicker
                    key={`qm-${ci}-${qi}`}
                    setId={id}
                    value={q.qMedia}
                    onUploaded={(pid) => uploadedIds.current.add(pid)}
                    onChange={(m) => edit((d) => {
                      const target = d.categories[ci].questions[qi];
                      if (m) target.qMedia = m; else delete target.qMedia;
                    })}
                  />
                </div>
                <div className="field answer">
                  <label htmlFor={`a-${ci}-${qi}`}>Відповідь</label>
                  <input
                    id={`a-${ci}-${qi}`}
                    value={q.answer}
                    onChange={(e) => edit((d) => { d.categories[ci].questions[qi].answer = e.target.value; })}
                  />
                  <MediaPicker
                    key={`am-${ci}-${qi}`}
                    setId={id}
                    value={q.aMedia}
                    onUploaded={(pid) => uploadedIds.current.add(pid)}
                    onChange={(m) => edit((d) => {
                      const target = d.categories[ci].questions[qi];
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
        Порожні питання просто не з'являться на табло. Фото зменшуються автоматично. Відео додавайте посиланням
        (YouTube, можна з часом початку, напр. <code>?t=45</code>, або пряме посилання на .mp4).
      </p>
    </div>
  );
}
