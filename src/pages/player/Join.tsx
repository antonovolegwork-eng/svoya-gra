import { useState } from 'react';
import { JoinError, joinRoom } from '../../lib/room';
import { navigate } from '../../lib/router';

export function Join({ initialCode }: { initialCode?: string }) {
  const saved = JSON.parse(localStorage.getItem('svoya-gra:player') ?? '{}') as { code?: string; name?: string };
  const [code, setCode] = useState((initialCode ?? saved.code ?? '').toUpperCase());
  const [name, setName] = useState(saved.name ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    const n = name.trim().slice(0, 20);
    if (!c || !n) return setError('Введіть код кімнати та своє ім’я');
    setBusy(true);
    setError('');
    try {
      await joinRoom(c, n);
      navigate(`/play/${c}`);
    } catch (err) {
      setError(err instanceof JoinError ? err.message : `Не вдалося під’єднатися: ${(err as Error).message}`);
      setBusy(false);
    }
  };

  return (
    <form className="card stack narrow join" onSubmit={submit}>
      <h2>Приєднатися до гри</h2>
      <label className="field">
        <span>Код кімнати</span>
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
        <span>Ваше ім’я</span>
        <input value={name} maxLength={20} placeholder="Наприклад, Оля" onChange={(e) => setName(e.target.value)} />
      </label>
      {error && <div className="error-text">{error}</div>}
      <button className="btn primary big" disabled={busy}>{busy ? 'Під’єднання…' : 'Увійти'}</button>
    </form>
  );
}
