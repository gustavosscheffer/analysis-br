'use client';

import brazil from '@svg-maps/brazil';
import { useRef, useState } from 'react';

interface MapLocation {
  id: string;
  name: string;
  path: string;
}
const MAP = brazil as unknown as { viewBox: string; locations: MapLocation[] };

interface Props {
  fill: (state: string) => string;
  selected: string | null;
  onSelect: (state: string | null) => void;
  tooltip: (state: string) => React.ReactNode;
}

export default function BrazilMap({
  fill,
  selected,
  onSelect,
  tooltip,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{
    state: string;
    x: number;
    y: number;
  } | null>(null);

  const handleMove = (state: string, e: React.MouseEvent) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    setHover({ state, x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  // the selected state is drawn last so its outline sits on top
  const ordered = [...MAP.locations].sort((a, b) =>
    a.id === selected ? 1 : b.id === selected ? -1 : 0,
  );

  return (
    <div
      ref={ref}
      className='relative w-full'
      onMouseLeave={() => setHover(null)}
    >
      <svg
        viewBox={MAP.viewBox}
        className='h-auto w-full'
        role='img'
        aria-label='Mapa do Brasil por estado'
        onClick={(e) => {
          if (e.target === e.currentTarget) onSelect(null);
        }}
      >
        {ordered.map((loc) => {
          const active = loc.id === selected;
          const dimmed = selected !== null && !active;
          return (
            <path
              key={loc.id}
              d={loc.path}
              className='uf-path'
              fill={fill(loc.id)}
              stroke={active ? 'var(--ink)' : 'var(--surface)'}
              strokeWidth={active ? 2 : 1}
              strokeLinejoin='round'
              opacity={dimmed ? 0.55 : 1}
              tabIndex={0}
              role='button'
              aria-label={loc.name}
              aria-pressed={active}
              onMouseMove={(e) => handleMove(loc.id, e)}
              onClick={() => onSelect(active ? null : loc.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(active ? null : loc.id);
                }
              }}
            />
          );
        })}
      </svg>

      {hover && (
        <div
          className='pointer-events-none absolute z-10 w-60 rounded-xl border border-line-strong bg-black/80 p-3 text-sm shadow-2xl backdrop-blur-md'
          style={{
            left: Math.max(
              0,
              Math.min(hover.x + 14, (ref.current?.clientWidth ?? 0) - 248),
            ),
            top: hover.y + 14,
          }}
        >
          {tooltip(hover.state)}
        </div>
      )}
    </div>
  );
}
