import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { Board } from '../../components/Board';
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
  hostOpenBuzzers,
  hostOpenQuestion,
  hostStartRound2,
  hostReveal,
  hostSetScore,
  hostSetState,
  secretCategories,
} from '../../lib/room';
import { navigate } from '../../lib/router';
import { VALUES, type Media, type Room, type RoomSecrets } from '../../types';

/**
 * mode "screen": the big screen you share with players. It never shows answers.
 * mode "panel":  the host's control panel ("пульт"), in a separate window or on the host's phone. Shows answers.
 */
export function HostGame({ code, mode = 'screen', pairKey }: { code: string; mode?: 'screen' | 'panel'; pairKey?: string | null }) {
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

  if (error) return <div className="card error">Помилка: {error.message}</div>;
  if (pairError || (secretsError && isPanel))
    return (
      <div className="card stack narrow">
        <h3>Немає доступу до пульта</h3>
        <p>Відскануйте QR-код ще раз з екрана ведучого (кнопка «📱 Пульт на телефоні»).</p>
      </div>
    );
  if (room === undefined || (ready && secrets === undefined && !secretsError)) return <p className="muted">Завантаження…</p>;
  if (room === null) return <div className="card">Кімнату {code} не знайдено. <a href="#/host/play">Нова гра</a></div>;
  if (!secrets || (!isPanel && !isHost))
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
  const round = room.round ?? 0;
  const roundCount = room.roundCount ?? 1;
  const hasNextRound = round + 1 < roundCount;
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
        canStart={Object.keys(players).length > 0}
        onStart={() => run(hostSetState(code, { phase: 'board' }))}
      />
    );
  } else if (state.phase === 'board') {
    main = (
      <div className="stack">
        <Board room={room} onPick={(c, q, v) => run(hostOpenQuestion(code, room, secrets, c, q, v))} />
        <div className="row between wrap">
          <span className="muted">Залишилось питань у раунді: {remaining}</span>
          <div className="row wrap">
            {hasNextRound ? (
              <button
                className={`btn ${remaining === 0 ? 'primary big' : ''}`}
                onClick={() =>
                  (remaining === 0 || confirm(`У раунді ще ${remaining} питань. Перейти до раунду 2?`)) &&
                  run(hostStartRound2(code, room))
                }
              >
                ▶ Раунд 2
              </button>
            ) : (
              <button className={`btn ${remaining === 0 ? 'primary big' : ''}`} onClick={endGame}>
                Завершити гру
              </button>
            )}
          </div>
        </div>
      </div>
    );
  } else if (state.phase === 'finished') {
    main = <FinalStandings room={room} />;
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
        {state.text && <div className="q-text">{state.text}</div>}
        {!(state.phase === 'reveal' && state.answerMedia) && <MediaView media={state.media} small={isPanel} />}
        {isPanel && state.phase !== 'reveal' && (
          <div className="host-answer">
            <div className="muted small">Відповідь (лише в пульті):</div>
            <div className="panel-answer">{hostAnswer || (hostQ?.aMedia ? '' : '—')}</div>
            <HostAnswerMedia media={hostQ?.aMedia} ownerUid={secrets.hostUid} setId={secrets.setId} />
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
            {state.answer && <div className="reveal-answer">{state.answer}</div>}
            <MediaView media={state.answerMedia} small={isPanel} />
            {state.resultUid && <p className="result-line">{nameOf(state.resultUid)} отримує <strong>+{state.value}</strong></p>}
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
    <div className={`game-layout ${isPanel ? 'panel' : 'screen'}`}>
      <section className="game-main">
        <div className="game-head">
          <h2>{isPanel ? '🎛 Пульт ведучого' : room.title}</h2>
          <div className="row">
            {roundCount > 1 && state.phase !== 'lobby' && state.phase !== 'finished' && (
              <span className="round-chip">Раунд {round + 1}</span>
            )}
            <span className="code-chip">Кімната: <strong>{code}</strong></span>
          </div>
        </div>
        {main}
      </section>
      <aside className="game-side card">
        <h3>Гравці <span className="muted small">{Object.keys(players).length}</span></h3>
        <Scoreboard room={room} onEditScore={editScore} onKick={state.phase === 'lobby' ? kick : undefined} />
        <p className="muted small">Натисніть на рахунок, щоб виправити його вручну.</p>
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
            <button className="btn danger small" onClick={closeRoom}>Закрити кімнату</button>
          </>
        )}
      </aside>
    </div>
  );
}

/** Opens the host control panel (with answers) in a separate window or on the host's phone. */
function RemoteLauncher({ code, secrets }: { code: string; secrets: RoomSecrets }) {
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
      <h3>🎛 Пульт ведучого</h3>
      <p className="muted small">
        Тут видно відповіді. Цей екран можна показувати гравцям: відповідей на ньому немає.
      </p>
      <button className="btn small" onClick={openWindow}>🪟 Відкрити в окремому вікні</button>
      <button className="btn small" onClick={showQr}>{qr ? 'Сховати QR-код' : '📱 Пульт на телефоні'}</button>
      {qr && (
        <div className="qr-box">
          <p className="warn small">⚠ Не показуйте цей код гравцям — він відкриває відповіді. Сховайте його перед трансляцією.</p>
          <img src={qr.img} alt="QR" />
          <p className="muted small">Відскануйте камерою телефона.</p>
          <button className="btn small" onClick={() => navigator.clipboard?.writeText(qr.link)}>Копіювати посилання</button>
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
    <div className="card stack center-text final-card">
      <h2>Підсумки</h2>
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

/** Waiting room on the shared screen: the room code as lit tiles and a QR code players can scan to join. */
function Lobby({ code, joinUrl, roundCount, canStart, onStart }: {
  code: string;
  joinUrl: string;
  roundCount: number;
  canStart: boolean;
  onStart: () => void;
}) {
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
        <p className="muted">Код кімнати{roundCount > 1 ? ', гра на 2 раунди' : ''}</p>
        <div className="room-code" role="img" aria-label={`Код кімнати ${code.split('').join(' ')}`}>
          {code.split('').map((ch, i) => (
            <span key={i} className="code-tile" style={{ '--i': i } as React.CSSProperties}>{ch}</span>
          ))}
        </div>
        <p className="lobby-how">
          Відкрийте <strong>{window.location.host}</strong> на телефоні, натисніть «Я гравець» і введіть код.
        </p>
        <div className="lobby-link">
          <a href={joinUrl} target="_blank" rel="noreferrer">{joinUrl}</a>
          <button className="btn small" onClick={() => navigator.clipboard?.writeText(joinUrl)}>Копіювати</button>
        </div>
      </div>
      {qr && (
        <figure className="join-qr">
          <img src={qr} alt="QR-код для входу в кімнату" />
          <figcaption>Або відскануйте камерою</figcaption>
        </figure>
      )}
      <div className="lobby-start">
        <button className="btn primary big" disabled={!canStart} onClick={onStart}>Почати гру</button>
      </div>
      {!canStart && <p className="lobby-hint muted small">Кнопка стане активною, щойно приєднається перший гравець.</p>}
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
