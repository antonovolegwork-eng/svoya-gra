import { useEffect, useRef, useState } from 'react';
import { AnimatedScore } from '../../components/AnimatedScore';
import { Avatar, avatarOf } from '../../components/Avatar';
import { Board } from '../../components/Board';
import { MediaView } from '../../components/MediaView';
import { Scoreboard } from '../../components/Scoreboard';
import { TimerBar } from '../../components/TimerBar';
import { useDbValue, useServerNow } from '../../hooks/useDb';
import { useT } from '../../lib/i18n';
import { buzz, trackPresence } from '../../lib/room';
import { navigate } from '../../lib/router';
import type { Room } from '../../types';
import { FinalStandings } from '../host/HostGame';
import { PlayerFinal } from './PlayerFinal';

export function PlayerGame({ code, uid }: { code: string; uid: string }) {
  const t = useT();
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

  if (error) return <div className="card error">{t.common.error(error.message)}</div>;
  if (room === undefined) return <p className="muted">{t.common.loading}</p>;
  if (room === null)
    return (
      <div className="card stack narrow">
        <p>{t.player.closed(code)}</p>
        <button className="btn primary" onClick={() => navigate('/join')}>{t.player.otherRoom}</button>
      </div>
    );
  if (!isMember)
    return (
      <div className="card stack narrow">
        <p>{t.player.notMember}</p>
        <button className="btn primary" onClick={() => navigate(`/join/${code}`)}>{t.player.rejoin}</button>
      </div>
    );

  const s = room.state;
  const me = room.players![uid];
  const players = room.players ?? {};
  const nameOf = (id?: string) => (id && players[id]?.name) || '—';
  const lockedOut = Boolean(s.lockedOut?.[uid]);
  const inFinal = s.phase === 'finalBets' || s.phase === 'finalQuestion' || s.phase === 'finalReveal';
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

  let buzzerLabel = t.player.buzzWait;
  let buzzerClass = 'waiting';
  if (s.phase === 'buzzing') {
    if (lockedOut) [buzzerLabel, buzzerClass] = [t.player.buzzAlready, 'locked'];
    else if (pressed === 'late') [buzzerLabel, buzzerClass] = [t.player.buzzLate, 'locked'];
    else if (pressed === 'sending') [buzzerLabel, buzzerClass] = [t.player.buzzSent, 'mine'];
    else if (canBuzz) [buzzerLabel, buzzerClass] = [t.player.buzzNow, 'ready'];
  } else if (s.phase === 'answering') {
    [buzzerLabel, buzzerClass] = s.answeringUid === uid ? [t.player.youAnswer, 'mine'] : [t.player.otherAnswers(nameOf(s.answeringUid)), 'locked'];
  }

  let main: React.ReactNode;
  if (s.phase === 'lobby') {
    main = (
      <div className="card center-text stack">
        <h2>{t.player.inGame(me.name)}</h2>
        <p className="muted">{t.player.waitingStart}</p>
      </div>
    );
  } else if (s.phase === 'board') {
    main = (
      <>
        <p className="center-text muted">{t.player.hostPicking}</p>
        <Board room={room} />
      </>
    );
  } else if (s.phase === 'finished') {
    main = <FinalStandings room={room} />;
  } else if (inFinal) {
    main = <PlayerFinal code={code} uid={uid} room={room} />;
  } else {
    main = (
      <div className="stack">
        <div className="card stack question-card">
          <div className="q-meta">
            <span className="q-cat">{room.board[s.cat ?? 0]?.name}</span>
            <span className="q-points tile">{s.value}</span>
          </div>
          {/* On the answer screen the question is hidden to leave room for the answer and its picture/video. */}
          {s.phase !== 'reveal' && s.text && <div className="q-text">{s.text}</div>}
          {!(s.phase === 'reveal' && s.answerMedia) && <MediaView media={s.media} />}
          {s.phase === 'buzzing' && !s.timerPending && (
            <TimerBar deadline={s.deadline} totalSeconds={room.settings.buzzSeconds} label={t.timer.buzz} />
          )}
          {s.phase === 'answering' && (
            <TimerBar deadline={s.deadline} totalSeconds={room.settings.answerSeconds} label={t.timer.answer} />
          )}
          {s.phase === 'reveal' && (
            <>
              {s.answer && <div className="reveal-answer">{s.answer}</div>}
              <MediaView media={s.answerMedia} />
              {s.resultUid && <p className="result-line">{t.common.gets(nameOf(s.resultUid), s.value)}</p>}
            </>
          )}
        </div>
        {s.phase !== 'reveal' && (
          // Stays at the bottom of the screen, so a long question never pushes the buzzer out of reach.
          <div className="player-action">
            <button className={`buzzer ${buzzerClass}`} disabled={!canBuzz} onPointerDown={onBuzz}>
              {/* The buzzer wears your avatar, or the avatar of whoever is answering now. */}
              <Avatar
                className="buzzer-avatar"
                size="30%"
                avatar={
                  s.phase === 'answering' && s.answeringUid
                    ? avatarOf(s.answeringUid, players[s.answeringUid]?.avatar)
                    : avatarOf(uid, me.avatar)
                }
              />
              <span className="buzzer-label">{buzzerLabel}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="game-layout player">
      <section className="game-main">
        <div className="game-head">
          <span className="code-chip">{t.common.room} <strong>{code}</strong></span>
          {inFinal ? (
            <span className="round-chip">{t.common.final}</span>
          ) : (
            (room.roundCount ?? 1) > 1 && s.phase !== 'lobby' && s.phase !== 'finished' && (
              <span className="round-chip">{t.common.round((room.round ?? 0) + 1)}</span>
            )
          )}
          <span className="my-score">
            <Avatar avatar={avatarOf(uid, me.avatar)} size={28} />
            {me.name}
            <strong>
              <AnimatedScore value={me.score} className={me.score < 0 ? 'neg' : ''} />
            </strong>
          </span>
        </div>
        {main}
      </section>
      <aside className="game-side card">
        <h3>{t.player.scores}</h3>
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
      // Typing a space in a text box (e.g. the final's answer) must not be swallowed.
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        latest.handler();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [latest]);
}
