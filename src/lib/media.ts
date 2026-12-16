import { get, push, ref, remove, set } from 'firebase/database';
import { auth, db } from '../firebase';
import type { Media, ShownMedia } from '../types';

const MAX_SIDE = 1280; // pixels
const JPEG_QUALITY = 0.8;
export const MAX_UPLOAD_MB = 15;

function mediaPath(ownerUid: string, setId: string) {
  return `media/${ownerUid}/${setId}`;
}

function myUid(): string {
  const u = auth.currentUser?.uid;
  if (!u) throw new Error('Not signed in');
  return u;
}

/** Shrinks a photo to at most 1280 px and re-saves it as JPEG (typically 100–300 KB). */
export async function compressImage(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // transparent PNGs get a white background
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

/** Saves a picture (data: URL) for a set and returns its id. */
export async function uploadImage(setId: string, dataUrl: string): Promise<string> {
  const r = push(ref(db, mediaPath(myUid(), setId)));
  await set(r, dataUrl);
  return r.key!;
}

export async function deleteImages(setId: string, ids: string[]) {
  await Promise.all(ids.map((id) => remove(ref(db, `${mediaPath(myUid(), setId)}/${id}`))));
}

export async function deleteAllSetMedia(setId: string) {
  await remove(ref(db, mediaPath(myUid(), setId)));
}

/** Turns a stored Media reference into something displayable. */
export async function resolveMedia(
  m: Media | undefined,
  ownerUid: string,
  setId: string | undefined,
): Promise<ShownMedia | null> {
  if (!m) return null;
  if (m.url) return { kind: m.kind, src: m.url };
  if (m.id && setId) {
    const snap = await get(ref(db, `${mediaPath(ownerUid, setId)}/${m.id}`));
    if (snap.exists()) return { kind: 'image', src: snap.val() as string };
  }
  return null;
}

/** Guesses from a pasted link whether it's a video or a picture. */
export function mediaFromUrl(raw: string): Media | null {
  const url = raw.trim();
  if (!/^https?:\/\//i.test(url)) return null;
  const isVideo = Boolean(youTubeEmbed(url)) || /\.(mp4|webm|mov|ogv|m4v)(\?|#|$)/i.test(url);
  return { kind: isVideo ? 'video' : 'image', url };
}

/** https://youtu.be/ID?t=30 or youtube.com/watch?v=ID → embeddable player address, else null. */
export function youTubeEmbed(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www\.|m\.)/, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'music.youtube.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else {
      const m = u.pathname.match(/^\/(shorts|embed|live)\/([^/]+)/);
      if (m) id = m[2];
    }
  }
  if (!id || !/^[\w-]{6,}$/.test(id)) return null;
  const t = u.searchParams.get('t') ?? u.searchParams.get('start');
  const seconds = t ? parseTime(t) : 0;
  return `https://www.youtube.com/embed/${id}?rel=0&playsinline=1${seconds ? `&start=${seconds}` : ''}`;
}

function parseTime(t: string): number {
  if (/^\d+$/.test(t)) return Number(t);
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}
