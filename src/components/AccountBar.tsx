import { useState } from 'react';
import { isSignedIn, signInWithGoogle, signOutHost, useAccount } from '../lib/account';
import { useT } from '../lib/i18n';

/** On the host's sets screen: "Sign in with Google" to keep sets on an account, or who is signed in. */
export function AccountBar() {
  const t = useT();
  const user = useAccount();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ error: boolean; text: string } | null>(null);

  const signIn = async () => {
    setBusy(true);
    setNote(null);
    const r = await signInWithGoogle();
    setBusy(false);
    if (r.ok) {
      if (r.copied > 0) setNote({ error: false, text: t.account.copied(r.copied) });
    } else if (!r.cancelled) {
      const e = r.error;
      setNote({
        error: true,
        text:
          e === 'disabled' ? t.account.disabled
          : e === 'domain' ? t.account.domain(location.hostname)
          : e === 'popup' ? t.account.popupBlocked
          : t.account.failed(e.message),
      });
    }
  };

  const signOut = async () => {
    if (!confirm(t.account.signOutConfirm)) return;
    setNote(null);
    await signOutHost();
  };

  if (isSignedIn(user)) {
    const who = user!.displayName || user!.email || '';
    return (
      <div className="card account-bar signed-in">
        <div className="row wrap between">
          <div className="row account-who">
            {user!.photoURL && <img className="account-photo" src={user!.photoURL} alt="" referrerPolicy="no-referrer" />}
            <span>
              {t.account.signedInAs} <strong>{who}</strong>
              {user!.displayName && user!.email && <span className="muted"> · {user!.email}</span>}
            </span>
          </div>
          <button className="btn" onClick={signOut}>{t.account.signOut}</button>
        </div>
        {note && <p className={note.error ? 'error-text small' : 'muted small'}>{note.text}</p>}
      </div>
    );
  }

  return (
    <div className="card account-bar">
      <div className="row wrap between">
        <p className="account-lede">{t.account.lede}</p>
        <button className="btn google" disabled={busy || !user} onClick={signIn}>
          <span className="google-g" aria-hidden="true">G</span>
          {busy ? t.account.signingIn : t.account.signIn}
        </button>
      </div>
      {note && <p className={note.error ? 'error-text small' : 'muted small'}>{note.text}</p>}
    </div>
  );
}
