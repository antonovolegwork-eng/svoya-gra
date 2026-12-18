import { useLayoutEffect, useRef } from 'react';
import { useT } from '../lib/i18n';
import { prefersReducedMotion } from '../lib/motion';
import type { Room } from '../types';
import { AnimatedScore } from './AnimatedScore';
import { Avatar, avatarOf } from './Avatar';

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

  // When the order changes (someone overtakes), rows slide to their new place instead of jumping.
  const rows = useRef(new Map<string, HTMLLIElement>());
  const lastTop = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const animate = !prefersReducedMotion();
    rows.current.forEach((el, uid) => {
      const top = el.offsetTop;
      const before = lastTop.current.get(uid);
      if (animate && before !== undefined && before !== top) {
        el.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], {
          duration: 450,
          easing: 'cubic-bezier(.2, .7, .2, 1)',
        });
      }
      lastTop.current.set(uid, top);
    });
  });

  if (players.length === 0) return <p className="muted">{t.scores.none}</p>;
  return (
    <ul className="scores">
      {players.map(([uid, p]) => (
        <li
          key={uid}
          ref={(el) => {
            if (el) rows.current.set(uid, el);
            else rows.current.delete(uid);
          }}
          className={[
            uid === answeringUid ? 'answering' : '',
            lockedOut?.[uid] ? 'locked' : '',
            uid === meUid ? 'me' : '',
            p.online === false ? 'offline' : '',
          ].join(' ')}
        >
          <span className="avatar-wrap">
            <Avatar avatar={avatarOf(uid, p.avatar)} size={30} />
            <span
              className={`dot ${p.online === false ? 'off' : 'on'}`}
              title={p.online === false ? t.scores.offline : t.scores.online}
            />
          </span>
          <span className="name">{p.name}{uid === meUid ? t.scores.you : ''}</span>
          <AnimatedScore
            value={p.score}
            className={`score ${p.score < 0 ? 'neg' : ''} ${onEditScore ? 'editable' : ''}`}
            onClick={onEditScore ? () => onEditScore(uid, p.score) : undefined}
            title={onEditScore ? t.scores.editScore : undefined}
          />
          {onKick && (
            <button className="icon-btn" title={t.scores.kick} aria-label={`${t.scores.kick}: ${p.name}`} onClick={() => onKick(uid, p.name)}>✕</button>
          )}
        </li>
      ))}
    </ul>
  );
}
