'use client';

import { useState } from 'react';
import type { Round } from '@/lib/types';

interface Props {
  name: string;
  photoId?: string;
  round: Round; // which election folder holds the photo
  color: string; // party color, used for the ring and the fallback
  size?: number; // px
  className?: string;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

/** Official TSE photo (via /api/photo) with a party-colored ring; falls back to initials. */
export default function CandidateAvatar({
  name,
  photoId,
  round,
  color,
  size = 32,
  className = '',
}: Props) {
  const [failed, setFailed] = useState(false);
  const showPhoto = photoId && !failed;

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral ${className}`}
      style={{
        width: size,
        height: size,
        boxShadow: `0 0 0 2px var(--surface), 0 0 0 ${size >= 40 ? 4 : 3}px ${color}`,
      }}
    >
      {showPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/photo/${round}/${photoId}`}
          alt={`Foto de ${name}`}
          width={size}
          height={size}
          loading='lazy'
          className='h-full w-full object-cover object-top'
          onError={() => setFailed(true)}
        />
      ) : (
        <span
          className='flex h-full w-full items-center justify-center font-semibold text-white'
          style={{ background: color, fontSize: Math.max(9, size * 0.36) }}
          aria-label={name}
          role='img'
        >
          {initials(name)}
        </span>
      )}
    </span>
  );
}
