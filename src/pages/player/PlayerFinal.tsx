import { useEffect, useRef, useState } from 'react';
import { MediaView } from '../../components/MediaView';
import { TimerBar } from '../../components/TimerBar';
import { useDbValue, useServerNow } from '../../hooks/useDb';
import { useT } from '../../lib/i18n';
import { finalBetOf, placeFinalBet, saveFinalAnswer } from '../../lib/room';
import { FINAL_SECONDS, type FinalEntry, type Room } from '../../types';
import { FinalRevealList } from '../host/HostFinal';

/** The final round on a player's phone: place a hidden bet, type an answer, watch the reveal. */
export function PlayerFinal({ code, uid, room }: { code: string; uid: string; room: Room }) {
  const t = useT();
  const s = room.state;
  const me = room.players![uid];
  // Only this player (and the host) can read their entry.
  const { value: entry } = useDbValue<FinalEntry>(`finalEntries/${code}/${uid}`);
  const bet = entry?.bet;

  if (s.phase === 'finalBets') {
    return (
      <div className="card stack question-card final-card-play">
        <div className="final-label">{t.player.finalTitle}</div>
        <div className="q-text">{s.category}</div>
        {me.score > 0 ? <BetForm code={code} max={me.score} placed={bet} /> : <p className="center-text">{t.player.betNoPoints}</p>}
        <p className="center-text muted small">{t.player.betHidden}</p>
      </div>
    );
  }

  if (s.phase === 'finalQuestion') {
    return (
      <div className="stack">
        <div className="card stack question-card final-card-play">
          <div className="q-meta">
            <span className="q-cat">{s.category}</span>
            <span className="q-points tile">{t.player.yourBet(finalBetOf(entry ?? undefined))}</span>
          </div>
          {s.text && <div className="q-text">{s.text}</div>}
          <MediaView media={s.media} />
        </div>
        {/* Stays at the bottom of the screen, so a long question never pushes it out of reach. */}
        <div className="player-action stack">
          {s.timerPending ? (
            <p className="center-text muted small">{t.player.finalTimerPending}</p>
          ) : (
            <TimerBar deadline={s.deadline} totalSeconds={FINAL_SECONDS} label={t.timer.final} />
          )}
          {entry !== undefined && (
            <AnswerForm code={code} deadline={s.deadline ?? 0} initial={entry?.answer ?? ''} />
          )}
        </div>
      </div>
    );
  }

  // finalReveal
  return (
    <div className="card stack question-card final-card-play">
      <div className="q-meta">
        <span className="q-cat">{s.category}</span>
        <span className="q-points tile">{t.common.final}</span>
      </div>
      {s.text && <div className="q-text small-q">{s.text}</div>}
      <FinalRevealList room={room} current={(s.finalOrder ?? []).find((id) => room.players?.[id] && s.finalShown?.[id]?.correct === undefined)} />
      {s.answer !== undefined ? (
        <>
          {s.answer && <div className="reveal-answer">{s.answer}</div>}
          <MediaView media={s.answerMedia} />
        </>
      ) : (
        <p className="center-text muted">{t.player.waitingReveal}</p>
      )}
    </div>
  );
}

function BetForm({ code, max, placed }: { code: string; max: number; placed?: number }) {
  const t = useT();
  const [value, setValue] = useState(placed !== undefined ? String(placed) : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const n = Number(value);
  const valid = value.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= max;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return setError(t.player.betTooBig(max));
    setBusy(true);
    setError('');
    try {
      await placeFinalBet(code, n);
    } catch (err) {
      setError(t.player.betFailed((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack bet-form" onSubmit={submit}>
      <label className="field">
        <span>{t.player.betPrompt(max)}</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={max}
          step={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <div className="row wrap center">
        {[0, 0.25, 0.5, 1].map((part) => (
          <button key={part} type="button" className="btn small" onClick={() => setValue(String(Math.floor(max * part)))}>
            {part === 1 ? `${max}` : `${Math.floor(max * part)}`}
          </button>
        ))}
      </div>
      <div className="player-action stack">
        <button className="btn primary big" disabled={busy || value.trim() === ''}>
          {placed !== undefined ? t.player.changeBet : t.player.placeBet}
        </button>
        {error && <p className="error small center-text">{error}</p>}
        {placed !== undefined && <p className="center-text result-line">{t.player.betPlaced(placed)}</p>}
      </div>
    </form>
  );
}

function AnswerForm({ code, deadline, initial }: { code: string; deadline: number; initial: string }) {
  const t = useT();
  const now = useServerNow(true, 250);
  const over = now > deadline;
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>(initial ? 'saved' : 'idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(text);

  const save = (value: string) => {
    clearTimeout(timer.current);
    setStatus('saving');
    saveFinalAnswer(code, value)
      .then(() => latest.current === value && setStatus('saved'))
      .catch(() => setStatus('error'));
  };

  // Save shortly after typing stops, so the answer is in even if time runs out mid-word.
  const onChange = (value: string) => {
    setText(value);
    latest.current = value;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save(value), 350);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  if (over)
    return (
      <div className="stack">
        <p className="center-text muted">{t.player.finalTimeUp}</p>
        <div className="reveal-answer">{text.trim() || t.player.noAnswer}</div>
      </div>
    );

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        save(text);
      }}
    >
      <label className="field">
        <span>{t.player.typeAnswer}</span>
        <textarea
          rows={2}
          maxLength={200}
          value={text}
          autoFocus
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => text !== initial && save(text)}
        />
      </label>
      <p className="muted small center-text">
        {status === 'saving' ? t.player.answerSaving : status === 'saved' ? t.player.answerSaved : status === 'error' ? t.common.error('—') : t.player.answerHint}
      </p>
    </form>
  );
}
