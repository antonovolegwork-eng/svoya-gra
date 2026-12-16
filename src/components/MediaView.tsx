import { youTubeEmbed } from '../lib/media';
import type { ShownMedia } from '../types';

/** Shows a photo, a YouTube video or a direct video file. */
export function MediaView({ media, small }: { media?: ShownMedia | null; small?: boolean }) {
  if (!media) return null;
  const cls = `media ${small ? 'small' : ''}`;
  if (media.kind === 'image') {
    return (
      <div className={cls}>
        <img src={media.src} alt="" />
      </div>
    );
  }
  const embed = youTubeEmbed(media.src);
  return (
    <div className={cls}>
      {embed ? (
        <iframe
          src={embed}
          title="video"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <video src={media.src} controls playsInline preload="metadata" />
      )}
    </div>
  );
}
