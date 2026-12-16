import { cellKey } from '../lib/room';
import { VALUES, type Room } from '../types';

interface Props {
  room: Room;
  onPick?: (cat: number, q: number, value: number) => void; // only the host can pick
}

export function Board({ room, onPick }: Props) {
  return (
    <div className="board" style={{ gridTemplateColumns: `repeat(${room.board.length}, 1fr)` }}>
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
