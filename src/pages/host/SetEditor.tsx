import { get, ref } from 'firebase/database';
import { useEffect, useState } from 'react';
import { db } from '../../firebase';
import { navigate } from '../../lib/router';
import { countFilled, normalizeSet, saveSet, setsPath } from '../../lib/sets';
import { VALUES, type QuestionSet } from '../../types';

export function SetEditor({ id }: { id: string }) {
  const [data, setData] = useState<QuestionSet | null | undefined>(undefined);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openCat, setOpenCat] = useState(0);

  // Load once (not live) so typing is never overwritten.
  useEffect(() => {
    get(ref(db, `${setsPath()}/${id}`)).then((snap) => setData(snap.exists() ? normalizeSet(snap.val()) : null));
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

  const edit = (fn: (d: QuestionSet) => void) => {
    const copy: QuestionSet = structuredClone(data);
    fn(copy);
    setData(copy);
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveSet(id, data);
      setDirty(false);
    } catch (e) {
      alert(`Не вдалося зберегти: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const back = () => {
    if (!dirty || confirm('Є незбережені зміни. Вийти без збереження?')) navigate('/host');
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
              {c.questions.filter((q) => q.question.trim() && q.answer.trim()).length}/5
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
                <label className="field grow">
                  <span>Питання</span>
                  <textarea
                    rows={2}
                    value={q.question}
                    onChange={(e) => edit((d) => { d.categories[ci].questions[qi].question = e.target.value; })}
                  />
                </label>
                <label className="field answer">
                  <span>Відповідь</span>
                  <input
                    value={q.answer}
                    onChange={(e) => edit((d) => { d.categories[ci].questions[qi].answer = e.target.value; })}
                  />
                </label>
              </div>
            ))}
          </div>
        );
      })()}
      <p className="muted small">Порожні питання просто не з'являться на табло.</p>
    </div>
  );
}
