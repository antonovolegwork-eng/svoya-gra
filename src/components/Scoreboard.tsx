import { useT } from '../lib/i18n';
import type { Room } from '../types';

interface Props {
  room: Room;
  meUid?: string;
  onEditScore?: (uid: string, current: number) => void;
  onKick?: (uid: string, name: string) => void;
}

export function Scoreboard({ room, meUid, onEditScore, onKick }: Props) {
  const t = useT();
  const players = Object.entries(room.players ?? {}).sort((a, b) => b[1].score - a[1].score);
  const { answeringUid, lockedOut } = room.state;
  if (players.length === 0) return <p className="muted">{t.scores.none}</p>;
  return (
    <ul className="scores">
      {players.map(([uid, p]) => (
        <li
          key={uid}
          className={[
            uid === answeringUid ? 'answering' : '',
            lockedOut?.[uid] ? 'locked' : '',
            uid === meUid ? 'me' : '',
            p.online === false ? 'offline' : '',
          ].join(' ')}
        >
          <span className={`dot ${p.online === false ? 'off' : 'on'}`} title={p.online === false ? t.scores.offline : t.scores.online} />
          <span className="name">{p.name}{uid === meUid ? t.scores.you : ''}</span>
          <span
            className={`score ${p.score < 0 ? 'neg' : ''} ${onEditScore ? 'editable' : ''}`}
            onClick={() => onEditScore?.(uid, p.score)}
            title={onEditScore ? t.scores.editScore : undefined}
          >
            {p.score}
          </span>
          {onKick && (
            <button className="icon-btn" title={t.scores.kick} aria-label={`${t.scores.kick}: ${p.name}`} onClick={() => onKick(uid, p.name)}>✕</button>
          )}
        </li>
      ))}
    </ul>
  );
}
