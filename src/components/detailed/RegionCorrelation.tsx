'use client';

import { candidatePct, REGIONS, type StateRow } from '@/lib/analysis';
import { describeCorrelation, linearRegression } from '@/lib/stats';
import type { CandidateResult } from '@/lib/types';

interface Props {
  rows: StateRow[];
  candidate: CandidateResult; // whose vote share is correlated with income
}

const SMALL_SAMPLE = 5;

interface Line {
  key: string;
  label: string;
  n: number;
  r: number | null;
}

function correlation(rows: StateRow[], number: string) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const r of rows) {
    const pct = candidatePct(r, number);
    if (r.income !== null && pct !== null) {
      xs.push(r.income);
      ys.push(pct);
    }
  }
  return { n: xs.length, r: linearRegression(xs, ys)?.r ?? null };
}

export default function RegionCorrelation({ rows, candidate }: Props) {
  const lines: Line[] = [
    { key: 'br', label: 'Brasil', ...correlation(rows, candidate.number) },
    ...REGIONS.map((region) => ({
      key: region,
      label: region,
      ...correlation(
        rows.filter((r) => r.region === region),
        candidate.number,
      ),
    })),
  ];

  return (
    <div>
      <p className='mb-4 text-sm text-ink-2'>
        Correlação (r de Pearson) entre a renda per capita e o % de votos
        válidos de <strong className='text-ink'>{candidate.name}</strong>,
        calculada só com os estados de cada região. Vai de −1 (quanto mais
        renda, menos voto) a +1 (quanto mais renda, mais voto).
      </p>

      <ul className='space-y-3'>
        {lines.map((l) => {
          const small = l.n < SMALL_SAMPLE;
          return (
            <li
              key={l.key}
              className='grid grid-cols-[110px_minmax(0,1fr)_64px] items-center gap-3 text-sm'
            >
              <span className={l.key === 'br' ? 'font-semibold' : ''}>
                {l.label}
                <span className='block text-[11px] text-ink-3'>
                  {l.n} estados
                </span>
              </span>

              {/* -1 .. 0 .. +1 track */}
              <div className='relative h-5'>
                <div className='absolute inset-y-2 left-0 right-0 rounded-full bg-neutral' />
                <div className='absolute inset-y-0 left-1/2 w-px bg-ink-3' />
                {l.r !== null && (
                  <div
                    className='absolute inset-y-1.5 rounded-full bg-accent'
                    style={{
                      left: `${50 + Math.min(0, l.r) * 50}%`,
                      width: `${Math.abs(l.r) * 50}%`,
                      opacity: small ? 0.45 : 1,
                    }}
                  />
                )}
              </div>

              <span className='text-right'>
                <span className='font-medium'>
                  {l.r !== null ? l.r.toFixed(2) : '—'}
                </span>
                {small && l.r !== null && (
                  <span className='block text-[10px] text-ink-3'>
                    amostra pequena
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <div className='mt-2 grid grid-cols-[110px_minmax(0,1fr)_64px] gap-3 text-[10px] text-ink-3'>
        <span />
        <div className='flex justify-between'>
          <span>−1</span>
          <span>0</span>
          <span>+1</span>
        </div>
        <span />
      </div>

      {lines[0].r !== null && (
        <p className='mt-4 text-xs text-ink-3'>
          Brasil: {describeCorrelation(lines[0].r).toLowerCase()}. Regiões com
          menos de {SMALL_SAMPLE} estados aparecem esmaecidas: com tão poucos
          pontos, o r muda muito com um único estado.
        </p>
      )}
    </div>
  );
}
