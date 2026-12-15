import { onValue, ref } from 'firebase/database';
import { useEffect, useState } from 'react';
import { db } from '../firebase';

/** Live value of a database path. `undefined` while loading, `null` if it doesn't exist. */
export function useDbValue<T>(path: string | null): { value: T | null | undefined; error: Error | null } {
  const [value, setValue] = useState<T | null | undefined>(undefined);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    setValue(undefined);
    setError(null);
    if (!path) return;
    return onValue(
      ref(db, path),
      (snap) => setValue(snap.exists() ? (snap.val() as T) : null),
      (err) => setError(err),
    );
  }, [path]);
  return { value, error };
}

let serverOffset = 0;
let offsetSubscribed = false;

/** Milliseconds to add to Date.now() to get the Firebase server's clock. */
export function serverNow(): number {
  if (!offsetSubscribed) {
    offsetSubscribed = true;
    onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
      serverOffset = Number(snap.val()) || 0;
    });
  }
  return Date.now() + serverOffset;
}

/** Re-renders every `intervalMs` and returns the current server time. */
export function useServerNow(active: boolean, intervalMs = 100): number {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs]);
  return now;
}
