import { useServerNow } from '../hooks/useDb';
import { useT } from '../lib/i18n';

interface Props {
  deadline?: number;
  totalSeconds: number;
  label: string;
}

export function TimerBar({ deadline, totalSeconds, label }: Props) {
  const t = useT();
  const now = useServerNow(Boolean(deadline));
  if (!deadline) return null;
  const left = Math.max(0, deadline - now);
  const pct = Math.min(100, (left / (totalSeconds * 1000)) * 100);
  return (
    <div className="timer">
      <div className="timer-label">
        {label}: <strong>{Math.ceil(left / 1000)}</strong> {t.common.seconds}
      </div>
      <div className="timer-track">
        <div className={`timer-fill ${pct < 30 ? 'low' : ''}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
