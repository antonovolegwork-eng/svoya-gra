import { useEffect, useState } from 'react';

/** Tiny hash router: URLs look like  https://site/#/play/ABCD  (works on Vercel with no extra config). */
export function useRoute(): string[] {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
}

/** Reads ?key=value from the part after the # (e.g. #/host/play?set=abc). */
export function hashParam(key: string): string | null {
  const query = window.location.hash.split('?')[1] ?? '';
  return new URLSearchParams(query).get(key);
}

export function navigate(path: string) {
  window.location.hash = path;
}
