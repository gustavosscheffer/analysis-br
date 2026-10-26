'use client';

import type { GroupStats } from '@/lib/analysis';
import { OTHER_COLOR } from '@/lib/colors';
import { fmtBRL, fmtPct } from '@/lib/stats';
import CandidateAvatar from '../CandidateAvatar';
import type { CandidateResult, Round } from '@/lib/types';

interface Props {
  groups: GroupStats[];
  candidates: CandidateResult[]; // shown as their own segment; the rest folds into "Outros"
  color: (party: string) => string;
  round: Round;
  showStates?: boolean;
  /** text shown next to each group's label (defaults to its average income) */
  metric?: (g: GroupStats) => string;
}

interface Segment {
  key: string;
  label: string;
  pct: number;
  color: string;
}

function segmentsOf(
  group: GroupStats,
  candidates: CandidateResult[],
  color: (party: string) => string,
): Segment[] {
  const segs: Segment[] = candidates.map((c) => ({
    key: c.number,
    label: c.name,
    pct: group.shares.get(c.number) ?? 0,
    color: color(c.party),
  }));
  const rest = 100 - segs.reduce((s, x) => s + x.pct, 0);
  if (rest > 0.05)
    segs.push({ key: 'other', label: 'Outros', pct: rest, color: OTHER_COLOR });
  return segs;
}

export default function GroupShareBars({
  groups,
  candidates,
  color,
  round,
  showStates,
  metric,
}: Props) {
  const hasOthers = groups.some((g) =>
    segmentsOf(g, candidates, color).some((s) => s.key === 'other'),
  );

  return (
    <div>
      {/* legend */}
      <ul className='mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2'>
        {candidates.map((c) => (
          <li key={c.number} className='flex items-center gap-2'>
            <CandidateAvatar
              name={c.name}
              photoId={c.photoId}
              round={round}
              color={color(c.party)}
              size={22}
            />
            {c.name}
          </li>
        ))}
        {hasOthers && (
          <li className='flex items-center gap-1.5'>
            <span
              className='h-2.5 w-2.5 rounded-sm'
              style={{ background: OTHER_COLOR }}
              aria-hidden
            />
            Outros
          </li>
        )}
      </ul>

      <ul className='space-y-4'>
        {groups.map((g) => {
          const segs = segmentsOf(g, candidates, color);
          return (
            <li key={g.key}>
              <div className='mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-sm'>
                <span className='font-medium text-ink'>{g.label}</span>
                <span className='text-xs text-ink-3'>
                  {metric
                    ? metric(g)
                    : `Renda média ${g.income !== null ? fmtBRL.format(g.income) : '—'}`}
                  {showStates && (
                    <>
                      {' · '}
                      {g.states.map((s) => s.code.toUpperCase()).join(', ')}
                    </>
                  )}
                </span>
              </div>
              <div
                className='flex h-7 gap-0.5 overflow-hidden rounded-md'
                role='img'
                aria-label={`${g.label}: ${segs
                  .map((s) => `${s.label} ${fmtPct(s.pct)}`)
                  .join(', ')}`}
              >
                {segs.map((s) => (
                  <div
                    key={s.key}
                    className='flex items-center justify-center text-xs font-medium text-white transition-[width] duration-700 ease-out motion-reduce:transition-none'
                    style={{ width: `${s.pct}%`, background: s.color }}
                    title={`${s.label}: ${fmtPct(s.pct)}`}
                  >
                    {s.pct >= 9 ? fmtPct(s.pct, 0) : ''}
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
