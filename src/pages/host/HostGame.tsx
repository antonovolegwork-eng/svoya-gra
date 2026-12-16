import { useEffect, useRef } from 'react';
import { Board } from '../../components/Board';
import { useShownMedia } from '../../components/MediaPicker';
import { MediaView } from '../../components/MediaView';
import { Scoreboard } from '../../components/Scoreboard';
import { TimerBar } from '../../components/TimerBar';
import { auth } from '../../firebase';
import { serverNow, useDbValue, useServerNow } from '../../hooks/useDb';
import {
  hostAcceptBuzz,
  hostClearBuzz,
  hostDeleteRoom,
  hostKick,
  hostMarkCorrect,
  hostMarkWrong,
  hostOpenBuzzers,
  hostOpenQuestion,
  hostReveal,
  hostSetScore,
  hostSetState,
} from '../../lib/room';
import { navigate } from '../../lib/router';
import { VALUES, type Media, type Room, type RoomSecrets } from '../../types';

export function HostGame({ code }: { code: string }) {
  const { value: room, error } = useDbValue<Room>(`rooms/${code}`);
  const { value: secrets } = useDbValue<RoomSecrets>(`roomSecrets/${code}`);

  useHostReferee(code, room ?? null, secrets ?? null);

  if (error) return <div className="card error">Помилка: {error.message}</div>;
  if (room === undefined || secrets === undefined) return <p className="muted">Завантаження…</p>;
  if (room === null) return <div className="card">Кімнату {code} не знайдено. <a href="#/host/play">Нова гра</a></div>;
  if (room.hostUid !== auth.currentUser?.uid || !secrets)
    return <div className="card">Ви не ведучий цієї кімнати.</div>;

  const { state } = room;
  const players = room.players ?? {};
  const nameOf = (uid?: string) => (uid && players[uid]?.name) || '—';
  const run = (p: Promise<unknown>) => p.catch((e: Error) => alert(`Помилка: ${e.message}`));

  const editScore = (uid: string, current: number) => {
    const v = prompt(`Новий рахунок для ${nameOf(uid)}:`, String(current));
    if (v !== null && v.trim() !== '' && Number.isFinite(+v)) run(hostSetScore(code, uid, Math.round(+v)));
  };
  const kick = (uid: string, name: string) => {
    if (confirm(`Видалити гравця ${name}?`)) run(hostKick(code, uid));
  };
  const endGame = () => {
    if (confirm('Завершити гру й показати підсумки?')) run(hostSetState(code, { phase: 'finished' }));
  };
  const closeRoom = async () => {
    if (!confirm('Закрити кімнату? Гравці більше не зможуть до неї під’єднатися.')) return;
    await run(hostDeleteRoom(code));
    navigate('/host/play');
  };

  const joinUrl = `${window.location.origin}/#/join/${code}`;
  const remaining = VALUES.length * room.board.length -
    Object.keys(room.used ?? {}).length -
    room.board.reduce((n, c) => n + (c.available ?? []).filter((a) => !a).length, 0);

  let main: React.ReactNode;
  if (state.phase === 'lobby') {
    main = (
      <div className="card stack center-text">
        <p className="muted">Код кімнати</p>
        <div className="room-code">{code}</div>
        <p>
          Гравці відкривають <strong>{window.location.host}</strong>, тиснуть «Я гравець» і вводять код.
          <br />
          Або надішліть посилання: <a href={joinUrl} target="_blank" rel="noreferrer">{joinUrl}</a>{' '}
          <button className="btn small" onClick={() => navigator.clipboard?.writeText(joinUrl)}>Копіювати</button>
        </p>
        <button
          className="btn primary big"
          disabled={Object.keys(players).length === 0}
          onClick={() => run(hostSetState(code, { phase: 'board' }))}
        >
          Почати гру
        </button>
      </div>
    );
  } else if (state.phase === 'board') {
    main = (
      <div className="stack">
        <Board room={room} onPick={(c, q, v) => run(hostOpenQuestion(code, secrets, c, q, v))} />
        <div className="row between wrap">
          <span className="muted">Залишилось питань: {remaining}</span>
          <button className="btn" onClick={endGame}>Завершити гру</button>
        </div>
      </div>
    );
  } else if (state.phase === 'finished') {
    main = <FinalStandings room={room} />;
  } else {
    // question / buzzing / answering / reveal
    const cat = state.cat ?? 0;
    const hostQ = secrets.categories[cat]?.questions[state.q ?? 0];
    const hostAnswer = hostQ?.answer;
    main = (
      <div className="card stack question-card">
        <div className="q-meta">
          {room.board[cat]?.name} · <strong>{state.value}</strong>
        </div>
        {state.text && <div className="q-text">{state.text}</div>}
        {!(state.phase === 'reveal' && state.answerMedia) && <MediaView media={state.media} />}
        {state.phase !== 'reveal' && (
          <div className="host-answer">
            Відповідь (бачите лише ви): <strong>{hostAnswer || (hostQ?.aMedia ? '' : '—')}</strong>
            <HostAnswerMedia media={hostQ?.aMedia} setId={secrets.setId} />
          </div>
        )}

        {state.phase === 'question' && (
          <div className="row wrap center">
            <button className="btn primary big" onClick={() => run(hostOpenBuzzers(code, room))}>
              Відкрити кнопки
            </button>
            <button className="btn" onClick={() => run(hostReveal(code, room, secrets))}>Показати відповідь</button>
          </div>
        )}

        {state.phase === 'buzzing' && (
          <>
            <TimerBar deadline={state.deadline} totalSeconds={room.settings.buzzSeconds} label="Час на кнопку" />
            <p className="center-text muted">Чекаємо, хто натисне першим…</p>
            <div className="row center">
              <button className="btn" onClick={() => run(hostReveal(code, room, secrets))}>Ніхто не знає — показати відповідь</button>
            </div>
          </>
        )}

        {state.phase === 'answering' && (
          <>
            <div className="answering-name">Відповідає: {nameOf(state.answeringUid)}</div>
            <AnswerTimer room={room} />
            <div className="row center wrap">
              <button className="btn correct big" onClick={() => run(hostMarkCorrect(code, room, secrets))}>
                + Правильно (+{state.value})
              </button>
              <button className="btn wrong big" onClick={() => run(hostMarkWrong(code, room, secrets))}>
                − Неправильно (−{state.value})
              </button>
            </div>
          </>
        )}

        {state.phase === 'reveal' && (
          <>
            {state.answer && <div className="reveal-answer">Відповідь: {state.answer}</div>}
            <MediaView media={state.answerMedia} />
            {state.resultUid && <p className="center-text">✅ {nameOf(state.resultUid)} отримує {state.value}</p>}
            {state.timeUp && <p className="center-text muted">Час вийшов.</p>}
            <div className="row center">
              <button className="btn primary big" onClick={() => run(hostSetState(code, { phase: 'board' }))}>
                До табло
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="game-layout">
      <section className="game-main">
        <div className="row between wrap">
          <h2>{room.title}</h2>
          <span className="code-chip">Кімната: <strong>{code}</strong></span>
        </div>
        {main}
      </section>
      <aside className="game-side card">
        <h3>Гравці</h3>
        <Scoreboard room={room} onEditScore={editScore} onKick={state.phase === 'lobby' ? kick : undefined} />
        <p className="muted small">Натисніть на рахунок, щоб виправити його вручну.</p>
        <hr />
        <button className="btn danger small" onClick={closeRoom}>Закрити кімнату</button>
      </aside>
    </div>
  );
}

/** Small preview of the answer's photo/video, only on the host's screen. */
function HostAnswerMedia({ media, setId }: { media?: Media; setId?: string }) {
  const shown = useShownMedia(media, setId ?? '');
  return media ? <MediaView media={shown} small /> : null;
}

function AnswerTimer({ room }: { room: Room }) {
  const now = useServerNow(true, 250);
  const over = room.state.deadline !== undefined && now > room.state.deadline;
  return (
    <>
      <TimerBar deadline={room.state.deadline} totalSeconds={room.settings.answerSeconds} label="Час на відповідь" />
      {over && <p className="center-text time-up">Час вийшов! Зарахуйте відповідь або позначте як неправильну.</p>}
    </>
  );
}

export function FinalStandings({ room }: { room: Room }) {
  const players = Object.values(room.players ?? {}).sort((a, b) => b.score - a.score);
  return (
    <div className="card stack center-text">
      <h2>🏆 Підсумки</h2>
      <ol className="final">
        {players.map((p, i) => (
          <li key={i} className={i === 0 ? 'winner' : ''}>
            <span>{p.name}</span>
            <strong>{p.score}</strong>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * The host's browser acts as the referee: it accepts the first buzz and
 * closes the buzzers when the buzz timer runs out.
 */
function useHostReferee(code: string, room: Room | null, secrets: RoomSecrets | null) {
  const handled = useRef<string>('');
  const roomRef = useRef(room);
  roomRef.current = room;

  // First buzz during "buzzing" → that player answers.
  useEffect(() => {
    if (!room || !secrets || room.hostUid !== auth.currentUser?.uid) return;
    const { phase } = room.state;
    if (room.buzz && phase === 'buzzing') {
      const key = `buzz:${room.buzz.uid}:${room.buzz.at}`;
      if (handled.current === key) return;
      handled.current = key;
      hostAcceptBuzz(code, room, room.buzz.uid);
    } else if (room.buzz && phase !== 'answering') {
      hostClearBuzz(code); // leftover from an earlier question
    }
  }, [code, room, secrets]);

  // Buzz timer ran out with nobody pressing → reveal the answer.
  useEffect(() => {
    if (!secrets) return;
    const id = setInterval(() => {
      const r = roomRef.current;
      if (!r || r.hostUid !== auth.currentUser?.uid) return;
      const { phase, deadline } = r.state;
      if (phase !== 'buzzing' || !deadline || r.buzz) return;
      if (serverNow() < deadline + 500) return; // small grace for network delay
      const key = `timeout:${deadline}`;
      if (handled.current === key) return;
      handled.current = key;
      hostReveal(code, r, secrets, { timeUp: true });
    }, 250);
    return () => clearInterval(id);
  }, [code, secrets]);
}
