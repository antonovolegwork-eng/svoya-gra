import { useEffect, useRef, useState } from 'react';
import { auth } from '../firebase';
import { MAX_UPLOAD_MB, compressImage, mediaFromUrl, resolveMedia, uploadImage } from '../lib/media';
import type { Media, ShownMedia } from '../types';
import { MediaView } from './MediaView';

interface Props {
  setId: string;
  value?: Media;
  onChange: (m: Media | undefined) => void;
  onUploaded?: (id: string) => void;
}

/** Attach / preview / remove one photo or video. */
export function MediaPicker({ setId, value, onChange, onUploaded }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [linkMode, setLinkMode] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const shown = useShownMedia(value, auth.currentUser?.uid ?? '', setId);

  const onFile = async (file: File) => {
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('Це не фото. Відео додавайте через «Посилання» (YouTube або пряме посилання на файл).');
      return;
    }
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setError(`Файл завеликий (більше ${MAX_UPLOAD_MB} МБ).`);
      return;
    }
    setBusy(true);
    try {
      const id = await uploadImage(setId, await compressImage(file));
      onUploaded?.(id);
      onChange({ kind: 'image', id });
    } catch (e) {
      setError(`Не вдалося завантажити: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const addLink = () => {
    const m = mediaFromUrl(link);
    if (!m) {
      setError('Вставте повне посилання, що починається з https://');
      return;
    }
    setError('');
    setLink('');
    setLinkMode(false);
    onChange(m);
  };

  if (value) {
    return (
      <div className="media-picker has-media">
        {shown ? <MediaView media={shown} small /> : <div className="muted small">Завантаження…</div>}
        <button type="button" className="btn small danger" onClick={() => onChange(undefined)}>
          ✕ Прибрати {value.kind === 'video' ? 'відео' : 'фото'}
        </button>
      </div>
    );
  }

  return (
    <div className="media-picker">
      <div className="row wrap">
        <button type="button" className="btn small" disabled={busy} onClick={() => fileInput.current?.click()}>
          {busy ? 'Завантаження…' : '📷 Фото'}
        </button>
        <button type="button" className="btn small" disabled={busy} onClick={() => setLinkMode((v) => !v)}>
          🔗 Посилання
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
      {linkMode && (
        <div className="row link-row">
          <input
            autoFocus
            placeholder="https://youtu.be/… або посилання на фото/відео"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addLink();
              }
            }}
          />
          <button type="button" className="btn small primary" onClick={addLink}>Додати</button>
        </div>
      )}
      {error && <div className="error-text small">{error}</div>}
    </div>
  );
}

const cache = new Map<string, ShownMedia | null>();

/** Loads an uploaded photo (once) or passes a link straight through. */
export function useShownMedia(m: Media | undefined, ownerUid: string, setId: string): ShownMedia | null {
  const key = m ? (m.url ? `u:${m.url}` : `i:${ownerUid}/${setId}/${m.id}`) : '';
  const [shown, setShown] = useState<ShownMedia | null>(() => (key ? cache.get(key) ?? null : null));
  useEffect(() => {
    if (!m || !key) return setShown(null);
    if (cache.has(key)) return setShown(cache.get(key)!);
    setShown(null);
    let alive = true;
    resolveMedia(m, ownerUid, setId).then((r) => {
      cache.set(key, r);
      if (alive) setShown(r);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return shown;
}
