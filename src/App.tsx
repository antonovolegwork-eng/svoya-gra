import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { auth, isConfigured } from './firebase';
import { LANGS, setLang, useLang, useT } from './lib/i18n';
import { hashParam, navigate, useRoute } from './lib/router';
import { HostGame } from './pages/host/HostGame';
import { PlaySetup } from './pages/host/PlaySetup';
import { SetEditor } from './pages/host/SetEditor';
import { SetList } from './pages/host/SetList';
import { Join } from './pages/player/Join';
import { PlayerGame } from './pages/player/PlayerGame';

/** Why anonymous sign-in failed: kept as data so the message follows the interface language. */
type AuthError = { disabled: true } | { disabled: false; message: string };

export function App() {
  const t = useT();
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<AuthError | null>(null);
  const route = useRoute();

  useEffect(() => {
    if (!isConfigured) return;
    return onAuthStateChanged(auth, (u) => {
      // After signing out of Google there is a moment with nobody signed in: show "Connecting…"
      // until the fresh anonymous account is ready, so no page reads a missing uid.
      setUser(u);
      if (!u)
        signInAnonymously(auth).catch((e: { code?: string; message: string }) => {
          setAuthError(
            e.code === 'auth/admin-restricted-operation' || e.code === 'auth/operation-not-allowed'
              ? { disabled: true }
              : { disabled: false, message: e.message },
          );
        });
    });
  }, []);

  if (!isConfigured) return <MissingConfig />;
  if (authError)
    return (
      <div className="page center">
        <div className="card error">{authError.disabled ? t.app.authDisabled : t.app.authFailed(authError.message)}</div>
      </div>
    );
  if (!user) return <div className="page center"><p className="muted">{t.app.connecting}</p></div>;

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
      <header className={`topbar ${section === 'host' ? 'has-nav' : ''}`}>
        <a className="logo" href="#/"><span className="logo-mark" aria-hidden="true" /><span className="logo-text">{t.app.brand}</span></a>
        {section === 'host' && (
          <nav>
            <a className={!['play', 'room', 'panel'].includes(a) ? 'active' : ''} href="#/host">{t.app.navCreate}</a>
            <a className={['play', 'room', 'panel'].includes(a) ? 'active' : ''} href="#/host/play">{t.app.navPlay}</a>
          </nav>
        )}
        <LangSwitch />
      </header>
      <main className="page">{page}</main>
    </>
  );
}

/** Укр / Eng toggle. Each browser keeps its own choice. */
function LangSwitch() {
  const t = useT();
  const lang = useLang();
  return (
    <div className="lang-switch" role="group" aria-label={t.app.langLabel}>
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id}
          title={l.name}
          aria-label={l.name}
          aria-pressed={lang === l.id}
          className={lang === l.id ? 'active' : ''}
          onClick={() => setLang(l.id)}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}

function Home() {
  const t = useT();
  return (
    <div className="home">
      <h1 className="title">{t.app.brand}</h1>
      <p className="home-lede">{t.home.lede}</p>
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
          <span className="choice-title">{t.home.hostTitle}</span>
          <span className="choice-text">{t.home.hostText}</span>
        </button>
        <button className="choice" onClick={() => navigate('/join')}>
          <span className="choice-icon buzzer-icon" aria-hidden="true" />
          <span className="choice-title">{t.home.playerTitle}</span>
          <span className="choice-text">{t.home.playerText}</span>
        </button>
      </div>
    </div>
  );
}

function MissingConfig() {
  const t = useT();
  return (
    <div className="page center">
      <div className="card stack" style={{ maxWidth: 560 }}>
        <div className="row between">
          <h2>{t.app.missingConfigTitle}</h2>
          <LangSwitch />
        </div>
        <p>{t.app.missingConfigBody}</p>
        <p className="muted">{t.app.missingConfigHint}</p>
      </div>
    </div>
  );
}
