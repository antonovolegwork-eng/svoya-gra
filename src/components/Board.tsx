import { useEffect, useState } from 'react';
import { useT } from '../lib/i18n';
import { cellKey } from '../lib/room';
import { VALUES, type Room } from '../types';

interface Props {
  room: Room;
  onPick?: (cat: number, q: number, value: number) => void; // only the host can pick
}

/** Boards (room + round) that already played their light-up sequence in this tab. */
const litBoards = new Set<string>();

export function Board({ room, onPick }: Props) {
  const t = useT();
  // The tiles light up once per round, not every time the host returns to the board.
  const boardKey = `${room.createdAt}:${room.round ?? 0}`;
  const [intro] = useState(() => !litBoards.has(boardKey));
  useEffect(() => {
    litBoards.add(boardKey);
  }, [boardKey]);

  return (
    <div
      className={`board ${intro ? 'intro' : ''}`}
      style={{ gridTemplateColumns: `repeat(${room.board.length}, minmax(0, 1fr))` }}
    >
      {room.board.map((c, ci) => (
        <div key={`h${ci}`} className="board-cat">{c.name}</div>
      ))}
      {(room.values ?? VALUES).map((value, qi) =>
        room.board.map((c, ci) => {
          const used = room.used?.[cellKey(ci, qi)];
          const missing = !c.available?.[qi];
          const disabled = used || missing || !onPick;
          return (
            <button
              key={`${ci}-${qi}`}
              className={`board-cell ${used ? 'used' : ''} ${missing ? 'missing' : ''}`}
              disabled={disabled}
              style={{ '--col': ci, '--row': qi } as React.CSSProperties}
              aria-label={used || missing ? `${c.name}: ${used ? t.board.played : t.board.noQuestion}` : `${c.name}, ${value}`}
              onClick={() => onPick?.(ci, qi, value)}
            >
              {used || missing ? '' : value}
            </button>
          );
        }),
      )}
    </div>
  );
}
