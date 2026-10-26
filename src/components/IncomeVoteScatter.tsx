'use client';

import { useMemo, useState } from 'react';
import {
  describeCorrelation,
  fmtBRL,
  fmtPct,
  linearRegression,
} from '@/lib/stats';

export interface ScatterPoint {
  state: string;
  name: string;
  x: number; // value on the X axis (income by default)
  y: number; // candidate %
  color: string; // color of the state's winner
}

/** Describes the X axis so the same chart works for income, violence, etc. */
export interface XAxisConfig {
  title: string; // axis title under the chart
  short: string; // used in the subtitle ("Eixo X: …")
  tooltip: string; // tooltip label
  format: (v: number) => string;
  step: number; // rounding step for the axis bounds
  bigStep: number; // tick step when the range is wide
}

export const INCOME_AXIS: XAxisConfig = {
  title: 'Rendimento domiciliar per capita (R$/mês)',
  short: 'renda per capita',
  tooltip: 'Renda',
  format: (v) => fmtBRL.format(v),
  step: 500,
  bigStep: 1000,
};

interface Props {
  points: ScatterPoint[];
  candidate: string; // Y axis label
  selected: string | null;
  onSelect: (state: string | null) => void;
  xAxis?: XAxisConfig;
}

const W = 640;
const H = 380;
const M = { t: 16, r: 40, b: 44, l: 52 };

function ticks(min: number, max: number, step: number) {
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step)
    out.push(v);
  return out;
}

export default function IncomeVoteScatter({
  points,
  candidate,
  selected,
  onSelect,
  xAxis = INCOME_AXIS,
}: Props) {
  const [hover, setHover] = useState<string | null>(null);

  const chart = useMemo(() => {
    if (!points.length) return null;
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const xMin = Math.floor(Math.min(...xs) / xAxis.step) * xAxis.step;
    const xMax = Math.ceil(Math.max(...xs) / xAxis.step) * xAxis.step;
    const yMin = Math.max(0, Math.floor((Math.min(...ys) - 2) / 10) * 10);
    const yMax = Math.min(100, Math.ceil((Math.max(...ys) + 2) / 10) * 10);
    const sx = (v: number) =>
      M.l + ((v - xMin) / (xMax - xMin)) * (W - M.l - M.r);
    const sy = (v: number) =>
      H - M.b - ((v - yMin) / (yMax - yMin)) * (H - M.t - M.b);
    const reg = linearRegression(xs, ys);
    return { xMin, xMax, yMin, yMax, sx, sy, reg };
  }, [points, xAxis.step]);

  if (!chart)
    return <p className='text-sm text-ink-3'>Sem dados suficientes.</p>;
  const { xMin, xMax, yMin, yMax, sx, sy, reg } = chart;
  const xTicks = ticks(
    xMin,
    xMax,
    (xMax - xMin) / xAxis.step > 6 ? xAxis.bigStep : xAxis.step,
  );
  const yTicks = ticks(yMin, yMax, yMax - yMin > 50 ? 20 : 10);
  const active = points.find((p) => p.state === (hover ?? selected));

  return (
    <div>
      <div className='mb-3 flex flex-wrap items-baseline justify-between gap-2'>
        <p className='text-sm text-ink-2'>
          Cada ponto é um estado. Eixo X: {xAxis.short} · Eixo Y: % dos votos
          válidos de <strong className='text-ink'>{candidate}</strong>
        </p>
        {reg && (
          <p className='text-sm text-ink-2'>
            {describeCorrelation(reg.r)} ·{' '}
            <span className='font-medium text-ink'>r = {reg.r.toFixed(2)}</span>
          </p>
        )}
      </div>

      <div className='-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0'>
        <div className='relative mx-auto min-w-[560px] max-w-[860px]'>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className='h-auto w-full'
            role='img'
            aria-label={`Dispersão renda per capita x votos de ${candidate}`}
          >
            {/* grid + axes */}
            {yTicks.map((t) => (
              <g key={`y${t}`}>
                <line
                  x1={M.l}
                  x2={W - M.r}
                  y1={sy(t)}
                  y2={sy(t)}
                  stroke='var(--grid)'
                />
                <text
                  x={M.l - 8}
                  y={sy(t)}
                  dy='0.32em'
                  textAnchor='end'
                  fontSize={11}
                  fill='var(--ink-3)'
                >
                  {t.toFixed(0)}%
                </text>
              </g>
            ))}
            {xTicks.map((t) => (
              <text
                key={`x${t}`}
                x={sx(t)}
                y={H - M.b + 18}
                textAnchor='middle'
                fontSize={11}
                fill='var(--ink-3)'
              >
                {xAxis.format(t)}
              </text>
            ))}
            <line
              x1={M.l}
              x2={W - M.r}
              y1={H - M.b}
              y2={H - M.b}
              stroke='var(--line)'
            />
            <text
              x={(M.l + W - M.r) / 2}
              y={H - 6}
              textAnchor='middle'
              fontSize={11}
              fill='var(--ink-2)'
            >
              {xAxis.title}
            </text>

            {/* 50% reference line */}
            {yMin < 50 && yMax > 50 && (
              <line
                x1={M.l}
                x2={W - M.r}
                y1={sy(50)}
                y2={sy(50)}
                stroke='var(--ink-3)'
                strokeDasharray='2 4'
              />
            )}

            {/* trend line */}
            {reg && (
              <line
                x1={sx(xMin)}
                y1={sy(reg.intercept + reg.slope * xMin)}
                x2={sx(xMax)}
                y2={sy(reg.intercept + reg.slope * xMax)}
                stroke='var(--ink-2)'
                strokeWidth={2}
                strokeDasharray='6 4'
                opacity={0.7}
              />
            )}

            {/* points */}
            {points.map((p) => {
              const highlighted = p.state === selected || p.state === hover;
              const dimmed =
                selected !== null && p.state !== selected && p.state !== hover;
              return (
                <g
                  key={p.state}
                  opacity={dimmed ? 0.4 : 1}
                  className='cursor-pointer'
                  onMouseEnter={() => setHover(p.state)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() =>
                    onSelect(p.state === selected ? null : p.state)
                  }
                >
                  <circle cx={sx(p.x)} cy={sy(p.y)} r={14} fill='transparent' />
                  <circle
                    cx={sx(p.x)}
                    cy={sy(p.y)}
                    r={highlighted ? 8 : 6}
                    fill={p.color}
                    stroke={highlighted ? 'var(--ink)' : 'var(--surface)'}
                    strokeWidth={2}
                  />
                  <text
                    x={sx(p.x) + 9}
                    y={sy(p.y) - 7}
                    fontSize={10}
                    fontWeight={highlighted ? 600 : 400}
                    fill={highlighted ? 'var(--ink)' : 'var(--ink-3)'}
                  >
                    {p.state.toUpperCase()}
                  </text>
                </g>
              );
            })}
          </svg>

          {active && (
            <div
              className='pointer-events-none absolute rounded-xl border border-line-strong bg-black/80 px-3 py-2 text-xs shadow-2xl backdrop-blur-md'
              style={{
                left: `${(sx(active.x) / W) * 100}%`,
                top: `${(sy(active.y) / H) * 100}%`,
                transform: `translate(${sx(active.x) > W * 0.6 ? 'calc(-100% - 12px)' : '12px'}, -50%)`,
              }}
            >
              <p className='font-semibold text-ink'>{active.name}</p>
              <p className='text-ink-2'>
                {xAxis.tooltip}: {xAxis.format(active.x)}
              </p>
              <p className='text-ink-2'>
                {candidate}: {fmtPct(active.y)}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
