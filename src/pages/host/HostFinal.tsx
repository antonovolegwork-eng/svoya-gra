import { Avatar, avatarOf } from '../../components/Avatar';
import { MediaView } from '../../components/MediaView';
import { TimerBar } from '../../components/TimerBar';
import { serverNow, useDbValue } from '../../hooks/useDb';
import { useT } from '../../lib/i18n';
import {
  finalBetOf,
  hostJudgeFinal,
  hostSetState,
  hostShowFinalAnswer,
  hostShowFinalCorrect,
  hostShowFinalQuestion,
  hostStartFinalTimer,
  hostStartFinalReveal,
} from '../../lib/room';
import { FINAL_SECONDS, type FinalEntry, type Room, type RoomSecrets } from '../../types';

/** The final round on the host's screen and in the host's control panel. */
export function HostFinal({ code, room, secrets, isPanel, run }: {
  code: string;
  room: Room;
  secrets: RoomSecrets;
  isPanel: boolean;
  run: (p: Promise<unknown>) => void;
}) {
  const t = useT();
  // Everyone's bet and answer. Only the host (and the paired phone) can read these.
  const { value: entries } = useDbValue<Record<string, FinalEntry>>(`finalEntries/${code}`);
  const s = room.state;
  const players = room.players ?? {};
  const ids = Object.keys(players);
  const entryOf = (uid: string) => entries?.[uid];

  if (s.phase === 'finalBets') {
    const betCount = ids.filter((uid) => entryOf(uid)?.bet !== undefined).length;
    return (
      <div className="card stack question-card final-card-play">
        <div className="final-label">{t.host.finalBetsTitle}</div>
        <div className="q-text">{s.category}</div>
        <ul className="final-status">
          {ids.map((uid) => {
            const e = entryOf(uid);
            return (
              <li key={uid} className={e?.bet !== undefined ? 'done' : ''}>
                <Avatar avatar={avatarOf(uid, players[uid].avatar)} size={28} />
                <span>{players[uid].name}</span>
                {/* Amounts only in the private panel: the shared screen just shows who has bet. */}
                <strong>{e?.bet !== undefined ? (isPanel ? finalBetOf(e) : '✓') : '…'}</strong>
              </li>
            );
          })}
        </ul>
        {isPanel && <PanelAnswer answer={secrets.final?.answer} />}
        <div className="host-controls">
          <p className="center-text muted">{t.host.betsIn(betCount, ids.length)}</p>
          <div className="row center">
            <button
              className="btn primary big"
              onClick={() =>
                (betCount >= ids.length || confirm(t.host.notAllBetConfirm)) &&
                run(hostShowFinalQuestion(code, room, secrets))
              }
            >
              {t.host.showFinalQuestion}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (s.phase === 'finalQuestion') {
    const answerCount = ids.filter((uid) => (entryOf(uid)?.answer ?? '').trim()).length;
    return (
      <div className="card stack question-card final-card-play">
        <div className="q-meta">
          <span className="q-cat">{s.category}</span>
          <span className="q-points tile">{t.common.final}</span>
        </div>
        {s.text && <div className="q-text">{s.text}</div>}
        <MediaView media={s.media} small={isPanel} />
        {isPanel && <PanelAnswer answer={secrets.final?.answer} />}
        <div className="host-controls">
          {s.timerPending ? (
            <p className="center-text muted">{t.host.finalTimerPending}</p>
          ) : (
            <TimerBar deadline={s.deadline} totalSeconds={FINAL_SECONDS} label={t.timer.final} />
          )}
          <p className="center-text muted">{t.host.answersIn(answerCount, ids.length)}</p>
          <div className="row center wrap">
            {s.timerPending && (
              <button className="btn primary big" onClick={() => run(hostStartFinalTimer(code))}>
                {t.host.startFinalTimer}
              </button>
            )}
            <button
              className={`btn ${s.timerPending ? '' : 'primary big'}`}
              onClick={() =>
                (!s.deadline || (!s.timerPending && serverNow() > s.deadline) || confirm(t.host.revealEarlyConfirm)) &&
                run(hostStartFinalReveal(code, room))
              }
            >
              {t.host.startReveal}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // finalReveal: one player at a time, lowest score first.
  const order = (s.finalOrder ?? []).filter((uid) => players[uid]);
  const current = order.find((uid) => s.finalShown?.[uid]?.correct === undefined);
  const shown = current ? s.finalShown?.[current] : undefined;
  return (
    <div className="card stack question-card final-card-play">
      <div className="q-meta">
        <span className="q-cat">{s.category}</span>
        <span className="q-points tile">{t.common.final}</span>
      </div>
      {s.text && <div className="q-text small-q">{s.text}</div>}
      {isPanel && !s.answer && <PanelAnswer answer={secrets.final?.answer} />}
      <FinalRevealList room={room} current={current} />
      {current && (
        <div className="host-controls row center wrap">
          {!shown ? (
            <button className="btn primary big" onClick={() => run(hostShowFinalAnswer(code, current, entryOf(current)))}>
              {t.host.showAnswerOf(players[current].name)}
            </button>
          ) : (
            <>
              <button className="btn correct big" onClick={() => run(hostJudgeFinal(code, room, current, true))}>
                {t.host.finalCorrect(shown.bet)}
              </button>
              <button className="btn wrong big" onClick={() => run(hostJudgeFinal(code, room, current, false))}>
                {t.host.finalWrong(shown.bet)}
              </button>
            </>
          )}
        </div>
      )}
      {!current && (
        <>
          {s.answer !== undefined && (
            <>
              {s.answer && <div className="reveal-answer">{s.answer}</div>}
              <MediaView media={s.answerMedia} small={isPanel} />
            </>
          )}
          <div className="host-controls row center">
            {s.answer === undefined ? (
              <button className="btn primary big" onClick={() => run(hostShowFinalCorrect(code, secrets))}>
                {t.host.showCorrectAnswer}
              </button>
            ) : (
              <button className="btn primary big" onClick={() => run(hostSetState(code, { phase: 'finished' }))}>
                {t.host.toResults}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** The correct answer, shown only in the host's control panel. */
function PanelAnswer({ answer }: { answer?: string }) {
  const t = useT();
  return (
    <div className="host-answer">
      <div className="muted small">{t.host.answerPanelOnly}</div>
      <div className="panel-answer">{answer || '—'}</div>
    </div>
  );
}

/** Players' final answers and bets as the host reveals them (same view for host and players). */
export function FinalRevealList({ room, current }: { room: Room; current?: string }) {
  const t = useT();
  const s = room.state;
  const players = room.players ?? {};
  const order = (s.finalOrder ?? []).filter((uid) => players[uid]);
  return (
    <ul className="final-reveal">
      {order.map((uid) => {
        const shown = s.finalShown?.[uid];
        const verdict = shown?.correct === true ? 'right' : shown?.correct === false ? 'wrong' : '';
        return (
          <li key={uid} className={`${uid === current ? 'current' : ''} ${verdict}`}>
            <Avatar avatar={avatarOf(uid, players[uid].avatar)} size={34} />
            <span className="fr-name">{players[uid].name}</span>
            {shown ? (
              <>
                <span className="fr-answer">{shown.answer.trim() || t.player.noAnswer}</span>
                <span className="fr-bet">
                  {verdict && shown.bet > 0 ? `${verdict === 'right' ? '+' : '−'}${shown.bet}` : verdict ? '0' : t.host.bet(shown.bet)}
                </span>
              </>
            ) : (
              <span className="fr-answer muted">…</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
