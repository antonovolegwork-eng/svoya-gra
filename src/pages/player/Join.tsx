import { useState } from 'react';
import { AVATARS, Avatar, isAvatarId } from '../../components/Avatar';
import { useLang, useT } from '../../lib/i18n';
import { JoinError, joinRoom } from '../../lib/room';
import { navigate } from '../../lib/router';

export function Join({ initialCode }: { initialCode?: string }) {
  const t = useT();
  const lang = useLang();
  const saved = JSON.parse(localStorage.getItem('svoya-gra:player') ?? '{}') as { code?: string; name?: string; avatar?: string };
  const [code, setCode] = useState((initialCode ?? saved.code ?? '').toUpperCase());
  const [name, setName] = useState(saved.name ?? '');
  // Last time's avatar, or a random one so there's always a choice made.
  const [avatar, setAvatar] = useState(() =>
    isAvatarId(saved.avatar) ? saved.avatar : AVATARS[Math.floor(Math.random() * AVATARS.length)].id,
  );
  const picked = AVATARS.find((a) => a.id === avatar)!;
  // The error is kept as data, so it follows the interface language.
  const [error, setError] = useState<{ reason: 'missing' | 'roomNotFound' | 'ownRoom' } | { reason: 'other'; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    const n = name.trim().slice(0, 20);
    if (!c || !n) return setError({ reason: 'missing' });
    setBusy(true);
    setError(null);
    try {
      await joinRoom(c, n, avatar);
      navigate(`/play/${c}`);
    } catch (err) {
      setError(err instanceof JoinError ? { reason: err.reason } : { reason: 'other', message: (err as Error).message });
      setBusy(false);
    }
  };

  return (
    <form className="card stack narrow join" onSubmit={submit}>
      <h2>{t.join.title}</h2>
      <label className="field">
        <span>{t.join.code}</span>
        <input
          className="code-input"
          value={code}
          maxLength={6}
          autoCapitalize="characters"
          autoComplete="off"
          placeholder="ABCD"
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
        />
      </label>
      <label className="field">
        <span>{t.join.name}</span>
        <input value={name} maxLength={20} placeholder={t.join.namePlaceholder} onChange={(e) => setName(e.target.value)} />
      </label>
      <fieldset className="avatar-picker">
        <legend>
          {t.join.avatar}: <strong>{picked[lang]}</strong>
        </legend>
        <div className="avatar-grid">
          {AVATARS.map((a) => (
            <label key={a.id} className={`avatar-option ${avatar === a.id ? 'selected' : ''}`} title={a[lang]}>
              <input
                type="radio"
                name="avatar"
                value={a.id}
                checked={avatar === a.id}
                onChange={() => setAvatar(a.id)}
              />
              <Avatar avatar={a} size="100%" label />
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <div className="error-text" role="alert">
          {error.reason === 'other'
            ? t.join.failed(error.message)
            : error.reason === 'missing'
              ? t.join.missing
              : t.join[error.reason]}
        </div>
      )}
      <button className="btn primary big" disabled={busy}>{busy ? t.join.joining : t.join.enter}</button>
    </form>
  );
}
