import { useState } from 'react';
import { auth } from '../../firebase';
import { useDbValue } from '../../hooks/useDb';
import { useT } from '../../lib/i18n';
import { createRoom } from '../../lib/room';
import { hashParam, navigate } from '../../lib/router';
import { countFilled, normalizeSet, questionTotal, setsPath } from '../../lib/sets';
import type { QuestionSet } from '../../types';

export function PlaySetup() {
  const t = useT();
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
      alert(t.setup.createFailed((e as Error).message));
      setBusy(false);
    }
  };

  return (
    <div className="stack narrow">
      <h2>{t.setup.title}</h2>
      {canResume && (
        <div className="card row between wrap">
          <span>{t.setup.unfinished(savedRoom)}</span>
          <button className="btn primary" onClick={() => navigate(`/host/room/${savedRoom}`)}>{t.setup.resume}</button>
        </div>
      )}
      {sets === undefined ? (
        <p className="muted">{t.common.loading}</p>
      ) : list.length === 0 ? (
        <div className="card">{t.setup.needSet}</div>
      ) : (
        <div className="card stack">
          <label className="field">
            <span>{t.setup.setLabel}</span>
            <select value={chosenId} onChange={(e) => setSetId(e.target.value)}>
              {list.map(([id, s]) => (
                <option key={id} value={id}>
                  {t.setup.setOption(s.title, Boolean(s.round2), countFilled(s), questionTotal(s))}
                </option>
              ))}
            </select>
          </label>
          {chosen?.round2 && (
            <label className="field">
              <span>{t.setup.roundsLabel}</span>
              <select value={rounds} onChange={(e) => setRounds(+e.target.value)}>
                <option value={2}>{t.setup.rounds2}</option>
                <option value={1}>{t.setup.rounds1}</option>
              </select>
            </label>
          )}
          <div className="row wrap">
            <label className="field">
              <span>{t.setup.buzzSeconds}</span>
              <input type="number" min={3} max={60} value={buzzSeconds}
                onChange={(e) => setBuzzSeconds(+e.target.value)} />
            </label>
            <label className="field">
              <span>{t.setup.answerSeconds}</span>
              <input type="number" min={3} max={120} value={answerSeconds}
                onChange={(e) => setAnswerSeconds(+e.target.value)} />
            </label>
          </div>
          <button className="btn primary big" disabled={busy || !chosen} onClick={start}>
            {busy ? t.setup.creating : t.setup.create}
          </button>
        </div>
      )}
    </div>
  );
}

function clamp(n: number, min: number, max: number) {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : min;
}
