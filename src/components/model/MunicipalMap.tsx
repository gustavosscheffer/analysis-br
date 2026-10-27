'use client';

import { memo, useRef, useState } from 'react';

interface Props {
  viewBox: string;
  paths: Record<string, string>; // IBGE code → SVG path
  fill: (ibge: number) => string;
  selected: number | null;
  onSelect: (ibge: number | null) => void;
  tooltip: (ibge: number) => React.ReactNode;
  label: string;
}

/** ~5,600 paths: drawn once, colors change through the `fill` prop. */
const Paths = memo(function Paths({
  paths,
  fill,
}: {
  paths: Record<string, string>;
  fill: (ibge: number) => string;
}) {
  return (
    <>
      {Object.entries(paths).map(([code, d]) => (
        <path
          key={code}
          d={d}
          data-ibge={code}
          fill={fill(Number(code))}
          stroke='#000'
          strokeWidth={0.12}
        />
      ))}
    </>
  );
});

export default function MunicipalMap({
  viewBox,
  paths,
  fill,
  selected,
  onSelect,
  tooltip,
  label,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{
    ibge: number;
    x: number;
    y: number;
  } | null>(null);

  const codeOf = (e: React.SyntheticEvent) => {
    const code = (e.target as Element).getAttribute?.('data-ibge');
    return code ? Number(code) : null;
  };

  const highlight = selected ?? hover?.ibge ?? null;
  const width = ref.current?.clientWidth ?? 600;

  return (
    <div
      ref={ref}
      className='relative w-full'
      onMouseLeave={() => setHover(null)}
    >
      <svg
        viewBox={viewBox}
        className='h-auto w-full'
        role='img'
        aria-label={label}
        onMouseMove={(e) => {
          const ibge = codeOf(e);
          const rect = ref.current?.getBoundingClientRect();
          if (!ibge || !rect) return setHover(null);
          setHover({ ibge, x: e.clientX - rect.left, y: e.clientY - rect.top });
        }}
        onClick={(e) => {
          const ibge = codeOf(e);
          onSelect(ibge && ibge !== selected ? ibge : null);
        }}
      >
        <Paths paths={paths} fill={fill} />
        {highlight !== null && paths[highlight] && (
          <path
            d={paths[highlight]}
            fill='none'
            stroke='#fff'
            strokeWidth={1.4}
            pointerEvents='none'
          />
        )}
      </svg>
      {hover && (
        <div
          className='pointer-events-none absolute z-10 w-56 rounded-xl border border-line-strong bg-black/90 p-3 text-xs shadow-xl backdrop-blur'
          style={{
            left: Math.min(width - 232, Math.max(0, hover.x + 14)),
            top: Math.max(0, hover.y - 90),
          }}
        >
          {tooltip(hover.ibge)}
        </div>
      )}
    </div>
  );
}
