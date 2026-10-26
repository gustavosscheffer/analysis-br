'use client';

import CandidateAvatar from './CandidateAvatar';
import PartyBadge from './PartyBadge';
import { fmtBRL, fmtInt, fmtPct } from '@/lib/stats';
import type { AreaResult, Round } from '@/lib/types';
import type { StateRow } from '@/lib/analysis';

interface Props {
  row: StateRow | null;
  national: AreaResult | null;
  nationalIncome: number | null;
  color: (party: string) => string;
  round: Round;
}

const INCOME_SCALE_MAX = 4600;

export default function StatePanel({
  row,
  national,
  nationalIncome,
  color,
  round,
}: Props) {
  const result = row ? row.result : national;
  const title = row ? row.name : 'Brasil';
  const income = row ? row.income : nationalIncome;

  return (
    <aside className='card h-full p-6' aria-live='polite'>
      <p className='text-xs uppercase tracking-widest text-ink-3'>
        {row ? row.region : 'Visão nacional'}
      </p>
      <h2 className='text-2xl font-semibold tracking-tight'>{title}</h2>
      {!row && (
        <p className='mt-1 text-sm text-ink-3'>Selecione um estado no mapa.</p>
      )}

      {/* income */}
      <div className='mt-5'>
        <p className='text-xs text-ink-3'>Renda domiciliar per capita</p>
        <p className='text-2xl font-semibold'>
          {income !== null ? fmtBRL.format(income) : '—'}
        </p>
        {row && income !== null && nationalIncome && (
          <>
            <div className='relative mt-2 h-2 rounded-full bg-neutral'>
              <div
                className='h-2 rounded-full bg-accent'
                style={{ width: `${(income / INCOME_SCALE_MAX) * 100}%` }}
              />
              <div
                className='absolute -top-1 h-4 w-0.5 bg-ink'
                style={{
                  left: `${(nationalIncome / INCOME_SCALE_MAX) * 100}%`,
                }}
                title='Média Brasil'
              />
            </div>
            <p className='mt-1 text-xs text-ink-2'>
              {income >= nationalIncome ? '+' : ''}
              {fmtPct(((income - nationalIncome) / nationalIncome) * 100, 0)} em
              relação à média nacional ({fmtBRL.format(nationalIncome)})
            </p>
          </>
        )}
      </div>

      {/* votes */}
      <div className='mt-6'>
        <p className='mb-2 text-xs text-ink-3'>Votos válidos para presidente</p>
        {!result && (
          <p className='text-sm text-ink-3'>Sem resultado disponível.</p>
        )}
        <ul className='space-y-3'>
          {result?.candidates.slice(0, 6).map((c) => (
            <li key={c.number} className='flex items-center gap-3'>
              <CandidateAvatar
                name={c.name}
                photoId={c.photoId}
                round={round}
                color={color(c.party)}
                size={34}
              />
              <div className='min-w-0 flex-1'>
                <div className='flex items-center justify-between gap-2 text-sm'>
                  <span className='flex min-w-0 items-center gap-1.5'>
                    <span className='truncate font-medium'>{c.name}</span>
                    <PartyBadge party={c.party} color={color(c.party)} />
                  </span>
                  <span className='font-semibold tabular-nums'>
                    {fmtPct(c.pct)}
                  </span>
                </div>
                <div className='mt-1 h-2 overflow-hidden rounded-full bg-neutral'>
                  <div
                    className='h-2 rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none'
                    style={{ width: `${c.pct}%`, background: color(c.party) }}
                  />
                </div>
                <p className='mt-0.5 text-[11px] text-ink-3'>
                  {fmtInt.format(c.votes)} votos
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {result && (
        <dl className='mt-6 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm'>
          <div>
            <dt className='text-xs text-ink-3'>Eleitorado</dt>
            <dd className='font-medium'>
              {result.electorate ? fmtInt.format(result.electorate) : '—'}
            </dd>
          </div>
          <div>
            <dt className='text-xs text-ink-3'>Abstenção</dt>
            <dd className='font-medium'>
              {result.abstentionPct ? fmtPct(result.abstentionPct) : '—'}
            </dd>
          </div>
          <div>
            <dt className='text-xs text-ink-3'>Brancos</dt>
            <dd className='font-medium'>{fmtInt.format(result.blankVotes)}</dd>
          </div>
          <div>
            <dt className='text-xs text-ink-3'>Nulos</dt>
            <dd className='font-medium'>{fmtInt.format(result.nullVotes)}</dd>
          </div>
          <div className='col-span-2'>
            <dt className='text-xs text-ink-3'>Seções totalizadas</dt>
            <dd className='font-medium'>
              {fmtPct(result.countedPct, 2)}{' '}
              {result.final && (
                <span className='text-xs text-ink-3'>(totalização final)</span>
              )}
            </dd>
          </div>
        </dl>
      )}
    </aside>
  );
}
