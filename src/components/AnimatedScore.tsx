import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion';

interface Props {
  value: number;
  /** Count up from this number when first shown (e.g. 0 on the results screen). */
  from?: number;
  duration?: number;
  /** Show a floating "+600" / "−600" when the score changes. */
  delta?: boolean;
  className?: string;
  title?: string;
  onClick?: () => void;
}

/** A score that counts to its new value, with a short "+600" badge showing what changed. */
export function AnimatedScore({ value, from, duration = 700, delta = true, className = '', title, onClick }: Props) {
  const [shown, setShown] = useState(from ?? value);
  const shownRef = useRef(shown);
  const target = useRef(from ?? value);
  const [change, setChange] = useState<{ amount: number; key: number } | null>(null);

  useEffect(() => {
    const previousTarget = target.current;
    target.current = value;
    if (delta && previousTarget !== value) setChange({ amount: value - previousTarget, key: Date.now() });

    const start = shownRef.current;
    if (start === value) return;
    const show = (n: number) => {
      shownRef.current = n;
      setShown(n);
    };
    if (prefersReducedMotion()) return show(value);

    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      show(Math.round(start + (value - start) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, delta]);

  // Clear the badge on a timer, so it also goes away when animations are switched off.
  useEffect(() => {
    if (!change) return;
    const id = setTimeout(() => setChange(null), 1400);
    return () => clearTimeout(id);
  }, [change]);

  const trend = change ? (change.amount > 0 ? 'rising' : 'falling') : '';
  return (
    <span className="score-wrap">
      <span className={`${className} ${trend}`} title={title} onClick={onClick}>{shown}</span>
      {change && (
        <span key={change.key} className={`score-delta ${change.amount > 0 ? 'up' : 'down'}`} aria-hidden="true">
          {change.amount > 0 ? '+' : '−'}{Math.abs(change.amount)}
        </span>
      )}
    </span>
  );
}
