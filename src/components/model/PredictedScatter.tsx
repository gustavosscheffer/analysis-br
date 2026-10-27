'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ModelMunicipality } from '@/lib/types';

interface Props {
  municipalities: ModelMunicipality[];
  color: (residual: number) => string;
  candidate: string;
  selected: number | null;
  onSelect: (ibge: number | null) => void;
}

const M = { t: 16, r: 16, b: 44, l: 48 };
const fmt = (v: number) => `${v.toFixed(1).replace('.', ',')}%`;

/** Predicted x actual share for every municipality (canvas: ~5,600 points). */
export default function PredictedScatter({
  municipalities,
  color,
  candidate,
  selected,
  onSelect,
}: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(720);
  const [hover, setHover] = useState<ModelMunicipality | null>(null);
  const height = Math.min(560, Math.max(320, width * 0.72));

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = useMemo(() => {
    const sx = (v: number) => M.l + (v / 100) * (width - M.l - M.r);
    const sy = (v: number) => height - M.b - (v / 100) * (height - M.t - M.b);
    const maxValid = Math.max(...municipalities.map((m) => m.valid), 1);
    const radius = (m: ModelMunicipality) =>
      1.2 + 7 * Math.sqrt(m.valid / maxValid);
    return { sx, sy, radius };
  }, [width, height, municipalities]);

  // draw
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = width * dpr;
    c.height = height * dpr;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const { sx, sy, radius } = scale;

    // grid + ticks
    ctx.font = '11px var(--font-geist-sans), sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    for (let t = 0; t <= 100; t += 20) {
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.moveTo(sx(0), sy(t));
      ctx.lineTo(sx(100), sy(t));
      ctx.moveTo(sx(t), sy(0));
      ctx.lineTo(sx(t), sy(100));
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${t}%`, sx(0) - 8, sy(t));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${t}%`, sx(t), sy(0) + 8);
    }

    // ±5 p.p. band and the diagonal (perfect prediction)
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.moveTo(sx(0), sy(5));
    ctx.lineTo(sx(95), sy(100));
    ctx.lineTo(sx(100), sy(100));
    ctx.lineTo(sx(100), sy(95));
    ctx.lineTo(sx(5), sy(0));
    ctx.lineTo(sx(0), sy(0));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(sx(0), sy(0));
    ctx.lineTo(sx(100), sy(100));
    ctx.stroke();
    ctx.setLineDash([]);

    // points (small ones first so big cities stay visible)
    const sorted = [...municipalities].sort((a, b) => a.valid - b.valid);
    ctx.globalAlpha = 0.7;
    for (const m of sorted) {
      ctx.fillStyle = color(m.actual - m.predicted);
      ctx.beginPath();
      ctx.arc(sx(m.predicted), sy(m.actual), radius(m), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const ring = (m: ModelMunicipality) => {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx(m.predicted), sy(m.actual), radius(m) + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    };
    const sel = municipalities.find((m) => m.ibge === selected);
    if (sel) ring(sel);
    if (hover && hover.ibge !== selected) ring(hover);
  }, [municipalities, scale, width, height, color, selected, hover]);

  const nearest = (e: React.PointerEvent) => {
    const rect = canvas.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let best: ModelMunicipality | null = null;
    let bestD = 14 * 14;
    for (const m of municipalities) {
      const dx = scale.sx(m.predicted) - x;
      const dy = scale.sy(m.actual) - y;
      const d = dx * dx + dy * dy - scale.radius(m) ** 2;
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  };

  const shown = hover ?? municipalities.find((m) => m.ibge === selected);

  return (
    <div ref={wrap} className='relative w-full'>
      <canvas
        ref={canvas}
        style={{ width, height }}
        className='block cursor-crosshair touch-none'
        role='img'
        aria-label={`Votos de ${candidate} previstos pelo modelo e votos reais em cada município`}
        onPointerMove={(e) => setHover(nearest(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          const m = nearest(e as unknown as React.PointerEvent);
          onSelect(m && m.ibge !== selected ? m.ibge : null);
        }}
      />
      {shown && (
        <div
          className='pointer-events-none absolute z-10 w-56 rounded-xl border border-line-strong bg-black/90 p-3 text-xs shadow-xl backdrop-blur'
          style={{
            left: Math.min(
              width - 232,
              Math.max(0, scale.sx(shown.predicted) + 12),
            ),
            top: Math.max(0, scale.sy(shown.actual) - 80),
          }}
        >
          <p className='font-semibold text-ink'>
            {shown.name}{' '}
            <span className='text-ink-3'>{shown.uf.toUpperCase()}</span>
          </p>
          <div className='mt-2 grid grid-cols-2 gap-1 tabular-nums'>
            <span className='text-ink-3'>Real</span>
            <span className='text-right font-medium'>{fmt(shown.actual)}</span>
            <span className='text-ink-3'>Previsto</span>
            <span className='text-right'>{fmt(shown.predicted)}</span>
            <span className='text-ink-3'>Diferença</span>
            <span className='text-right font-medium'>
              {shown.actual - shown.predicted > 0 ? '+' : '−'}
              {Math.abs(shown.actual - shown.predicted)
                .toFixed(1)
                .replace('.', ',')}{' '}
              p.p.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
