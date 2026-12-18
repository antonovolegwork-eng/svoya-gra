import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { auth, isConfigured } from './firebase';
import { hashParam, navigate, useRoute } from './lib/router';
import { HostGame } from './pages/host/HostGame';
import { PlaySetup } from './pages/host/PlaySetup';
import { SetEditor } from './pages/host/SetEditor';
import { SetList } from './pages/host/SetList';
import { Join } from './pages/player/Join';
import { PlayerGame } from './pages/player/PlayerGame';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const route = useRoute();

  useEffect(() => {
    if (!isConfigured) return;
    return onAuthStateChanged(auth, (u) => {
      if (u) setUser(u);
      else
        signInAnonymously(auth).catch((e: { code?: string; message: string }) => {
          setAuthError(
            e.code === 'auth/admin-restricted-operation' || e.code === 'auth/operation-not-allowed'
              ? 'Анонімний вхід вимкнено. Увімкніть його у Firebase: Authentication → Sign-in method → Anonymous.'
              : `Не вдалося увійти: ${e.message}`,
          );
        });
    });
  }, []);

  if (!isConfigured) return <MissingConfig />;
  if (authError) return <div className="page center"><div className="card error">{authError}</div></div>;
  if (!user) return <div className="page center"><p className="muted">Підключення…</p></div>;

  const [section, a, b] = route;
  let page: React.ReactNode;
  if (section === 'host' && a === 'sets' && b) page = <SetEditor id={b} />;
  else if (section === 'host' && a === 'play') page = <PlaySetup />;
  else if (section === 'host' && a === 'room' && b) page = <HostGame code={b.toUpperCase()} />;
  else if (section === 'host' && a === 'panel' && b)
    page = <HostGame code={b.toUpperCase()} mode="panel" pairKey={hashParam('k')} />;
  else if (section === 'host') page = <SetList />;
  else if (section === 'join') page = <Join initialCode={a} />;
  else if (section === 'play' && a) page = <PlayerGame code={a.toUpperCase()} uid={user.uid} />;
  else page = <Home />;

  return (
    <>
      <header className="topbar">
        <a className="logo" href="#/"><span className="logo-mark" aria-hidden="true" />Своя гра</a>
        {section === 'host' && (
          <nav>
            <a className={!['play', 'room', 'panel'].includes(a) ? 'active' : ''} href="#/host">Створення</a>
            <a className={['play', 'room', 'panel'].includes(a) ? 'active' : ''} href="#/host/play">Гра</a>
          </nav>
        )}
      </header>
      <main className="page">{page}</main>
    </>
  );
}

function Home() {
  return (
    <div className="home">
      <h1 className="title">Своя гра</h1>
      <p className="home-lede">Вікторина для компанії: ведучий показує табло на великому екрані, гравці тиснуть кнопку на телефонах.</p>
      <div className="home-tiles" aria-hidden="true">
        {[200, 400, 600, 800, 1000].map((v, i) => (
          <span key={v} className="tile" style={{ '--i': i } as React.CSSProperties}>{v}</span>
        ))}
      </div>
      <div className="home-choices">
        <button className="choice" onClick={() => navigate('/host')}>
          <span className="choice-icon board-icon" aria-hidden="true">
            {Array.from({ length: 9 }, (_, i) => <i key={i} />)}
          </span>
          <span className="choice-title">Я ведучий</span>
          <span className="choice-text">Створюйте питання та проводьте гру</span>
        </button>
        <button className="choice" onClick={() => navigate('/join')}>
          <span className="choice-icon buzzer-icon" aria-hidden="true" />
          <span className="choice-title">Я гравець</span>
          <span className="choice-text">Введіть код кімнати та тисніть кнопку</span>
        </button>
      </div>
    </div>
  );
}

function MissingConfig() {
  return (
    <div className="page center">
      <div className="card" style={{ maxWidth: 560 }}>
        <h2>Firebase ще не налаштовано</h2>
        <p>
          Додаток не знайшов налаштувань Firebase. Локально створіть файл <code>.env.local</code> (див.{' '}
          <code>.env.example</code>), а на Vercel додайте змінні <code>VITE_FIREBASE_…</code> у Settings → Environment
          Variables і зробіть Redeploy.
        </p>
        <p className="muted">Firebase settings are missing. See README.md, steps 1–4.</p>
      </div>
    </div>
  );
}
