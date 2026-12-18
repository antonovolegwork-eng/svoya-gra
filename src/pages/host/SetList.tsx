import { useRef, useState } from 'react';
import { useDbValue } from '../../hooks/useDb';
import { navigate } from '../../lib/router';
import {
  countFilled,
  createSet,
  deleteSet,
  demoSet,
  downloadSet,
  emptySet,
  normalizeSet,
  questionTotal,
  setsPath,
} from '../../lib/sets';
import type { QuestionSet } from '../../types';

export function SetList() {
  const { value: sets, error } = useDbValue<Record<string, QuestionSet>>(setsPath());
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const make = async (data: QuestionSet) => {
    setBusy(true);
    try {
      navigate(`/host/sets/${await createSet(data)}`);
    } catch (e) {
      alert(`Не вдалося створити: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const onImport = async (file: File) => {
    try {
      await make(normalizeSet(JSON.parse(await file.text())));
    } catch {
      alert('Не вдалося прочитати файл. Потрібен .json, експортований з цієї гри.');
    }
  };

  const list = Object.entries(sets ?? {})
    .map(([id, s]) => [id, normalizeSet(s)] as const)
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt);

  return (
    <div className="stack">
      <div className="row between wrap">
        <h2>Мої набори питань</h2>
        <div className="row wrap">
          <button className="btn primary" disabled={busy} onClick={() => make(emptySet())}>+ Новий набір</button>
          <button className="btn" disabled={busy} onClick={() => make(demoSet())}>Демо-набір</button>
          <button className="btn" disabled={busy} onClick={() => fileInput.current?.click()}>Імпорт .json</button>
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

      {error && <div className="card error">Помилка доступу до бази: {error.message}. Перевірте правила бази (README, крок 3).</div>}
      {sets === undefined && !error && <p className="muted">Завантаження…</p>}
      {sets !== undefined && list.length === 0 && (
        <div className="card">
          <p>У вас ще немає наборів. Створіть новий або додайте «Демо-набір», щоб одразу спробувати гру.</p>
        </div>
      )}

      <div className="set-grid">
        {list.map(([id, s]) => (
          <div key={id} className="card set-card">
            <h3>{s.title}</h3>
            <div className="set-meta">
              <span>{s.round2 ? '2 раунди' : '1 раунд'}</span>
              <span>Заповнено {countFilled(s)} з {questionTotal(s)}</span>
              <span>Змінено {new Date(s.updatedAt).toLocaleString('uk-UA', { dateStyle: 'medium', timeStyle: 'short' })}</span>
            </div>
            <div className="set-progress" aria-hidden="true">
              <span style={{ width: `${(countFilled(s) / questionTotal(s)) * 100}%` }} />
            </div>
            <div className="row wrap">
              <button className="btn primary" onClick={() => navigate(`/host/sets/${id}`)}>Редагувати</button>
              <button className="btn" onClick={() => navigate(`/host/play?set=${id}`)}>Грати</button>
              <button className="btn" onClick={() => downloadSet(id, s).catch((e: Error) => alert(`Не вдалося експортувати: ${e.message}`))}>Експорт</button>
              <button
                className="btn danger"
                onClick={() => confirm(`Видалити «${s.title}»?`) && deleteSet(id)}
              >
                Видалити
              </button>
            </div>
          </div>
        ))}
      </div>
      <p className="muted small">
        Порада: набори прив'язані до цього браузера (анонімний вхід). Робіть «Експорт», щоб мати резервну копію або
        перенести набір на інший пристрій.
      </p>
    </div>
  );
}
