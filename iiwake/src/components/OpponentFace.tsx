import type { Emotion, Stage } from '@/lib/game/types';

const INK = '#23201d';

const SKIN: Record<Emotion, string> = {
  angry: '#f4b29b',
  suspicious: '#f3d3b0',
  neutral: '#f6dcbc',
  relieved: '#f9e2c4',
  exploded: '#e8604c',
};

export const EMOTION_LABEL: Record<Emotion, string> = {
  angry: '怒っている',
  suspicious: '疑っている',
  neutral: '様子を見ている',
  relieved: '少し和らいだ',
  exploded: '激怒',
};

const BROWS: Record<Emotion, string> = {
  angry: 'M27 39l16 7M73 39l-16 7',
  suspicious: 'M27 43h16M57 36l16 3',
  neutral: 'M27 40h16M57 40h16',
  relieved: 'M27 43l16-4M73 43l-16-4',
  exploded: 'M25 34l19 13M75 34l-19 13',
};

const MOUTH: Record<Emotion, string> = {
  angry: 'M38 75q12-10 24 0',
  suspicious: 'M39 73l22-4',
  neutral: 'M40 72h20',
  relieved: 'M38 69q12 11 24 0',
  exploded: 'M36 68h28l-4 15h-20z',
};

const HAIR: Record<Stage['opponent']['look'], { path: string; color: string }> = {
  manager: { path: 'M16 48Q14 12 52 12t32 36q-8-22-22-22-20 12-46 22z', color: '#3b3430' },
  director: { path: 'M18 42l4-22 9 6 6-16 11 11 9-13 6 15 13-5-1 13 8 5-2 14q-12-22-31-20t-32 12z', color: '#22201f' },
  partner: { path: 'M14 86Q6 10 50 10t36 76l-10-4q4-30-6-48-14 14-44 14-4 16 0 34z', color: '#6b4532' },
};

export function OpponentFace({ look, emotion, name }: { look: Stage['opponent']['look']; emotion: Emotion; name: string }) {
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={`${name}：${EMOTION_LABEL[emotion]}`} className="h-full w-full">
      <circle cx="50" cy="54" r="35" fill={SKIN[emotion]} stroke={INK} strokeWidth="3" />
      <path d={HAIR[look].path} fill={HAIR[look].color} />
      <g stroke={INK} strokeWidth="4" strokeLinecap="round" fill="none">
        <path d={BROWS[emotion]} />
        <path d={MOUTH[emotion]} fill={emotion === 'exploded' ? INK : 'none'} />
        {emotion === 'relieved' ? <path d="M31 53q4-5 8 0M61 53q4-5 8 0" /> : null}
      </g>
      {emotion !== 'relieved' && (
        <g fill={INK}>
          <circle cx="35" cy="52" r="3.5" />
          <circle cx="65" cy="52" r="3.5" />
        </g>
      )}
      {look === 'manager' && (
        <g stroke={INK} strokeWidth="2" fill="none">
          <rect x="25" y="46" width="20" height="13" rx="3" />
          <rect x="55" y="46" width="20" height="13" rx="3" />
          <path d="M45 51h10" />
        </g>
      )}
      {(emotion === 'angry' || emotion === 'exploded') && (
        <path d="M80 16l4 7 7 4-7 4-4 7-4-7-7-4 7-4z" fill="#c8322b" />
      )}
    </svg>
  );
}
