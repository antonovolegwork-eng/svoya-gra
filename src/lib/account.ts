import {
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  type OAuthCredential,
  onIdTokenChanged,
  signInWithCredential,
  signOut,
  type User,
} from 'firebase/auth';
import { get, ref, set } from 'firebase/database';
import { useSyncExternalStore } from 'react';
import { auth, db } from '../firebase';

/**
 * The host's account. Every browser starts with an invisible anonymous account.
 * "Sign in with Google" turns it into a Google account: the uid stays the same,
 * so the sets already made in this browser stay where they are (sets/{uid}, media/{uid}).
 * If that Google account was already used in another browser, we switch to it
 * and copy this browser's sets into it, so nothing made here is left behind.
 */

// --- live "who is signed in" store (also re-renders after linking, when the uid doesn't change) ---
let snapshot: { user: User | null; v: number } = { user: auth.currentUser, v: 0 };
const listeners = new Set<() => void>();
function bump() {
  snapshot = { user: auth.currentUser, v: snapshot.v + 1 };
  listeners.forEach((fn) => fn());
}
onIdTokenChanged(auth, bump);
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The signed-in user; re-renders when they sign in, link Google or sign out. */
export function useAccount(): User | null {
  return useSyncExternalStore(subscribe, () => snapshot).user;
}

/** True when the user has signed in with Google (not just the invisible anonymous account). */
export const isSignedIn = (u: User | null) => Boolean(u && !u.isAnonymous);

/** Why signing in failed, kept as a code so the message follows the interface language. */
export type SignInError = 'disabled' | 'domain' | 'popup' | { message: string };

export type SignInResult =
  | { ok: true; copied: number } // copied: how many sets were moved over from this browser
  | { ok: false; cancelled: true }
  | { ok: false; cancelled?: false; error: SignInError };

function provider() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  return p;
}

/** Opens Google's sign-in window and attaches the Google account to `user`. Replaceable in local tests. */
let linkGoogle = (user: User) => linkWithPopup(user, provider());
let testCredential: OAuthCredential | null = null;

// Local testing with the emulators only (never in the published site): the Google window needs
// Google's servers, so tests pick a fake Google account instead: window.__fakeGoogleAccount('a@b.c').
if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true') {
  (window as unknown as Record<string, unknown>).__fakeGoogleAccount = (email: string) => {
    const idToken = JSON.stringify({ sub: `fake-${email}`, email, email_verified: true, name: email.split('@')[0] });
    const credential = GoogleAuthProvider.credential(idToken);
    linkGoogle = (user) => linkWithCredential(user, credential);
    // The emulator's error doesn't carry the credential back like Google's real window does.
    testCredential = credential;
  };
}

export async function signInWithGoogle(): Promise<SignInResult> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: { message: 'Not signed in' } };
  try {
    await linkGoogle(user);
    await user.reload();
    bump();
    return { ok: true, copied: 0 };
  } catch (e) {
    const err = e as { code?: string; message: string };
    if (err.code === 'auth/credential-already-in-use' || err.code === 'auth/email-already-in-use') {
      const credential = GoogleAuthProvider.credentialFromError(e as never) ?? testCredential;
      if (!credential) return { ok: false, error: { message: err.message } };
      return switchToExistingAccount(user, credential);
    }
    return toFailure(err);
  }
}

/** This Google account already has its own data: sign in to it, bringing this browser's sets along. */
async function switchToExistingAccount(
  anon: User,
  credential: OAuthCredential,
): Promise<SignInResult> {
  // Read this browser's sets while we still can: after switching, the anonymous account is gone.
  const carry: { sets: Record<string, unknown>; media: Record<string, unknown> } = { sets: {}, media: {} };
  if (anon.isAnonymous) {
    const [setsSnap, mediaSnap] = await Promise.all([
      get(ref(db, `sets/${anon.uid}`)),
      get(ref(db, `media/${anon.uid}`)),
    ]);
    carry.sets = (setsSnap.val() as Record<string, unknown>) ?? {};
    carry.media = (mediaSnap.val() as Record<string, unknown>) ?? {};
  }
  try {
    const { user } = await signInWithCredential(auth, credential);
    const ids = Object.keys(carry.sets);
    // Set ids are unique database keys, so they can't clash with the account's own sets.
    // Photos first, so a copied set never points at a photo that isn't there yet.
    for (const id of ids) {
      if (carry.media[id]) await set(ref(db, `media/${user.uid}/${id}`), carry.media[id]);
      await set(ref(db, `sets/${user.uid}/${id}`), carry.sets[id]);
    }
    return { ok: true, copied: ids.length };
  } catch (e) {
    return toFailure(e as { code?: string; message: string });
  }
}

function toFailure(err: { code?: string; message: string }): SignInResult {
  switch (err.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return { ok: false, cancelled: true };
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return { ok: false, error: 'disabled' };
    case 'auth/unauthorized-domain':
      return { ok: false, error: 'domain' };
    case 'auth/popup-blocked':
      return { ok: false, error: 'popup' };
    default:
      return { ok: false, error: { message: err.message } };
  }
}

/** Signs out of Google. The app then continues with a fresh anonymous account (see App.tsx). */
export async function signOutHost() {
  await signOut(auth);
}
