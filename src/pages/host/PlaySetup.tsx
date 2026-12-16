import { useState } from 'react';
import { auth } from '../../firebase';
import { useDbValue } from '../../hooks/useDb';
import { createRoom } from '../../lib/room';
import { hashParam, navigate } from '../../lib/router';
import { countFilled, normalizeSet, questionTotal, setsPath } from '../../lib/sets';
import type { QuestionSet } from '../../types';

export function PlaySetup() {
  const { value: sets } = useDbValue<Record<string, QuestionSet>>(setsPath());
  const [setId, setSetId] = useState<string>(hashParam('set') ?? '');
  const [buzzSeconds, setBuzzSeconds] = useState(10);
  const [answerSeconds, setAnswerSeconds] = useState(15);
  const [rounds, setRounds] = useState(2);
  const [busy, setBusy] = useState(false);

  // An unfinished room from earlier (e.g. the page was refreshed)?
  const savedRoom = localStorage.getItem('svoya-gra:hostRoom');
  const { value: savedHost } = useDbValue<string>(savedRoom ? `rooms/${savedRoom}/hostUid` : null);
  const canResume = savedRoom && savedHost === auth.currentUser?.uid;

  const list = Object.entries(sets ?? {}).map(([id, s]) => [id, normalizeSet(s)] as const);
  const chosenId = setId || list[0]?.[0] || '';
  const chosen = list.find(([id]) => id === chosenId)?.[1];

  const start = async () => {
    if (!chosen) return;
    setBusy(true);
    try {
      const code = await createRoom(chosen, chosenId, {
        buzzSeconds: clamp(buzzSeconds, 3, 60),
        answerSeconds: clamp(answerSeconds, 3, 120),
      }, chosen.round2 ? rounds : 1);
      navigate(`/host/room/${code}`);
    } catch (e) {
      alert(`Не вдалося створити кімнату: ${(e as Error).message}`);
      setBusy(false);
    }
  };

  return (
    <div className="stack narrow">
      <h2>Нова гра</h2>
      {canResume && (
        <div className="card row between wrap">
          <span>У вас є незавершена кімната <strong>{savedRoom}</strong>.</span>
          <button className="btn primary" onClick={() => navigate(`/host/room/${savedRoom}`)}>Повернутися</button>
        </div>
      )}
      {sets === undefined ? (
        <p className="muted">Завантаження…</p>
      ) : list.length === 0 ? (
        <div className="card">
          Спершу створіть набір питань у розділі <a href="#/host">Створення</a>.
        </div>
      ) : (
        <div className="card stack">
          <label className="field">
            <span>Набір питань</span>
            <select value={chosenId} onChange={(e) => setSetId(e.target.value)}>
              {list.map(([id, s]) => (
                <option key={id} value={id}>
                  {s.title} ({s.round2 ? '2 раунди, ' : ''}{countFilled(s)}/{questionTotal(s)})
                </option>
              ))}
            </select>
          </label>
          {chosen?.round2 && (
            <label className="field">
              <span>Скільки раундів грати</span>
              <select value={rounds} onChange={(e) => setRounds(+e.target.value)}>
                <option value={2}>2 раунди (у 2-му — подвійні бали)</option>
                <option value={1}>Лише 1-й раунд</option>
              </select>
            </label>
          )}
          <div className="row wrap">
            <label className="field">
              <span>Час на натискання кнопки, с</span>
              <input type="number" min={3} max={60} value={buzzSeconds}
                onChange={(e) => setBuzzSeconds(+e.target.value)} />
            </label>
            <label className="field">
              <span>Час на відповідь, с</span>
              <input type="number" min={3} max={120} value={answerSeconds}
                onChange={(e) => setAnswerSeconds(+e.target.value)} />
            </label>
          </div>
          <button className="btn primary big" disabled={busy || !chosen} onClick={start}>
            {busy ? 'Створення…' : 'Створити кімнату'}
          </button>
        </div>
      )}
    </div>
  );
}

function clamp(n: number, min: number, max: number) {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : min;
}
