'use client';

import { useMemo, useState } from 'react';
import { fmtBRL, fmtPct } from '@/lib/stats';
import CandidateAvatar from './CandidateAvatar';
import type { CandidateResult, Round } from '@/lib/types';
import type { StateRow } from '@/lib/analysis';

interface Props {
  rows: StateRow[];
  candidates: CandidateResult[];
  color: (party: string) => string;
  round: Round;
  selected: string | null;
  onSelect: (state: string | null) => void;
}

type SortKey = 'name' | 'income' | string; // string = candidate number

export default function StatesTable({
  rows,
  candidates,
  color,
  round,
  selected,
  onSelect,
}: Props) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({
    key: 'income',
    desc: true,
  });

  const pct = (row: StateRow, number: string) =>
    row.result?.candidates.find((c) => c.number === number)?.pct ?? null;

  const sorted = useMemo(() => {
    const value = (row: StateRow): number | string =>
      sort.key === 'name'
        ? row.name
        : sort.key === 'income'
          ? (row.income ?? -1)
          : (pct(row, sort.key) ?? -1);
    return [...rows].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      const cmp =
        typeof x === 'string'
          ? x.localeCompare(String(y), 'pt-BR')
          : x - (y as number);
      return sort.desc ? -cmp : cmp;
    });
  }, [rows, sort]);

  const header = (
    key: SortKey,
    label: React.ReactNode,
    align = 'text-right',
  ) => (
    <th scope='col' className={`px-3 py-2 font-medium ${align}`} key={key}>
      <button
        className='inline-flex items-center gap-1 hover:text-ink'
        onClick={() =>
          setSort((s) => ({
            key,
            desc: s.key === key ? !s.desc : key !== 'name',
          }))
        }
      >
        {label}
        <span aria-hidden className='text-ink-3'>
          {sort.key === key ? (sort.desc ? '↓' : '↑') : ''}
        </span>
      </button>
    </th>
  );

  return (
    <div className='overflow-x-auto'>
      <table className='w-full min-w-[560px] text-sm'>
        <thead className='border-b border-line text-xs text-ink-2'>
          <tr>
            {header('name', 'Estado', 'text-left')}
            {header('income', 'Renda per capita')}
            {candidates.map((c) =>
              header(
                c.number,
                <span className='inline-flex items-center gap-2'>
                  <CandidateAvatar
                    name={c.name}
                    photoId={c.photoId}
                    round={round}
                    color={color(c.party)}
                    size={22}
                  />
                  {c.name}
                </span>,
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr
              key={row.code}
              onClick={() => onSelect(row.code === selected ? null : row.code)}
              className={`cursor-pointer border-b border-line last:border-0 hover:bg-neutral/60 ${
                row.code === selected ? 'bg-neutral' : ''
              }`}
            >
              <td className='px-3 py-2'>
                <span className='mr-2 inline-block w-6 text-xs text-ink-3'>
                  {row.code.toUpperCase()}
                </span>
                {row.name}
              </td>
              <td className='px-3 py-2 text-right'>
                {row.income !== null ? fmtBRL.format(row.income) : '—'}
              </td>
              {candidates.map((c) => {
                const p = pct(row, c.number);
                const won = row.winner?.number === c.number;
                return (
                  <td
                    key={c.number}
                    className={`px-3 py-2 text-right ${won ? 'font-semibold' : 'text-ink-2'}`}
                  >
                    {p !== null ? fmtPct(p) : '—'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
