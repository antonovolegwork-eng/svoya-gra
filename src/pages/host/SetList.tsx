import { useRef, useState } from 'react';
import { AccountBar } from '../../components/AccountBar';
import { useDbValue } from '../../hooks/useDb';
import { useT } from '../../lib/i18n';
import { navigate } from '../../lib/router';
import {
  countFilled,
  createSet,
  deleteSet,
  demoSet,
  downloadSet,
  emptySet,
  roundsOf,
  normalizeSet,
  questionTotal,
  setsPath,
} from '../../lib/sets';
import type { QuestionSet } from '../../types';

export function SetList() {
  const t = useT();
  const { value: sets, error } = useDbValue<Record<string, QuestionSet>>(setsPath());
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const make = async (data: QuestionSet) => {
    setBusy(true);
    try {
      navigate(`/host/sets/${await createSet(data)}`);
    } catch (e) {
      alert(t.sets.createFailed((e as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const onImport = async (file: File) => {
    try {
      await make(normalizeSet(JSON.parse(await file.text())));
    } catch {
      alert(t.sets.importFailed);
    }
  };

  const list = Object.entries(sets ?? {})
    .map(([id, s]) => [id, normalizeSet(s)] as const)
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt);

  return (
    <div className="stack">
      <div className="row between wrap">
        <h2>{t.sets.title}</h2>
        <div className="row wrap">
          <button className="btn primary" disabled={busy} onClick={() => make(emptySet())}>{t.sets.newSet}</button>
          <button className="btn" disabled={busy} onClick={() => make(demoSet())}>{t.sets.demo}</button>
          <button className="btn" disabled={busy} onClick={() => fileInput.current?.click()}>{t.sets.import}</button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImport(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <AccountBar />

      {error && <div className="card error">{t.sets.dbError(error.message)}</div>}
      {sets === undefined && !error && <p className="muted">{t.common.loading}</p>}
      {sets !== undefined && list.length === 0 && (
        <div className="card">
          <p>{t.sets.empty}</p>
        </div>
      )}

      <div className="set-grid">
        {list.map(([id, s]) => (
          <div key={id} className="card set-card">
            <h3>{s.title}</h3>
            <div className="set-meta">
              <span>{t.sets.rounds(roundsOf(s).length, Boolean(s.final))}</span>
              <span>{t.sets.filled(countFilled(s), questionTotal(s))}</span>
              <span>{t.sets.edited(new Date(s.updatedAt).toLocaleString(t.locale, { dateStyle: 'medium', timeStyle: 'short' }))}</span>
            </div>
            <div className="set-progress" aria-hidden="true">
              <span style={{ width: `${(countFilled(s) / questionTotal(s)) * 100}%` }} />
            </div>
            <div className="row wrap">
              <button className="btn primary" onClick={() => navigate(`/host/sets/${id}`)}>{t.sets.edit}</button>
              <button className="btn" onClick={() => navigate(`/host/play?set=${id}`)}>{t.sets.play}</button>
              <button className="btn" onClick={() => downloadSet(id, s).catch((e: Error) => alert(t.sets.exportFailed(e.message)))}>{t.sets.export}</button>
              <button
                className="btn danger"
                onClick={() => confirm(t.sets.deleteConfirm(s.title)) && deleteSet(id)}
              >
                {t.sets.delete}
              </button>
            </div>
          </div>
        ))}
      </div>
      <p className="muted small">{t.sets.tip}</p>
    </div>
  );
}
