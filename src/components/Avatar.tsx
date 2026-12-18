import { useId, type ReactNode } from 'react';
import { useLang } from '../lib/i18n';

/*
 * Ten mini animal avatars, drawn as small inline SVGs (64 × 64) in one shared style:
 * a coloured circle, a big round head, dot eyes and pink cheeks.
 */

const INK = '#1b1240';
const BLUSH = '#ff8fa3';

function Eyes({ y = 36, dx = 8, r = 3.2 }: { y?: number; dx?: number; r?: number }) {
  return (
    <g>
      {[-dx, dx].map((d) => (
        <g key={d}>
          <circle cx={32 + d} cy={y} r={r} fill={INK} />
          <circle cx={32 + d - r * 0.35} cy={y - r * 0.35} r={r * 0.33} fill="#fff" />
        </g>
      ))}
    </g>
  );
}

function Cheeks({ y = 42, dx = 13 }: { y?: number; dx?: number }) {
  return (
    <g fill={BLUSH} opacity={0.75}>
      <ellipse cx={32 - dx} cy={y} rx={3.6} ry={2.2} />
      <ellipse cx={32 + dx} cy={y} rx={3.6} ry={2.2} />
    </g>
  );
}

/** A small "w" smile under the nose. */
function Smile({ y = 46, w = 3.2 }: { y?: number; w?: number }) {
  return (
    <path
      d={`M${32 - w * 2} ${y} q${w} ${w} ${w * 2} 0 q${w} ${w} ${w * 2} 0`}
      fill="none" stroke={INK} strokeWidth={1.6} strokeLinecap="round"
    />
  );
}

/** Hedgehog spikes: a zig-zag crown around the head. */
function spikes(): string {
  const pts: string[] = [];
  const n = 13;
  for (let i = 0; i <= n * 2; i++) {
    const a = Math.PI + (Math.PI * i) / (n * 2);
    const r = i % 2 === 0 ? 21 : 28;
    pts.push(`${(32 + Math.cos(a) * r).toFixed(1)},${(40 + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}
const SPIKES = spikes();

export interface AvatarDef {
  id: string;
  uk: string;
  en: string;
  bg: string;
  art: ReactNode;
}

export const AVATARS: AvatarDef[] = [
  {
    id: 'fox', uk: 'Лисичка', en: 'Fox', bg: '#1f9e93',
    art: (
      <>
        <path d="M13 31 L17 9 L30 23 Z M51 31 L47 9 L34 23 Z" fill="#ff8a3d" />
        <path d="M17 26 L19 14 L26 22 Z M47 26 L45 14 L38 22 Z" fill="#7a2e12" />
        <ellipse cx="32" cy="38" rx="21" ry="17" fill="#ff8a3d" />
        <path d="M11 39 Q22 37 32 50 Q42 37 53 39 Q47 56 32 56 Q17 56 11 39 Z" fill="#fff6ec" />
        <Eyes y={36} dx={9} />
        <ellipse cx="32" cy="48" rx="3" ry="2.2" fill={INK} />
        <Cheeks y={43} dx={14} />
      </>
    ),
  },
  {
    id: 'cat', uk: 'Котик', en: 'Cat', bg: '#ff6f86',
    art: (
      <>
        <path d="M14 32 L16 11 L30 23 Z M50 32 L48 11 L34 23 Z" fill="#c8c3e6" />
        <path d="M18 27 L19 17 L26 23 Z M46 27 L45 17 L38 23 Z" fill="#ffb3c2" />
        <ellipse cx="32" cy="39" rx="20" ry="17" fill="#c8c3e6" />
        <path d="M26 23 L28 28 M32 22 L32 28 M38 23 L36 28" stroke="#8f88b8" strokeWidth="2.2" strokeLinecap="round" />
        <Eyes y={38} dx={8} />
        <path d="M30 43 L34 43 L32 45.5 Z" fill="#ff7a93" />
        <Smile y={46} w={2.4} />
        <path d="M9 42 L20 43 M9 47 L20 46 M55 42 L44 43 M55 47 L44 46" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity="0.9" />
        <Cheeks y={44} dx={13} />
      </>
    ),
  },
  {
    id: 'bear', uk: 'Ведмедик', en: 'Bear', bg: '#5cc98c',
    art: (
      <>
        <circle cx="16" cy="21" r="8" fill="#a0673d" />
        <circle cx="48" cy="21" r="8" fill="#a0673d" />
        <circle cx="16" cy="21" r="4" fill="#d9a37a" />
        <circle cx="48" cy="21" r="4" fill="#d9a37a" />
        <circle cx="32" cy="38" r="20" fill="#a0673d" />
        <ellipse cx="32" cy="46" rx="10" ry="7.5" fill="#efcfa6" />
        <Eyes y={35} dx={8.5} />
        <ellipse cx="32" cy="43" rx="3.6" ry="2.6" fill={INK} />
        <path d="M32 45.5 L32 48 M29 49 Q32 51 35 49" fill="none" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
        <Cheeks y={42} dx={15} />
      </>
    ),
  },
  {
    id: 'owl', uk: 'Совеня', en: 'Owl', bg: '#3d8ee8',
    art: (
      <>
        <path d="M12 26 L16 10 L26 20 Q32 18 38 20 L48 10 L52 26 Q55 50 32 56 Q9 50 12 26 Z" fill="#a8693a" />
        <path d="M22 46 Q32 54 42 46" fill="none" stroke="#d9a072" strokeWidth="2" strokeLinecap="round" />
        <circle cx="23" cy="32" r="10" fill="#f6e2c0" />
        <circle cx="41" cy="32" r="10" fill="#f6e2c0" />
        <circle cx="23" cy="32" r="5" fill={INK} />
        <circle cx="41" cy="32" r="5" fill={INK} />
        <circle cx="21.4" cy="30.4" r="1.7" fill="#fff" />
        <circle cx="39.4" cy="30.4" r="1.7" fill="#fff" />
        <path d="M28.5 38 L35.5 38 L32 44 Z" fill="#ffb43d" />
      </>
    ),
  },
  {
    id: 'frog', uk: 'Жабка', en: 'Frog', bg: '#ffc23d',
    art: (
      <>
        <circle cx="20" cy="25" r="9" fill="#3fbf63" />
        <circle cx="44" cy="25" r="9" fill="#3fbf63" />
        <ellipse cx="32" cy="41" rx="23" ry="15" fill="#3fbf63" />
        <circle cx="20" cy="25" r="6" fill="#fff" />
        <circle cx="44" cy="25" r="6" fill="#fff" />
        <circle cx="20.5" cy="26" r="3.4" fill={INK} />
        <circle cx="44.5" cy="26" r="3.4" fill={INK} />
        <circle cx="19.4" cy="24.8" r="1.1" fill="#fff" />
        <circle cx="43.4" cy="24.8" r="1.1" fill="#fff" />
        <path d="M21 43 Q32 52 43 43" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        <circle cx="29" cy="37" r="1" fill="#1d7a3c" />
        <circle cx="35" cy="37" r="1" fill="#1d7a3c" />
        <Cheeks y={44} dx={15} />
      </>
    ),
  },
  {
    id: 'bunny', uk: 'Зайчик', en: 'Bunny', bg: '#9b7bff',
    art: (
      <>
        <ellipse cx="24" cy="16" rx="5.5" ry="14" fill="#f7f4ff" transform="rotate(-12 24 16)" />
        <ellipse cx="40" cy="16" rx="5.5" ry="14" fill="#f7f4ff" transform="rotate(12 40 16)" />
        <ellipse cx="24" cy="17" rx="2.6" ry="10" fill="#ffb3c2" transform="rotate(-12 24 17)" />
        <ellipse cx="40" cy="17" rx="2.6" ry="10" fill="#ffb3c2" transform="rotate(12 40 17)" />
        <circle cx="32" cy="41" r="17" fill="#f7f4ff" />
        <Eyes y={39} dx={7} />
        <ellipse cx="32" cy="45" rx="2.4" ry="1.8" fill="#ff7a93" />
        <Smile y={47.5} w={2.2} />
        <path d="M30.5 49.5 L30.5 52 L33.5 52 L33.5 49.5" fill="#fff" stroke="#d8d2ee" strokeWidth="0.8" />
        <Cheeks y={46} dx={11} />
      </>
    ),
  },
  {
    id: 'panda', uk: 'Панда', en: 'Panda', bg: '#ff8fb0',
    art: (
      <>
        <circle cx="16" cy="22" r="8" fill={INK} />
        <circle cx="48" cy="22" r="8" fill={INK} />
        <circle cx="32" cy="39" r="20" fill="#fbfaff" />
        <ellipse cx="23.5" cy="37" rx="5.5" ry="7" fill={INK} transform="rotate(25 23.5 37)" />
        <ellipse cx="40.5" cy="37" rx="5.5" ry="7" fill={INK} transform="rotate(-25 40.5 37)" />
        <circle cx="24" cy="36" r="2.4" fill="#fff" />
        <circle cx="40" cy="36" r="2.4" fill="#fff" />
        <circle cx="24.4" cy="36.4" r="1.2" fill={INK} />
        <circle cx="40.4" cy="36.4" r="1.2" fill={INK} />
        <ellipse cx="32" cy="45" rx="3.2" ry="2.3" fill={INK} />
        <Smile y={48} w={2.3} />
        <Cheeks y={46} dx={14} />
      </>
    ),
  },
  {
    id: 'penguin', uk: 'Пінгвін', en: 'Penguin', bg: '#4cc4f2',
    art: (
      <>
        <ellipse cx="32" cy="37" rx="21" ry="20" fill="#232a52" />
        <path d="M32 30 Q22 21 17 31 Q14 44 22 51 Q32 57 42 51 Q50 44 47 31 Q42 21 32 30 Z" fill="#fbfaff" />
        <Eyes y={36} dx={7.5} r={3} />
        <path d="M28 41 L36 41 L32 46 Z" fill="#ffa63d" />
        <Cheeks y={44} dx={12} />
      </>
    ),
  },
  {
    id: 'hedgehog', uk: 'Їжачок', en: 'Hedgehog', bg: '#a8dd7c',
    art: (
      <>
        <polygon points={SPIKES} fill="#6b4a2f" />
        <ellipse cx="32" cy="42" rx="18" ry="15" fill="#f2d3a8" />
        <path d="M18 34 Q32 24 46 34" fill="none" stroke="#6b4a2f" strokeWidth="3" strokeLinecap="round" />
        <Eyes y={40} dx={7} r={2.8} />
        <circle cx="32" cy="46" r="2.8" fill={INK} />
        <path d="M29 50 Q32 52 35 50" fill="none" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
        <Cheeks y={47} dx={11} />
      </>
    ),
  },
  {
    id: 'raccoon', uk: 'Єнот', en: 'Raccoon', bg: '#ffad5c',
    art: (
      <>
        <path d="M13 30 L15 12 L28 22 Z M51 30 L49 12 L36 22 Z" fill="#8d90a8" />
        <path d="M17 25 L18 17 L24 22 Z M47 25 L46 17 L40 22 Z" fill="#4a4d66" />
        <ellipse cx="32" cy="38" rx="21" ry="18" fill="#a4a7bd" />
        <path d="M11 36 Q20 28 32 35 Q44 28 53 36 Q46 44 32 40 Q18 44 11 36 Z" fill="#2c2f45" />
        <path d="M28 24 L32 32 L36 24" fill="#eceef6" opacity="0.7" />
        <circle cx="23" cy="36" r="3" fill="#fff" />
        <circle cx="41" cy="36" r="3" fill="#fff" />
        <circle cx="23.3" cy="36.3" r="1.6" fill={INK} />
        <circle cx="41.3" cy="36.3" r="1.6" fill={INK} />
        <ellipse cx="32" cy="47" rx="9" ry="7" fill="#eceef6" />
        <ellipse cx="32" cy="44.5" rx="3" ry="2.2" fill={INK} />
        <Smile y={48.5} w={2.2} />
      </>
    ),
  },
];

const BY_ID = new Map(AVATARS.map((a) => [a.id, a]));

/**
 * The avatar a player chose, or a steady stand-in picked from their id
 * (for players who joined before avatars existed, or when the database rules weren't updated yet).
 */
export function avatarOf(uid: string, chosen?: string): AvatarDef {
  const picked = chosen ? BY_ID.get(chosen) : undefined;
  if (picked) return picked;
  let h = 0;
  for (const ch of uid) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATARS[h % AVATARS.length];
}

export function isAvatarId(id: unknown): id is string {
  return typeof id === 'string' && BY_ID.has(id);
}

/** One avatar. Decorative by default (the name is usually shown next to it); pass `label` to announce it. */
export function Avatar({ avatar, size = 32, className = '', label }: {
  avatar: AvatarDef;
  size?: number | string;
  className?: string;
  label?: boolean;
}) {
  const lang = useLang();
  const clipId = `avatar-clip-${useId().replace(/:/g, '')}`;
  return (
    <svg
      className={`avatar ${className}`}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label ? avatar[lang] : undefined}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <circle cx="32" cy="32" r="32" fill={avatar.bg} />
      <g clipPath={`url(#${clipId})`}>{avatar.art}</g>
      <defs>
        <clipPath id={clipId}>
          <circle cx="32" cy="32" r="32" />
        </clipPath>
      </defs>
    </svg>
  );
}
