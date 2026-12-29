import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { AnimatedScore } from '../../components/AnimatedScore';
import { Avatar, avatarOf } from '../../components/Avatar';
import { Board } from '../../components/Board';
import { Confetti } from '../../components/Confetti';
import { useShownMedia } from '../../components/MediaPicker';
import { MediaView } from '../../components/MediaView';
import { Scoreboard } from '../../components/Scoreboard';
import { TimerBar } from '../../components/TimerBar';
import { auth } from '../../firebase';
import { serverNow, useDbValue, useServerNow } from '../../hooks/useDb';
import {
  claimRemote,
  ensurePairCode,
  hostAcceptBuzz,
  hostClearBuzz,
  hostDeleteRoom,
  hostKick,
  hostMarkCorrect,
  hostMarkWrong,
  hostStartTimer,
  hostOpenQuestion,
  hostStartFinal,
  hostStartNextRound,
  hostReveal,
  hostSetScore,
  hostSetState,
  secretCategories,
} from '../../lib/room';
import { useT } from '../../lib/i18n';
import { navigate } from '../../lib/router';
import { VALUES, type Media, type Room, type RoomSecrets } from '../../types';
import { HostFinal } from './HostFinal';

/**
 * mode "screen": the big screen you share with players. It never shows answers.
 * mode "panel":  the host's control panel ("пульт"), in a separate window or on the host's phone. Shows answers.
 */
export function HostGame({ code, mode = 'screen', pairKey }: { code: string; mode?: 'screen' | 'panel'; pairKey?: string | null }) {
  const t = useT();
  const isPanel = mode === 'panel';
  const [ready, setReady] = useState(!pairKey);
  const [pairError, setPairError] = useState('');

  // Phone remote: first prove we have the secret from the QR code, then read the answers.
  useEffect(() => {
    if (!pairKey) return;
    claimRemote(code, pairKey)
      .then(() => setReady(true))
      .catch((e: Error) => setPairError(e.message));
  }, [code, pairKey]);

  const { value: room, error } = useDbValue<Room>(`rooms/${code}`);
  const { value: secrets, error: secretsError } = useDbValue<RoomSecrets>(ready ? `roomSecrets/${code}` : null);
  const isHost = Boolean(room && room.hostUid === auth.currentUser?.uid);

  // Only the shared screen acts as referee, so two open host windows never both do it.
  useHostReferee(code, room ?? null, secrets ?? null, !isPanel);

  if (error) return <div className="card error">{t.common.error(error.message)}</div>;
  if (pairError || (secretsError && isPanel))
    return (
      <div className="card stack narrow">
        <h3>{t.host.noRemoteAccess}</h3>
        <p>{t.host.rescan}</p>
      </div>
    );
  if (room === undefined || (ready && secrets === undefined && !secretsError)) return <p className="muted">{t.common.loading}</p>;
  if (room === null) return <div className="card">{t.host.roomNotFound(code)} <a href="#/host/play">{t.host.newGame}</a></div>;
  if (!secrets || (!isPanel && !isHost))
    return <div className="card">{t.host.notHost}</div>;

  const { state } = room;
  const players = room.players ?? {};
  const nameOf = (uid?: string) => (uid && players[uid]?.name) || '—';
  const run = (p: Promise<unknown>) => p.catch((e: Error) => alert(t.common.error(e.message)));

  const editScore = (uid: string, current: number) => {
    const v = prompt(t.host.newScore(nameOf(uid)), String(current));
    if (v !== null && v.trim() !== '' && Number.isFinite(+v)) run(hostSetScore(code, uid, Math.round(+v)));
  };
  const kick = (uid: string, name: string) => {
    if (confirm(t.host.kickConfirm(name))) run(hostKick(code, uid));
  };
  const endGame = () => {
    if (confirm(t.host.endConfirm)) run(hostSetState(code, { phase: 'finished' }));
  };
  const closeRoom = async () => {
    if (!confirm(t.host.closeConfirm)) return;
    await run(hostDeleteRoom(code));
    navigate('/host/play');
  };

  const joinUrl = `${window.location.origin}/#/join/${code}`;
  const round = room.round ?? 0;
  const roundCount = room.roundCount ?? 1;
  const hasNextRound = round + 1 < roundCount;
  const hasFinal = Boolean(room.hasFinal && secrets.final);
  const inFinal = state.phase === 'finalBets' || state.phase === 'finalQuestion' || state.phase === 'finalReveal';
  const remaining = (room.values ?? VALUES).length * room.board.length -
    Object.keys(room.used ?? {}).length -
    room.board.reduce((n, c) => n + (c.available ?? []).filter((a) => !a).length, 0);

  let main: React.ReactNode;
  if (state.phase === 'lobby') {
    main = (
      <Lobby
        code={code}
        joinUrl={joinUrl}
        roundCount={roundCount}
        hasFinal={hasFinal}
        canStart={Object.keys(players).length > 0}
        onStart={() => run(hostSetState(code, { phase: 'board' }))}
      />
    );
  } else if (state.phase === 'board') {
    main = (
      <div className="stack">
        <Board room={room} onPick={(c, q, v) => run(hostOpenQuestion(code, room, secrets, c, q, v))} />
        <div className="row between wrap">
          <span className="muted">{t.host.remaining(remaining)}</span>
          <div className="row wrap">
            {hasNextRound ? (
              <button
                className={`btn ${remaining === 0 ? 'primary big' : ''}`}
                onClick={() =>
                  (remaining === 0 || confirm(t.host.nextConfirm(remaining, t.common.round(round + 2)))) &&
                  run(hostStartNextRound(code, room))
                }
              >
                {t.host.startRound(round + 2)}
              </button>
            ) : hasFinal ? (
              <button
                className={`btn ${remaining === 0 ? 'primary big' : ''}`}
                onClick={() =>
                  (remaining === 0 || confirm(t.host.nextConfirm(remaining, t.common.final))) &&
                  run(hostStartFinal(code, secrets))
                }
              >
                {t.host.startFinal}
              </button>
            ) : (
              <button className={`btn ${remaining === 0 ? 'primary big' : ''}`} onClick={endGame}>
                {t.host.endGame}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  } else if (state.phase === 'finished') {
    main = <FinalStandings room={room} />;
  } else if (inFinal) {
    main = <HostFinal code={code} room={room} secrets={secrets} isPanel={isPanel} run={run} />;
  } else {
    // question / buzzing / answering / reveal
    const cat = state.cat ?? 0;
    const hostQ = secretCategories(secrets, round)[cat]?.questions[state.q ?? 0];
    const hostAnswer = hostQ?.answer;
    main = (
      <div className="card stack question-card">
        <div className="q-meta">
          <span className="q-cat">{room.board[cat]?.name}</span>
          <span className="q-points tile">{state.value}</span>
        </div>
        {/* On the answer screen the question is hidden to leave room for the answer and its picture/video. */}
        {state.phase !== 'reveal' && state.text && <div className="q-text">{state.text}</div>}
        {!(state.phase === 'reveal' && state.answerMedia) && <MediaView media={state.media} small={isPanel} />}
        {isPanel && state.phase !== 'reveal' && (
          <div className="host-answer">
            <div className="muted small">{t.host.answerPanelOnly}</div>
            <div className="panel-answer">{hostAnswer || (hostQ?.aMedia ? '' : '—')}</div>
            <HostAnswerMedia media={hostQ?.aMedia} ownerUid={secrets.hostUid} setId={secrets.setId} />
          </div>
        )}

        {state.phase === 'reveal' && (
          <>
            {state.answer && <div className="reveal-answer">{state.answer}</div>}
            <MediaView media={state.answerMedia} small={isPanel} />
            {state.resultUid && <p className="result-line">{t.common.gets(nameOf(state.resultUid), state.value)}</p>}
          </>
        )}

        {/* Timer and buttons stick to the bottom of the window, so a long question or answer never hides them. */}
        <div className="host-controls">
          {state.phase === 'question' && (
            <div className="row wrap center">
              <button className="btn primary big" onClick={() => run(hostStartTimer(code, room))}>
                {t.host.openBuzzers}
              </button>
              <button className="btn" onClick={() => run(hostReveal(code, room, secrets))}>{t.host.showAnswer}</button>
            </div>
          )}

          {state.phase === 'buzzing' && state.timerPending && (
            <>
              <p className="center-text muted">{t.host.canBuzzNow}</p>
              <div className="row wrap center">
                <button className="btn primary big" onClick={() => run(hostStartTimer(code, room))}>
                  {t.host.startTimer}
                </button>
                <button className="btn" onClick={() => run(hostReveal(code, room, secrets))}>{t.host.showAnswer}</button>
              </div>
            </>
          )}

          {state.phase === 'buzzing' && !state.timerPending && (
            <>
              <TimerBar deadline={state.deadline} totalSeconds={room.settings.buzzSeconds} label={t.timer.buzz} />
              <p className="center-text muted">{t.host.waitingBuzz}</p>
              <div className="row center">
                <button className="btn" onClick={() => run(hostReveal(code, room, secrets))}>{t.host.nobodyKnows}</button>
              </div>
            </>
          )}

          {state.phase === 'answering' && (
            <>
              <div className="answering-name">
                {state.answeringUid && (
                  <Avatar avatar={avatarOf(state.answeringUid, players[state.answeringUid]?.avatar)} size="1.6em" />
                )}
                <span className="answering-text" title={t.host.answering(nameOf(state.answeringUid))}>{nameOf(state.answeringUid)}</span>
              </div>
              <AnswerTimer room={room} />
              <div className="row center wrap">
                <button className="btn correct big" onClick={() => run(hostMarkCorrect(code, room, secrets))}>
                  {t.host.correct(state.value)}
                </button>
                <button className="btn wrong big" onClick={() => run(hostMarkWrong(code, room, secrets))}>
                  {t.host.wrong(state.value)}
                </button>
              </div>
            </>
          )}

          {state.phase === 'reveal' && (
            <>
              {state.timeUp && <p className="center-text muted">{t.host.timeUp}</p>}
              <div className="row center">
                <button className="btn primary big" onClick={() => run(hostSetState(code, { phase: 'board' }))}>
                  {t.host.toBoard}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`game-layout ${isPanel ? 'panel' : 'screen'}`}>
      <section className="game-main">
        <div className="game-head">
          <h2>{isPanel ? t.host.panelTitle : room.title}</h2>
          <div className="row">
            {inFinal ? (
              <span className="round-chip">{t.common.final}</span>
            ) : (
              roundCount > 1 && state.phase !== 'lobby' && state.phase !== 'finished' && (
                <span className="round-chip">{t.common.round(round + 1)}</span>
              )
            )}
            <span className="code-chip">{t.common.room} <strong>{code}</strong></span>
          </div>
        </div>
        {main}
      </section>
      <aside className="game-side card">
        <h3>{t.host.players} <span className="muted small">{Object.keys(players).length}</span></h3>
        <Scoreboard room={room} onEditScore={editScore} onKick={state.phase === 'lobby' ? kick : undefined} />
        <p className="muted small">{t.host.editHint}</p>
        {/* Kept off the shared screen during the game: set up the remote in the lobby. */}
        {!isPanel && state.phase === 'lobby' && (
          <>
            <hr />
            <RemoteLauncher code={code} secrets={secrets} />
          </>
        )}
        {!isPanel && (state.phase === 'lobby' || state.phase === 'finished') && (
          <>
            <hr />
            <button className="btn danger small" onClick={closeRoom}>{t.host.closeRoom}</button>
          </>
        )}
      </aside>
    </div>
  );
}

/** Opens the host control panel (with answers) in a separate window or on the host's phone. */
function RemoteLauncher({ code, secrets }: { code: string; secrets: RoomSecrets }) {
  const t = useT();
  const [qr, setQr] = useState<{ img: string; link: string } | null>(null);

  const openWindow = () =>
    window.open(`#/host/panel/${code}`, `svoya-panel-${code}`, 'popup,width=520,height=900');

  const showQr = async () => {
    if (qr) return setQr(null);
    const pairCode = await ensurePairCode(code, secrets);
    const link = `${window.location.origin}/#/host/panel/${code}?k=${pairCode}`;
    setQr({ img: await QRCode.toDataURL(link, { width: 240, margin: 1 }), link });
  };

  return (
    <div className="stack remote">
      <h3>{t.host.remoteTitle}</h3>
      <p className="muted small">{t.host.remoteHint}</p>
      <button className="btn small" onClick={openWindow}>{t.host.remoteWindow}</button>
      <button className="btn small" onClick={showQr}>{qr ? t.host.hideQr : t.host.remotePhone}</button>
      {qr && (
        <div className="qr-box">
          <p className="warn small">{t.host.qrWarn}</p>
          <img src={qr.img} alt="QR" />
          <p className="muted small">{t.host.scanPhone}</p>
          <button className="btn small" onClick={() => navigator.clipboard?.writeText(qr.link)}>{t.host.copyLink}</button>
        </div>
      )}
    </div>
  );
}

/** Small preview of the answer's photo/video, only in the host control panel. */
function HostAnswerMedia({ media, ownerUid, setId }: { media?: Media; ownerUid: string; setId?: string }) {
  const shown = useShownMedia(media, ownerUid, setId ?? '');
  return media ? <MediaView media={shown} small /> : null;
}

function AnswerTimer({ room }: { room: Room }) {
  const t = useT();
  const now = useServerNow(true, 250);
  const over = room.state.deadline !== undefined && now > room.state.deadline;
  return (
    <>
      <TimerBar deadline={room.state.deadline} totalSeconds={room.settings.answerSeconds} label={t.timer.answer} />
      {over && <p className="center-text time-up">{t.host.answerTimeUp}</p>}
    </>
  );
}

export function FinalStandings({ room }: { room: Room }) {
  const t = useT();
  const players = Object.entries(room.players ?? {}).sort((a, b) => b[1].score - a[1].score);
  // Scores count up from zero; the confetti goes off as they land.
  const [celebrate, setCelebrate] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setCelebrate(true), 1300);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="card stack center-text final-card">
      <h2>{t.host.results}</h2>
      <ol className="final">
        {players.map(([uid, p], i) => (
          <li key={uid} className={i === 0 ? 'winner' : ''}>
            <Avatar avatar={avatarOf(uid, p.avatar)} size={i === 0 ? 48 : 34} />
            <span>{p.name}</span>
            <strong>
              <AnimatedScore value={p.score} from={0} duration={1300} delta={false} />
            </strong>
          </li>
        ))}
      </ol>
      {celebrate && players.length > 0 && <Confetti />}
    </div>
  );
}

/** Waiting room on the shared screen: the room code as lit tiles and a QR code players can scan to join. */
function Lobby({ code, joinUrl, roundCount, hasFinal, canStart, onStart }: {
  code: string;
  joinUrl: string;
  roundCount: number;
  hasFinal: boolean;
  canStart: boolean;
  onStart: () => void;
}) {
  const t = useT();
  const [qr, setQr] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(joinUrl, { width: 440, margin: 0, color: { dark: '#170f33', light: '#ffffff' } })
      .then((img) => alive && setQr(img))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [joinUrl]);

  return (
    <div className="card lobby">
      <div className="lobby-code">
        <p className="muted">{t.host.lobbyCode(roundCount, hasFinal)}</p>
        <div className="room-code" role="img" aria-label={t.host.lobbyCodeAria(code.split('').join(' '))}>
          {code.split('').map((ch, i) => (
            <span key={i} className="code-tile" style={{ '--i': i } as React.CSSProperties}>{ch}</span>
          ))}
        </div>
        <p className="lobby-how">{t.host.lobbyHow(window.location.host)}</p>
        <div className="lobby-link">
          <a href={joinUrl} target="_blank" rel="noreferrer">{joinUrl}</a>
          <button className="btn small" onClick={() => navigator.clipboard?.writeText(joinUrl)}>{t.common.copy}</button>
        </div>
      </div>
      {qr && (
        <figure className="join-qr">
          <img src={qr} alt={t.host.qrAlt} />
          <figcaption>{t.host.qrCaption}</figcaption>
        </figure>
      )}
      <div className="lobby-start">
        <button className="btn primary big" disabled={!canStart} onClick={onStart}>{t.host.start}</button>
      </div>
      {!canStart && <p className="lobby-hint muted small">{t.host.startHint}</p>}
    </div>
  );
}

/**
 * The host's browser acts as the referee: it accepts the first buzz and
 * closes the buzzers when the buzz timer runs out.
 */
function useHostReferee(code: string, room: Room | null, secrets: RoomSecrets | null, enabled: boolean) {
  const handled = useRef<string>('');
  const roomRef = useRef(room);
  roomRef.current = room;

  // First buzz during "buzzing" → that player answers.
  useEffect(() => {
    if (!enabled || !room || !secrets || room.hostUid !== auth.currentUser?.uid) return;
    const { phase } = room.state;
    if (room.buzz && phase === 'buzzing') {
      const key = `buzz:${room.buzz.uid}:${room.buzz.at}`;
      if (handled.current === key) return;
      handled.current = key;
      hostAcceptBuzz(code, room, room.buzz.uid);
    } else if (room.buzz && phase !== 'answering') {
      hostClearBuzz(code); // leftover from an earlier question
    }
  }, [code, room, secrets, enabled]);

  // Buzz timer ran out with nobody pressing → reveal the answer.
  useEffect(() => {
    if (!secrets || !enabled) return;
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
  }, [code, secrets, enabled]);
}
