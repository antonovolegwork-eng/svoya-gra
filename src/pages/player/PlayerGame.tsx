import { useEffect, useRef, useState } from 'react';
import { Board } from '../../components/Board';
import { MediaView } from '../../components/MediaView';
import { Scoreboard } from '../../components/Scoreboard';
import { TimerBar } from '../../components/TimerBar';
import { useDbValue, useServerNow } from '../../hooks/useDb';
import { buzz, trackPresence } from '../../lib/room';
import { navigate } from '../../lib/router';
import type { Room } from '../../types';
import { FinalStandings } from '../host/HostGame';

export function PlayerGame({ code, uid }: { code: string; uid: string }) {
  const { value: room, error } = useDbValue<Room>(`rooms/${code}`);
  const [pressed, setPressed] = useState<'idle' | 'sending' | 'late'>('idle');
  const isMember = Boolean(room?.players?.[uid]);

  useEffect(() => {
    if (isMember) return trackPresence(code);
  }, [code, isMember]);

  // Reset the "too late" message whenever buzzers reopen or a new question starts.
  const phaseKey = `${room?.state.phase}:${room?.state.cat}:${room?.state.q}:${room?.state.deadline}`;
  useEffect(() => setPressed('idle'), [phaseKey]);

  const state = room?.state;
  const now = useServerNow(state?.phase === 'buzzing', 100);

  // Space bar also buzzes (handy on a laptop). Hooks must run before any early return.
  const buzzRef = useRef<() => void>(() => {});
  useSpaceBar(() => buzzRef.current());

  if (error) return <div className="card error">Помилка: {error.message}</div>;
  if (room === undefined) return <p className="muted">Завантаження…</p>;
  if (room === null)
    return (
      <div className="card stack narrow">
        <p>Кімнату {code} закрито або не знайдено.</p>
        <button className="btn primary" onClick={() => navigate('/join')}>Інша кімната</button>
      </div>
    );
  if (!isMember)
    return (
      <div className="card stack narrow">
        <p>Ви не в цій кімнаті (можливо, ведучий вас видалив).</p>
        <button className="btn primary" onClick={() => navigate(`/join/${code}`)}>Приєднатися знову</button>
      </div>
    );

  const s = room.state;
  const me = room.players![uid];
  const players = room.players ?? {};
  const nameOf = (id?: string) => (id && players[id]?.name) || '—';
  const lockedOut = Boolean(s.lockedOut?.[uid]);
  const canBuzz =
    s.phase === 'buzzing' && !lockedOut && !room.buzz && pressed === 'idle' && (!s.deadline || now <= s.deadline);

  const onBuzz = async () => {
    if (!canBuzz) return;
    setPressed('sending');
    navigator.vibrate?.(60);
    const first = await buzz(code);
    if (!first) setPressed('late');
  };

  buzzRef.current = onBuzz;

  let buzzerLabel = 'Зачекайте…';
  let buzzerClass = 'waiting';
  if (s.phase === 'buzzing') {
    if (lockedOut) [buzzerLabel, buzzerClass] = ['Ви вже відповідали', 'locked'];
    else if (pressed === 'late') [buzzerLabel, buzzerClass] = ['Хтось був швидшим', 'locked'];
    else if (pressed === 'sending') [buzzerLabel, buzzerClass] = ['Натиснуто!', 'mine'];
    else if (canBuzz) [buzzerLabel, buzzerClass] = ['ТИСНИ!', 'ready'];
  } else if (s.phase === 'answering') {
    [buzzerLabel, buzzerClass] = s.answeringUid === uid ? ['Ви відповідаєте!', 'mine'] : [`Відповідає ${nameOf(s.answeringUid)}`, 'locked'];
  }

  let main: React.ReactNode;
  if (s.phase === 'lobby') {
    main = (
      <div className="card center-text stack">
        <h2>Ви в грі, {me.name}!</h2>
        <p className="muted">Чекаємо, поки ведучий почне гру…</p>
      </div>
    );
  } else if (s.phase === 'board') {
    main = (
      <>
        <p className="center-text muted">Ведучий обирає питання…</p>
        <Board room={room} />
      </>
    );
  } else if (s.phase === 'finished') {
    main = <FinalStandings room={room} />;
  } else {
    main = (
      <div className="stack">
        <div className="card stack question-card">
          <div className="q-meta">
            <span className="q-cat">{room.board[s.cat ?? 0]?.name}</span>
            <span className="q-points tile">{s.value}</span>
          </div>
          {s.text && <div className="q-text">{s.text}</div>}
          {!(s.phase === 'reveal' && s.answerMedia) && <MediaView media={s.media} />}
          {s.phase === 'buzzing' && (
            <TimerBar deadline={s.deadline} totalSeconds={room.settings.buzzSeconds} label="Час на кнопку" />
          )}
          {s.phase === 'answering' && (
            <TimerBar deadline={s.deadline} totalSeconds={room.settings.answerSeconds} label="Час на відповідь" />
          )}
          {s.phase === 'reveal' && (
            <>
              {s.answer && <div className="reveal-answer">{s.answer}</div>}
              <MediaView media={s.answerMedia} />
              {s.resultUid && <p className="result-line">{nameOf(s.resultUid)} отримує <strong>+{s.value}</strong></p>}
            </>
          )}
        </div>
        {s.phase !== 'reveal' && (
          <button className={`buzzer ${buzzerClass}`} disabled={!canBuzz} onPointerDown={onBuzz}>
            {buzzerLabel}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="game-layout player">
      <section className="game-main">
        <div className="game-head">
          <span className="code-chip">Кімната: <strong>{code}</strong></span>
          {(room.roundCount ?? 1) > 1 && s.phase !== 'lobby' && s.phase !== 'finished' && (
            <span className="round-chip">Раунд {(room.round ?? 0) + 1}</span>
          )}
          <span className="my-score">
            {me.name}<strong className={me.score < 0 ? 'neg' : ''}>{me.score}</strong>
          </span>
        </div>
        {main}
      </section>
      <aside className="game-side card">
        <h3>Рахунок</h3>
        <Scoreboard room={room} meUid={uid} />
      </aside>
    </div>
  );
}

function useSpaceBar(handler: () => void) {
  const [latest] = useState(() => ({ handler }));
  latest.handler = handler;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        latest.handler();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [latest]);
}
