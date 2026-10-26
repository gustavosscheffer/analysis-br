'use client';

import CandidateAvatar from '../CandidateAvatar';
import type { StateRow } from '@/lib/analysis';
import type { Round } from '@/lib/types';
import { fmtBRL, fmtPct } from '@/lib/stats';

interface Props {
  rows: StateRow[];
  color: (party: string) => string;
  round: Round;
  count?: number;
}

function List({
  title,
  rows,
  color,
  round,
}: {
  title: string;
  rows: StateRow[];
  color: (party: string) => string;
  round: Round;
}) {
  return (
    <div>
      <h3 className='mb-2 text-sm font-medium text-ink-2'>{title}</h3>
      <ol className='divide-y divide-line'>
        {rows.map((r, i) => (
          <li
            key={r.code}
            className='flex items-center justify-between gap-3 py-2 text-sm'
          >
            <span className='flex min-w-0 items-center gap-2'>
              <span className='w-4 text-xs text-ink-3'>{i + 1}</span>
              <span className='truncate'>{r.name}</span>
            </span>
            <span className='flex shrink-0 items-center gap-3'>
              <span className='text-ink-2'>
                {r.income !== null ? fmtBRL.format(r.income) : '—'}
              </span>
              {r.winner ? (
                <span className='flex w-36 items-center justify-end gap-1.5 text-xs'>
                  <CandidateAvatar
                    name={r.winner.name}
                    photoId={r.winner.photoId}
                    round={round}
                    color={color(r.winner.party)}
                    size={20}
                  />
                  <span className='truncate'>{r.winner.name}</span>
                  <span className='font-medium'>{fmtPct(r.winner.pct)}</span>
                </span>
              ) : (
                <span className='w-36 text-right text-xs text-ink-3'>—</span>
              )}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function IncomeExtremes({
  rows,
  color,
  round,
  count = 5,
}: Props) {
  const ordered = rows
    .filter((r) => r.income !== null)
    .sort((a, b) => b.income! - a.income!);
  return (
    <div className='grid gap-6'>
      <List
        title={`${count} maiores rendas`}
        rows={ordered.slice(0, count)}
        color={color}
        round={round}
      />
      <List
        title={`${count} menores rendas`}
        rows={ordered.slice(-count).reverse()}
        color={color}
        round={round}
      />
    </div>
  );
}
